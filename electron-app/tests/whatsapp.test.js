const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createSettings, validPhone } = require('../../shared/whatsapp');

function fixture() {
  const server = {
    company: { id: 7, phone: '0722 000 111', whatsapp_enabled: false, city: 'Brașov' },
    writes: [],
    async getCompanySettings() { return this.company && { ...this.company }; },
    async updateCompanySettings(id, payload) {
      assert.equal(id, this.company.id);
      this.writes.push(payload);
      this.company = payload;
      return { ...payload };
    },
  };
  const states = [];
  const page = createSettings(server, (settings, busy, error) => states.push({ settings, busy, error }));
  return { page, server, states, last: () => states.at(-1) };
}

test('phone validation follows company settings, including local and international numbers', () => {
  for (const phone of ['0722 000 111', '0040 722 000 111', '+40 (722) 000-111', '+33 612345678']) {
    assert.ok(validPhone(phone), phone);
  }
  for (const phone of [null, '', '  ', '07', '0722000111x', '+00000', '1234567890123456']) {
    assert.equal(validPhone(phone), false);
  }
});

test('missing company, empty or invalid phone disables activation without sending a write', async () => {
  const { page, server, last } = fixture();
  for (const phone of ['', '123', null]) {
    server.company = phone === null ? null : { id: 7, phone, whatsapp_enabled: true };
    await page.refresh();
    assert.equal(last().settings.available, false);
    assert.equal(last().settings.enabled, false);
    assert.match(last().settings.reason, /Datele firmei/);
    await page.toggle();
  }
  assert.equal(server.writes.length, 0);
});

test('both directions use the latest company record and duplicate taps submit once', async () => {
  const { page, server, last } = fixture();
  await page.refresh();
  server.company.city = 'Sibiu';
  await Promise.all([page.toggle(), page.toggle(), page.refresh()]);
  assert.equal(server.writes.length, 1);
  assert.equal(server.company.city, 'Sibiu');
  assert.equal(server.company.whatsapp_enabled, true);
  assert.equal(last().settings.enabled, true);
  await page.toggle();
  assert.equal(server.company.whatsapp_enabled, false);
  server.company.whatsapp_enabled = true;
  await page.refresh();
  assert.equal(last().settings.enabled, true);
});

test('a change already made on a second device is not toggled back', async () => {
  const { page, server, last } = fixture();
  await page.refresh();
  server.company.whatsapp_enabled = true;
  await page.toggle();
  assert.equal(server.writes.length, 0);
  assert.equal(last().settings.enabled, true);
});

test('a different contact must be shown before writing', async () => {
  const { page, server, last } = fixture();
  await page.refresh();
  server.company.phone = '0733 000 222';
  await page.toggle();
  assert.equal(server.writes.length, 0);
  assert.match(last().error, /numărul/);
  assert.equal(last().settings.phone, server.company.phone);
  await page.toggle();
  assert.equal(server.company.whatsapp_enabled, true);
});

test('automatic refresh cannot drop a tap or replace the saved value with stale data', async () => {
  const { page, server, last } = fixture();
  await page.refresh();
  let release;
  const read = server.getCompanySettings;
  server.getCompanySettings = () => new Promise(resolve => { release = resolve; });
  const stale = { ...server.company };
  const pending = page.refresh();
  server.getCompanySettings = read;
  await page.toggle();
  release(stale);
  await pending;
  assert.equal(last().settings.enabled, true);
  assert.equal(server.writes.length, 1);
});

test('a failed save leaves the confirmed value visible and allows a retry', async () => {
  const { page, server, last } = fixture();
  await page.refresh();
  const save = server.updateCompanySettings;
  server.updateCompanySettings = async () => { throw new Error('Offline'); };
  await page.toggle();
  assert.equal(last().error, 'Offline');
  assert.equal(last().busy, false);
  assert.equal(last().settings.enabled, false);
  server.updateCompanySettings = save;
  await page.toggle();
  assert.equal(last().error, '');
  assert.equal(last().settings.enabled, true);
});

test('leaving the page before the read finishes prevents stale writes and updates', async () => {
  const { page, server, states } = fixture();
  await page.refresh();
  const request = page.toggle();
  page.dispose();
  const count = states.length;
  await request;
  assert.equal(server.writes.length, 0);
  assert.equal(states.length, count);
});
