const assert = require('node:assert/strict');
const test = require('node:test');
const { reply, editorHtml, menuItems } = require('../../shared/mega-menu');
const { iconMotionSaveError } = require('../../shared/catalog');

const initial = { desktop_px: 14, compact_px: 12, revision: 0 };
const load = { source: 'cubis-mega', type: 'load' };
const save = settings => ({ source: 'cubis-mega', type: 'save', settings });
const watch = { id: 'a', name: 'ACCESORII CEASURI', icon_key: 'lucide:watch',
  icon_color: 'blue', icon_url: 'https://cubisshop.ro/shop-api/uploads/categories/icons/a.svg',
  icon_motion: 'float', icon_motion_trigger: 'hover', icon_motion_target: 'both' };

test('Mega Menu preview uses root categories and the image and motion selected for this menu', () => {
  const rows = menuItems([watch, { id: 'b', name: 'Child', parent_id: 'a' }, { ...watch, id: 'c', is_active: false }]);
  assert.deepEqual(rows, [{ name: 'Accesorii ceasuri', url: watch.icon_url, color: 'blue', motion: 'float', trigger: 'hover' }]);
  const thumbnail_url = 'https://cubisshop.ro/shop-api/uploads/categories/watch.jpg';
  const thumb = menuItems([{ ...watch, menu_icon_source: 'thumbnail', thumbnail_url }])[0];
  assert.equal(thumb.url, thumbnail_url);
  assert.equal(thumb.motion, 'none');
  assert.equal(thumb.color, 'original');
  assert.equal(menuItems([{ ...watch, icon_motion_target: 'navbar' }])[0].motion, 'none');
  assert.equal(menuItems([{ ...watch, menu_icon_source: 'none' }])[0].url, '');
  assert.equal(menuItems([{ ...watch, icon_url: 'https://cubisshop.ro.test/icon.png' }])[0].url, '');
});

test('Mega Menu tolerates an older API and only exposes public data to the preview', async () => {
  const api = { getMegaMenu: async () => ({ categories: [{ ...watch, privateData: 'excluded' }] }) };
  const result = await reply(load, api);
  assert.equal(result.settings, null);
  assert.equal(result.items.length, 1);
  assert.ok(!JSON.stringify(result).includes('excluded'));
  assert.equal(await reply({ ...load, source: 'other' }, api), null);
  assert.equal(await reply({ ...load, type: 'delete' }, api), null);
  assert.doesNotThrow(() => new Function(editorHtml().split('<script>')[1].split('</script>')[0]));
  assert.match(iconMotionSaveError({}, { icon_motion_target: 'mega' }), /API/);
  assert.equal(iconMotionSaveError({}, { icon_motion: 'float' }), '');
  assert.equal(iconMotionSaveError(watch, { icon_motion_target: 'mega' }), '');
});

test('Mega Menu validates both sizes and requires confirmation of the correct revision', async () => {
  let calls = 0;
  const api = { getMegaMenu: async () => ({ mega_menu: initial, categories: [] }),
    saveMegaMenuSettings: async data => { calls++; return { ...data, revision: data.revision + 1 }; } };
  assert.deepEqual((await reply(load, api)).settings, initial);
  for (const change of [{desktop_px:9}, {compact_px:23}, {compact_px:12.5}, {revision:-1}, {revision:'0'}]) {
    assert.ok((await reply(save({...initial, ...change}), api)).error);
  }
  assert.equal(calls, 0);
  const sizes = { desktop_px: 22, compact_px: 10, revision: 0 };
  assert.deepEqual((await reply(save(sizes), api)).settings, { ...sizes, revision: 1 });
  assert.equal(calls, 1);
  for (const result of [null, sizes, {...initial, revision:1}]) {
    assert.ok((await reply(save(sizes), {saveMegaMenuSettings: async () => result})).error);
  }
});
