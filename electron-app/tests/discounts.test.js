const test = require('node:test');
const assert = require('node:assert/strict');
const offers = require('../../shared/discounts');
const fixture = require('../scripts/fixtures-discounts.cjs');

const now = '2026-03-07 10:00:00';
const [base] = fixture().items;

test('Discounts use Romanian shop time including winter, summer and midnight', () => {
  assert.equal(offers.shopTime(new Date('2026-01-31T22:00:00Z')), '2026-02-01 00:00:00');
  assert.equal(offers.shopTime(new Date('2026-06-30T21:00:00Z')), '2026-07-01 00:00:00');
});

test('Campaigns are active at both inclusive boundaries and never before their start', () => {
  const timed = { ...base, valid_from: '2026-03-07T10:00', valid_until: '2026-03-07 11:00:00' };
  assert.equal(offers.status(timed, '2026-03-07 09:59:59'), 'scheduled');
  assert.equal(offers.status(timed, now), 'active');
  assert.equal(offers.status(timed, timed.valid_until), 'active');
  assert.equal(offers.status(timed, '2026-03-07 11:00:01'), 'expired');
  assert.equal(offers.status({ ...timed, is_active: false }, now), 'off');
  assert.equal(offers.status(base, now), 'active');
});

test('Search ignores Romanian accents and keeps the overall metrics independent of the status filter', () => {
  const items = fixture().items.slice(0,5);
  const all = offers.list(items, '', 'all', now);
  assert.deepEqual(all.counts, { all: 5, active: 2, scheduled: 1, off: 1, expired: 1 });
  assert.deepEqual(all.totals, { active: 2, banners: 1, applications: 16, discount: 333.5 });
  const result = offers.list(items, ' TROTINETA ', 'active', now);
  assert.deepEqual(result.rows.map(row => row.item.code), ['URBAN15']);
  assert.deepEqual(result.totals, all.totals);
  const scheduled = offers.list(items, 'foto25', 'active', now);
  assert.equal(scheduled.rows.length, 0);
  assert.equal(scheduled.counts.scheduled, 1);
  assert.equal(offers.list(items, 'cadou', 'all', now).rows.length, 1);
  assert.equal(offers.list([], '', 'all', now).counts.all, 0);
});

test('Amount checks support percentages and fixed benefits above 100 lei', () => {
  const check = changes => offers.validate({ ...base, ...changes });
  for (const value of [-1, 0, 100.01, NaN, Infinity]) assert.equal(check({ discount_value: value }).step, 0);
  assert.equal(check({ discount_value: 100, min_order_value: null }), null);
  assert.equal(check({ discount_value: 125.5, discount_type: 'fixed' }), null);
  assert.equal(check({ min_order_value: -1 }).step, 0);
  assert.equal(check({ code: 'FOTO 25' }).step, 0);
  assert.equal(check({ code: 'RE-25_TEST' }), null);
  assert.equal(check({ title: '  ' }).step, 0);
});

test('Product, audience and date errors point to the correct editor section', () => {
  const selected = { ...base, audience: 'selected', scope: 'product' };
  assert.equal(offers.validate(selected).step, 1);
  selected.customer_ids = ['c1'];
  assert.equal(offers.validate(selected).step, 1);
  selected.product_ids = Array.from({length:2500}, (_,i)=>String(i));
  assert.equal(offers.validate(selected), null);
  assert.equal(offers.validate({ ...selected, product_ids: [...selected.product_ids, 'x'] }).step, 1);
  assert.equal(offers.validate({ ...base, valid_from: now, valid_until: '2026-03-07T10:00' }).step, 2);
  assert.equal(offers.validate({ ...base, valid_from: now, valid_until: '2026-03-07T09:00' }).step, 2);
  assert.equal(offers.validate({ ...base, valid_from: now }), null);
});

test('Old single-product promotions and new multiple selection labels', () => {
  assert.equal(offers.scope({scope:'product', product_id:'legacy'}), '1 produs');
  assert.equal(offers.scope({scope:'product', product_ids:['a','b']}), '2 produse');
  assert.equal(offers.audience({audience:'selected', customer_ids:['c']}), '1 client selectat');
  assert.equal(offers.audience({audience:'selected', customer_count:8}), '8 clienți selectați');
});

test('An open campaign list refreshes on status changes only, and the timer stops after closing', t => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: Date.parse('2026-03-07T07:59:45Z') });
  const upcoming = { ...base, valid_from: '2026-03-07 10:00:00', valid_until: '2026-03-07 10:00:30' };
  const seen = [];
  const stop = offers.watchStatus([upcoming], () => seen.push(offers.status(upcoming)));
  t.mock.timers.tick(15000);
  assert.deepEqual(seen, ['active']);
  t.mock.timers.tick(30000);
  assert.deepEqual(seen, ['active']);
  t.mock.timers.tick(15000);
  assert.deepEqual(seen, ['active', 'expired']);
  stop();
  t.mock.timers.setTime(Date.parse('2026-03-07T07:59:00Z'));
  t.mock.timers.tick(15000);
  assert.equal(seen.length, 2);
});
