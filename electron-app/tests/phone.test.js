const test = require('node:test');
const assert = require('node:assert/strict');
const { createEditor, createWhatsAppPages, pages } = require('../../shared/phone');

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
    assert.equal(result.week, null, 'Do not advertise demo hours if the live schedule is unavailable');
  }
});

test('phone page choices migrate, save independently and reset', async () => {
  const { editor, state, remote } = fixture();
  await editor.load();
  assert.deepEqual(state().draft.phonePages, { home: true, catalog: false, product: false, cart: false, checkout: false });
  for (const { key } of pages) editor.togglePage(key);
  editor.togglePage('unknown');
  assert.equal(await editor.save(), true);
  await editor.load();
  assert.deepEqual(remote().phonePages, { home: false, catalog: true, product: true, cart: true, checkout: true });
  editor.togglePage('product');
  editor.reset();
  assert.equal(state().draft.phonePages.product, true);
  assert.equal(remote().desktop && remote().menu, true);
  assert.equal(remote().floatingDevice, 'mobile');
});

test('WhatsApp saves its own page settings, checks the response and recovers after conflicts', async () => {
  const current = { whatsappVersion: 'one', whatsappPages: Object.fromEntries(pages.map(page => [page.key, true])) };
  let state, mode = 'conflict';
  const editor = createWhatsAppPages(async input => {
    if (!input) return current;
    assert.deepEqual(Object.keys(input).sort(), ['scope', 'version', 'whatsappDevice', 'whatsappPages']);
    assert.equal(input.scope, 'whatsapp');
    assert.equal(input.version, 'one');
    if (mode === 'conflict') return { error: 'Conflict', conflict: true };
    if (mode === 'unchanged') return current;
    return { whatsappVersion: 'two', whatsappPages: input.whatsappPages };
  }, view => { state = view; });
  await editor.refresh();
  await editor.toggle('product');
  assert.equal(state.error, 'Conflict');
  assert.equal(state.values.product, true);
  mode = 'unchanged';
  await editor.refresh();
  await editor.toggle('product');
  assert.match(state.error, /confirma/);
  mode = 'saved';
  await editor.refresh();
  await editor.toggle('product');
  assert.deepEqual(state.values, { ...current.whatsappPages, product: false });
  assert.equal(state.error, '');
});

test('WhatsApp device changes are confirmed, persist with page toggles and roll back on failure', async () => {
  let current = { whatsappVersion: '1', whatsappPages: Object.fromEntries(pages.map(page => [page.key, true])) };
  let view, saves = 0, reject = false;
  const editor = createWhatsAppPages(async input => {
    if (input && !reject) {
      current = { ...input, whatsappVersion: String(++saves + 1) };
    }
    return current;
  }, state => { view = state; });
  await editor.refresh();
  assert.equal(view.device, 'both');
  await editor.choose('tablet');
  await editor.choose(['mobile']);
  await editor.choose('both');
  assert.equal(saves, 0);
  await editor.choose('mobile');
  await editor.toggle('product');
  await editor.refresh();
  assert.equal(view.device, 'mobile');
  assert.equal(view.values.product, false);
  await editor.choose('desktop');
  assert.equal(view.device, 'desktop');
  assert.equal(view.values.product, false);
  reject = true;
  await editor.choose('both');
  assert.equal(view.device, 'desktop');
  assert.match(view.error, /confirma/);
});

test('a late WhatsApp page refresh cannot discard a more recent switch', async () => {
  const initial = { whatsappVersion: '1', whatsappPages: Object.fromEntries(pages.map(page => [page.key, true])) };
  let release, state;
  const editor = createWhatsAppPages(async input => {
    if (input) return { whatsappVersion: '2', whatsappPages: input.whatsappPages };
    if (!state?.values) return initial;
    return new Promise(resolve => { release = () => resolve(initial); });
  }, view => { state = view; });
  await editor.refresh();
  const refresh = editor.refresh();
  await editor.toggle('home');
  release();
  await refresh;
  assert.equal(state.values.home, false);
  assert.equal(state.busy, false);
});

test('the storefront respects all combinations of page switches and the phone master', async () => {
  const { floatingVisibility } = await import('../../website/cubis-phone.mjs');
  const { remote } = fixture();
  for (const { key } of pages) {
    assert.deepEqual(floatingVisibility(remote(), key), { phone: key === 'home', whatsapp: true });
    for (const phone of [false, true]) for (const whatsapp of [false, true]) {
      const data = { ...remote(), phonePages: { [key]: phone }, whatsappPages: { [key]: whatsapp } };
      assert.deepEqual(floatingVisibility(data, key), { phone, whatsapp });
      assert.deepEqual(floatingVisibility({ ...data, floating: false }, key), { phone: false, whatsapp });
    }
  }
  assert.deepEqual(floatingVisibility(remote()), { phone: false, whatsapp: true });
  assert.deepEqual(floatingVisibility({ ...remote(), floatingPages: 'all' }), { phone: true, whatsapp: true });
});

