const assert = require('node:assert/strict');
const { test } = require('node:test');
const social = import('../cubis-social.mjs');

test('Only store verified HTTPS profile paths, without tracking parameters', async () => {
  const { profileUrl, networks, validProfiles } = await social;
  for (const net of networks) {
    assert.equal(profileUrl(net.id, ' https://www.' + net.example + '/?utm_medium=mail#x '), 'https://' + net.example);
    assert.equal(profileUrl(net.id, net.example), 'https://' + net.example);
    for (const invalid of ['https://example.com/abc', 'javascript:alert(1)', 'https://' + net.host + '.example.com/a',
      'https://' + net.host + '@example.org/a', 'https://' + net.host + '/..', net.host, net.host + '/l.php']) {
      assert.equal(profileUrl(net.id, invalid), '');
    }
  }
  assert.equal(profileUrl('facebook', 'm.facebook.com/profile.php?id=312&ref=app'), 'https://facebook.com/profile.php?id=312');
  assert.equal(profileUrl('youtube', 'https://www.youtube.com/channel/UCabc-123'), 'https://youtube.com/channel/UCabc-123');
  assert.equal(profileUrl('x', 'twitter.com/example'), 'https://x.com/example');
  assert.equal(profileUrl('olx', 'https://www.olx.ro/oferte/user/cX2a/'), 'https://olx.ro/oferte/user/cX2a');
  assert.equal(profileUrl('olx', 'https://magazin-demo.olx.ro/'), 'https://magazin-demo.olx.ro');
  assert.equal(profileUrl('olx', 'https://magazin.olx.ro.badhost.ro/'), '');
  assert.equal(profileUrl('olx', 'https://www.olx.ro/d/oferta/produs'), '');
  assert.equal(profileUrl('instagram', 'instagram.com/p/postid'), '');
  const row = { network: 'instagram', url: 'https://instagram.com/demo' };
  assert.deepEqual(validProfiles([row, row, { network: 'x', url: row.url }]), [row]);
});

test('Adding, correcting, saving, reloading on another device and removing all profiles', async () => {
  const { createEditor } = await social;
  let stored = { version: 'a', profiles: [] }, state, changes = 0;
  const api = async draft => {
    if (draft) { stored = { profiles: draft.profiles, version: 'b' }; changes++; }
    return stored;
  };
  const editor = createEditor(api, s => { state = s; });
  await editor.load();
  editor.add('youtube');
  editor.add('youtube');
  editor.set('youtube', 'instagram.com/demo');
  assert.equal(state.canSave, false);
  await editor.save();
  assert.equal(changes, 0);
  editor.set('youtube', 'youtube.com/@example');
  editor.add('instagram');
  editor.set('instagram', 'instagram.com/demo');
  assert.equal(state.canSave, true);
  editor.move('instagram', -1);
  assert.equal(state.rows[0].network, 'instagram');
  editor.move('instagram', 1);
  assert.deepEqual(state.valid.map(row => row.network), ['youtube', 'instagram']);
  await editor.save();
  assert.ok(state.saved && !state.dirty);
  editor.remove('instagram');
  editor.reset();
  assert.equal(state.rows.length, 2);
  const other = createEditor(api, s => { state = s; });
  await other.load();
  assert.equal(state.rows[1].url, 'https://instagram.com/demo');
  other.remove('instagram');
  other.remove('youtube');
  await other.save();
  assert.deepEqual(stored.profiles, []);
});

test('Stale changes cannot overwrite the other device', async () => {
  const { createEditor } = await social;
  let state;
  const editor = createEditor(async draft => draft ? { conflict: true, error: 'Reîncarcă' } :
    { version: 'a', profiles: [] }, s => { state = s; });
  await editor.load();
  editor.add('facebook');
  editor.set('facebook', 'facebook.com/demo');
  await editor.save();
  assert.equal(state.conflict, true);
  assert.equal(state.canSave, false);
  assert.equal(state.rows.length, 1);
  await editor.load();
  assert.equal(state.conflict, false);
  assert.equal(state.rows.length, 0);
});
