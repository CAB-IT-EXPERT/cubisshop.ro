const test = require('node:test');
const assert = require('node:assert/strict');
const { draft, checkout, stripe, elapsed, methods, move } = require('../../shared/payments');
const buildIcons = require('../../scripts/build-payment-icons.cjs');

test('Both admin apps bundle the current checkout artwork for each method', () => {
  const icons = Object.fromEntries(methods.map(({ id, icon }) => [id, icon]));
  assert.deepEqual(icons, buildIcons(), 'Run node scripts/build-payment-icons.cjs');
  const shared = require('../package.json').build.files.find(entry => entry.from === '../shared');
  for (const file of ['payments.js', 'payment-icons.json']) assert.ok(shared.filter.includes(file));
});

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

test('Wallet switches are independent and cannot replace card or cash on delivery', () => {
  for (let mask = 0; mask < 128; mask++) {
    const [stripeOn, googleReady, appleReady, google, apple, card, cod] =
      Array.from({ length: 7 }, (_, index) => Boolean(mask & (1 << index)));
    const current = { ...settings, stripe_configured: stripeOn,
      google_pay_configured: googleReady, google_pay_enabled: false,
      apple_pay_configured: appleReady, apple_pay_enabled: false };
    const preview = checkout(current, {
      ...current, google_pay_enabled: google, apple_pay_enabled: apple, card_enabled: card, cash_on_delivery_enabled: cod,
    });
    const ids = preview.visible.map(m => m.id);
    assert.equal(ids.includes('google_pay'), stripeOn && googleReady && google);
    assert.equal(ids.includes('apple_pay'), stripeOn && appleReady && apple);
    assert.equal(preview.values.google_pay_enabled, google);
    assert.equal(preview.values.apple_pay_enabled, apple);
    assert.equal(preview.changed, google || apple || !card || !cod);
    assert.equal(Boolean(preview.error), !(stripeOn && card) && !cod);
    assert.equal('google_pay_configured' in preview.values || 'apple_pay_configured' in preview.values, false);
  }
  assert.equal('apple_pay_enabled' in draft({ ...settings, google_pay_enabled: true }), false);
});

test('All 24 payment orders support each default independently and preserve inactive entries', () => {
  const permutations = list => list.length === 0 ? [[]] :
    list.flatMap(value => permutations(list.filter(x => x !== value)).map(tail => [value, ...tail]));
  const orders = permutations(['card', 'cash_on_delivery', 'google_pay', 'apple_pay']);
  for (const order of orders) for (const preferred of order) {
    const current = { ...settings, method_order: order, first_order_method: preferred,
      apple_pay_enabled: true, apple_pay_configured: true, google_pay_enabled: true, google_pay_configured: true };
    const input = draft(current);
    const view = checkout(current, input);
    assert.equal(view.changed, false);
    assert.equal(view.selected.value, preferred);
    assert.deepEqual(view.visible.map(m => m.value), order);
    assert.equal(move(input, order[0], -1), input);
    const moved = checkout(current, move(input, order[1], -1));
    assert.deepEqual(moved.values.method_order, [order[1], order[0], ...order.slice(2)]);
    assert.equal(moved.changed, true);
    assert.equal(moved.selected.value, preferred);
    const off = checkout(current, { ...input, [view.selected.enabled]: false });
    assert.deepEqual(off.ordered.map(m => m.value), order);
    assert.equal(off.values.first_order_method, order.find(value => value !== preferred));
  }
});

test('Shipping overrides in both admin apps are independent of global payment settings', () => {
  const { shipping, shippingPayload, changeShippingPayment } = require('../../shared/payments');
  const global = { ...settings, first_order_method:'card', google_pay_enabled:true, google_pay_configured:true,
    method_order:['card','cash_on_delivery','apple_pay','google_pay'] };
  let rules = {};
  const view = (name = 'Ridicare de la sediu') => shipping(global, name, rules);
  const change = (key, patch) => { rules = changeShippingPayment(rules, view().rows, key, patch); };
  assert.equal(view().selected.value, 'card');
  assert.equal(view().rows[1].fallback, 'Plată la ridicarea din sediu (Numerar / Card)');
  assert.equal(view('Curier').rows[1].fallback, 'Ramburs');
  assert.equal(view().rows[2].active, false);
  change('cash_on_delivery', {delta:-1});
  change('cash_on_delivery', {label:'  Plată la magazin  '});
  change('cash_on_delivery', {preferred:true});
  assert.equal(view().preferred.value, 'cash_on_delivery');
  change('google_pay', {enabled:false});
  assert.deepEqual(view().visible.map(m=>m.value),['cash_on_delivery','card']);
  const payload = shippingPayload(global,'Ridicare de la sediu',rules,true);
  assert.deepEqual(payload.payment_rules, {disabled:['google_pay'],labels:{cash_on_delivery:'Plată la magazin'},
    order:['cash_on_delivery','card','apple_pay','google_pay'],default:'cash_on_delivery'});
  change('cash_on_delivery', {enabled:false});
  assert.equal(view().selected.value,'card');
  assert.equal(view().preferred,undefined);
  change('card',{enabled:false});
  assert.throws(()=>shippingPayload(global,'Sediu',rules,true),/Activează/);
  change('cash_on_delivery',{enabled:true});
  assert.equal(view().rows[0].custom.trim(),'Plată la magazin');
  change('cash_on_delivery',{label:''});
  assert.equal(view().rows[0].custom,'');
  assert.deepEqual(shippingPayload(global,'Sediu',{},true),{payment_rules:{labels:{},disabled:[]}});
  assert.deepEqual(shippingPayload(null,'Curier',undefined,true),{});
  assert.equal(global.method_order[0],'card');
});