test('the mobile and desktop summary use the same local day as the storefront', async () => {
  const { todayLabel } = require('../../shared/phone');
  const { week } = fixture().remote();
  assert.equal(todayLabel(week, new Date('2026-12-06T21:40:00Z')), 'Azi · Închis');
  assert.equal(todayLabel(week, new Date('2026-12-06T22:10:00Z')), 'Azi · 09:00–18:00');
});

test('a special period saves independently of unsaved changes and validates the server confirmation', async () => {
  const { specialPreset } = require('../../shared/phone');
  const { editor, state, remote } = fixture();
  await editor.load();
  const leave = specialPreset('Concediu', '2026-12-27');
  const holiday = specialPreset('Crăciun', '2026-12-22');
  editor.day(0, { from: '22:30' });
  editor.toggle('menu');
  editor.togglePage('product');
  assert.ok(await editor.saveSpecial(-1, leave));
  assert.ok(await editor.saveSpecial(-1, holiday));
  assert.deepEqual(remote().specialHours, [holiday, leave]);
  assert.equal(remote().menu, true);
  assert.equal(remote().week[0].from, '09:00');
  assert.equal(remote().phonePages.product, false);
  assert.ok(state().draft.phonePages.product && state().dirty && state().invalid === 0);
  assert.equal(await editor.saveSpecial(-1, leave), false);
  assert.match(state().error, /deja/);
  editor.reset();
  assert.equal(state().draft.specialHours.length, 2);
  assert.ok(await editor.saveSpecial(0, { ...holiday, open: true, label: '  Ore speciale  ' }));
  assert.equal(remote().specialHours[0].label, 'Ore speciale');
  assert.ok(await editor.saveSpecial(0, null));
  assert.ok(await editor.saveSpecial(0, null));
  assert.deepEqual(remote().specialHours, []);
  const legacy = createEditor({ company: async () => ({}), settings: async () => ({ ...remote(), specialHours: undefined }) }, () => {});
  await legacy.load();
  assert.equal(await legacy.saveSpecial(-1, leave), false);
});

test('calendar shortcuts, year boundaries, calendar validation, overlaps and duration', async () => {
  const { specialPreset, moveStart, specialPreview, lastDay } = require('../../shared/phone');
  const { validDate, validPeriods } = await import('../../website/cubis-schedule.mjs');
  assert.equal(specialPreset('Mâine', '2026-12-31').start, '2027-01-01');
  assert.equal(specialPreset('Crăciun', '2026-12-27').start, '2027-12-25');
  assert.equal(specialPreset('Anul Nou', '2026-12-25').end, '2027-01-02');
  assert.equal(lastDay('2028-02-27', 3), '2028-02-29');
  assert.equal(lastDay('2026-03-28', 3), '2026-03-30');
  const leave = specialPreset('Concediu', '2026-03-27');
  assert.equal(moveStart(leave, '2026-12-27').end, '2027-01-02');
  assert.equal(specialPreview(fixture().remote().week, [leave], 0, leave).error, '');
  assert.match(specialPreview(fixture().remote().week, [leave], -1, { ...leave, start: leave.end }).error, /deja/);
  for (const date of ['2026-02-29','2026-04-31','2026-13-01','2026-01-00','01-03-2027','',null]) assert.equal(validDate(date), false);
  for (const rows of [[leave,leave], [{...leave, to:'09:00'}], [{...leave, end:'2024-01-01'}], [null], {}]) assert.equal(validPeriods(rows), false);
});

test('special hours override weekends, include the last day, respect DST and restore the usual week', async () => {
  const { openingHours } = await import('../../website/cubis-phone.mjs');
  const { todayLabel, specialPreset } = require('../../shared/phone');
  const { week } = fixture().remote();
  const periods = [specialPreset('Crăciun', '2026-12-01'),
    {...specialPreset('Azi', '2026-12-27'), open:true, from:'10:30', to:'13:00'}];
  const at = instant => openingHours(week, new Date(instant), periods);
  assert.equal(at('2026-12-24T21:59Z').active, undefined);
  assert.equal(at('2026-12-24T22:00Z').active.label, 'Crăciun');
  assert.equal(at('2026-12-25T10:00Z').open, false);
  assert.equal(at('2026-12-26T21:59Z').message[3], 'Deschidem duminică, 27 dec. la 10:30');
  assert.equal(at('2026-12-27T08:30Z').open, true);
  assert.equal(at('2026-12-27T11:00Z').open, false);
  assert.equal(at('2026-12-28T07:00Z').open, true);
  assert.equal(at('2026-12-28T07:00Z').summary, 'Luni–Vineri · 09:00–18:00');
  const summer = [{...periods[1], start:'2026-03-29',end:'2026-03-29'}];
  assert.equal(openingHours(week, new Date('2026-03-29T07:30Z'), summer).open, true);
  assert.equal(todayLabel(week, new Date('2026-03-29T07:30Z'), summer), 'Azi · 10:30–13:00');
});

