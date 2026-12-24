const test = require('node:test');
const assert = require('node:assert/strict');
const { draft, checkout, stripe, elapsed } = require('../../shared/payments');

const settings = {
  stripe_configured: true, stripe_mode: 'live', stripe_test_mode: false, stripe_sync_errors: 1,
  card_enabled: true, card_label: 'Plată cu cardul', cash_on_delivery_enabled: true, cash_on_delivery_label: 'Ramburs',
};

test('Only editable payment settings are sent and preview uses trimmed checkout labels', () => {
  const values = draft({ ...settings, card_label: ' Card bancar ', cash_on_delivery_label: '  ' });
  assert.deepEqual(values, { card_enabled: true, cash_on_delivery_enabled: true, card_label: 'Card bancar', cash_on_delivery_label: 'Ramburs la curier' });
  assert.equal(checkout(settings, values).changed, true);
  assert.equal(checkout(settings, draft(settings)).changed, false);
  assert.equal(checkout(settings, { ...settings, card_label: ' Plată cu cardul ' }).changed, false);
});

test('All combinations of switches match checkout availability with and without Stripe', () => {
  for (const configured of [true, false]) for (const card of [true, false]) for (const cod of [true, false]) {
    const current = { ...settings, stripe_configured: configured };
    const next = { ...settings, card_enabled: card, cash_on_delivery_enabled: cod };
    const preview = checkout(current, next);
    const ids = preview.visible.map(method => method.id);
    assert.equal(ids.includes('card'), configured && card);
    assert.equal(ids.includes('cod'), cod);
    assert.equal(Boolean(preview.error), !cod && (!card || !configured));
    assert.equal(preview.values.card_enabled, card);
  }
});

test('Stripe mode never labels a test, missing or unknown connection as Live', () => {
  assert.equal(stripe(settings).mode, 'Live');
  assert.equal(stripe({ ...settings, stripe_mode: 'test' }).mode, 'Test');
  assert.equal(stripe({ ...settings, stripe_test_mode: true }).mode, 'Test');
  assert.equal(stripe({ ...settings, stripe_configured: false }).mode, 'Neconfigurat');
  assert.equal(stripe({ ...settings, stripe_mode: null }).mode, 'Conectat');
  assert.equal(elapsed(65), '01:05');
});
