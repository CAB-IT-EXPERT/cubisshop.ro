const test = require('node:test');
const assert = require('node:assert/strict');
const { createEditor } = require('../../shared/phone');

function fixture() {
  let current = { version: '1', desktop: true, menu: true, floating: true,
    floatingDevice: 'mobile', floatingPages: 'home',
    week: Array.from({ length: 7 }, (_, i) => ({ open: i < 5, from: '09:00', to: '18:00' })) };
  let view;
  const editor = createEditor({
    company: async () => ({ phone: '0722 000 111' }),
    async settings(input) {
      if (!input) return current;
      if (input.version !== current.version) return { error: 'Conflict', conflict: true };
      current = { ...input, version: String(+current.version + 1) };
      return current;
    },
  }, state => { view = state; });
  return { editor, state: () => view, remote: () => current };
}

test('copy Monday to weekdays, toggle one placement and persist without changing the company', async () => {
  const { editor, state, remote } = fixture();
  await editor.load();
  editor.day(0, { from: '08:30' });
  editor.weekdays();
  editor.toggle('menu');
  assert.equal(remote().menu, true);
  assert.equal(await editor.save(), true);
  assert.deepEqual(remote().week.map(day => day.from), ['08:30','08:30','08:30','08:30','08:30','09:00','09:00']);
  assert.ok(remote().floating && remote().desktop && !remote().menu);
  assert.equal(state().phone, '0722 000 111');
  assert.ok(!('phone' in remote()) && !state().dirty && state().saved);
});

test('switches and the device and page filters can change independently', async () => {
  const { editor, state, remote } = fixture();
  await editor.load();
  editor.toggle('desktop');
  editor.choose('floatingDevice', 'both');
  editor.choose('floatingPages', 'all');
  editor.choose('floatingPages', 'other');
  editor.toggle('floating');
  assert.ok(await editor.save());
  await editor.load();
  assert.ok(!remote().desktop && remote().menu && !remote().floating);
  editor.toggle('floating');
  assert.equal(state().draft.floatingDevice, 'both');
  assert.equal(state().draft.floatingPages, 'all');
  editor.reset();
  assert.ok(!state().draft.floating && !state().dirty);
});

test('reject invalid intervals, reset drafts and preserve changes from other clients', async () => {
  const { editor, state, remote } = fixture();
  await editor.load();
  editor.day(2, { to: '08:00' });
  assert.equal(state().invalid, 2);
  assert.equal(await editor.save(), false);
  editor.reset();
  assert.equal(state().dirty, false);
  editor.toggle('desktop');
  remote().version = '2';
  assert.equal(await editor.save(), false);
  assert.ok(state().conflict && remote().desktop);
  await editor.load();
  assert.ok(!state().conflict && !state().dirty);
});

test('storefront uses Romanian time year-round, including the closing boundary', async () => {
  const { openingHours, dialNumber } = await import('../../website/cubis-phone.mjs');
  const { week } = fixture().remote();
  assert.equal(openingHours(week, new Date('2026-07-06T06:00:00Z')).open, true);
  assert.equal(openingHours(week, new Date('2026-12-07T06:00:00Z')).open, false);
  assert.equal(openingHours(week, new Date('2026-12-07T07:00:00Z')).open, true);
  assert.equal(openingHours(week, new Date('2026-12-07T16:00:00Z')).open, false);
  assert.equal(openingHours(week, new Date('2026-12-06T22:30:00Z')).today, 0);
  assert.equal(openingHours(week).summary, 'Luni–Vineri · 09:00–18:00');
  week[2].open = false;
  assert.equal(openingHours(week, new Date('2026-12-09T12:00:00Z')).summary, 'Azi · Închis');
  for (const raw of ['+40 722 000 111', '0040 722 000 111', '0722 000 111', '722000111']) {
    assert.equal(dialNumber(raw), '+40722000111');
  }
  assert.equal(dialNumber('+44 20 1234 5678'), '+442012345678');
  for (const value of ['invalid', null, '1234', '0722000111x']) assert.equal(dialNumber(value), '');
});

test('storefront honors disabled locations and never enables new buttons on a failed request', async t => {
  const { phonePreferences } = await import('../../website/cubis-phone.mjs');
  const { remote } = fixture();
  const fetchSettings = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ ...remote(), desktop: false, floatingDevice: 'both', floatingPages: 'all' }));
  const saved = await phonePreferences(false);
  assert.ok(saved.menu && saved.floating && !saved.desktop);
  assert.equal(saved.floatingDevice, 'both');
  assert.equal(saved.floatingPages, 'all');
  for (const invalid of [async () => Response.json({}), async () => new Response('', { status: 503 }),
    async () => { throw new Error('offline'); }]) {
    fetchSettings.mock.mockImplementation(invalid);
    const result = await phonePreferences(false);
    assert.ok(!result.desktop && !result.menu && !result.floating);
  }
});

test('the mobile and desktop summary use the same local day as the storefront', async () => {
  const { todayLabel } = require('../../shared/phone');
  const { week } = fixture().remote();
  assert.equal(todayLabel(week, new Date('2026-12-06T21:40:00Z')), 'Azi · Închis');
  assert.equal(todayLabel(week, new Date('2026-12-06T22:10:00Z')), 'Azi · 09:00–18:00');
});