test('Romanian holiday icons are searchable and the site only renders local artwork', async () => {
  const { scheduleGroups, findScheduleIcons, periodIcon, scheduleIconSvg } = require('../../shared/phone');
  const { periodIcon: websiteIcon } = await import('../../website/cubis-schedule.mjs');
  const all = findScheduleIcons();
  assert.equal(new Set(all.map(({ id }) => id)).size, all.length);
  for (const { id, name } of all) {
    assert.match(id, /^[a-z][a-z0-9-]{0,39}$/);
    assert.match(scheduleIconSvg(id), /^<svg .*<\/svg>$/);
    assert.equal(websiteIcon({ icon: id, label: 'Alt nume' }).id, id);
    assert.equal(periodIcon({ label: name }).id, id, name);
  }
  for (const group of scheduleGroups) assert.ok(findScheduleIcons('', group).length);
  assert.deepEqual(findScheduleIcons('01 decembrie').map(item => item.id), ['romania']);
  assert.equal(periodIcon({ label: 'Sfântul Andrei' }).id, 'andrew');
  for (const [query, expected] of [['craciun', 'christmas'], ['MĂRȚIȘOR', 'martisor'], ['1 decembrie', 'romania'],
    ['Învierea', 'easter'], ['VACANTA', 'beach'], ['munte', 'mountain'], ['tricolor', 'romania']]) {
    assert.ok(findScheduleIcons(query).some(item => item.id === expected), query);
  }
  assert.equal(periodIcon({ label: 'Concediu' }).id, 'beach');
  assert.equal(periodIcon({ label: 'Crăciun', icon: 'none' }), null);
  for (const id of ['constructor', 'unknown', '__proto__', '<img onerror=alert(1)>']) {
    assert.equal(scheduleIconSvg(id), '');
    assert.equal(periodIcon({ label: 'Inventar', icon: id }).id, 'calendar');
  }
});

test('explicit icons persist, can be removed, and cannot be silently lost on save', async () => {
  const { specialPreset } = require('../../shared/phone');
  const { openingHours } = await import('../../website/cubis-phone.mjs');
  const { editor, remote } = fixture();
  const period = specialPreset('Crăciun', '2026-12-01');
  await editor.load();
  assert.equal(await editor.saveSpecial(-1, { ...period, icon: '<svg>' }), false);
  for (const icon of ['eve', 'none', undefined]) {
    assert.ok(await editor.saveSpecial(remote().specialHours?.length ? 0 : -1, { ...period, icon }));
    const data = remote();
    assert.deepEqual(data.specialHours, [icon ? { ...period, icon } : period]);
    const at = date => openingHours(data.week, new Date(date + 'T09:00Z'), data.specialHours);
    assert.equal(at('2026-12-24').special.icon, icon);
    assert.equal(at('2026-12-25').active.icon, icon);
    assert.equal(at('2026-12-27').special, undefined);
  }
  const legacy = createEditor({ company: async () => ({}), settings: async () => remote() }, () => {});
  await legacy.load();
  assert.equal(await legacy.saveSpecial(0, { ...period, icon: 'christmas' }), false);
});

test('next opening skips adjacent closures and handles a fully closed week', async () => {
  const { nextOpening } = await import('../../website/cubis-schedule.mjs');
  const { week } = fixture().remote();
  const closed = week.map(d => ({...d,open:false}));
  const rows = [{start:'2026-12-23',end:'2027-01-01', open:false}, {start:'2027-01-02',end:'2027-02-15',open:false}];
  assert.equal(nextOpening(week, rows, '2026-12-26'), 'Deschidem marți, 16 feb. la 09:00');
  assert.equal(nextOpening(closed, rows, '2026-12-26'), '');
  rows.push({start:'2027-03-01',end:'2027-03-02',open:true,from:'08:15'});
  assert.equal(nextOpening(closed, rows, '2026-12-26'), 'Deschidem luni, 1 mart. la 08:15');
});
