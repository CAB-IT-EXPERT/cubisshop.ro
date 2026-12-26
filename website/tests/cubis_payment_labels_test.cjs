const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '../cubis-checkout.mjs'), 'utf8');
const shop = fs.readFileSync(path.resolve(__dirname, '../cubis-storefront.mjs'), 'utf8');
const render = source.slice(source.indexOf('function renderPaymentMethods()'), source.indexOf('function renderTotals()'));
const escape = shop.slice(shop.indexOf('function escapeHtml('), shop.indexOf('export function safeUrl('));
function checkout(payments, overrides = {}) {
  const elements = { paymentMethods: {} };
  vm.runInNewContext(escape + render + '\nrenderPaymentMethods()', {
    elements, state: { config: { payments }, availableWallets: new Set(), ...overrides },
    wallets: [{ value: 'google_pay', name: 'Google Pay' }, { value: 'apple_pay', name: 'Apple Pay' }],
    selectedMethod: () => overrides.manualMethod || '', icon: () => '', updateSubmitButton() {},
  });
  return elements.paymentMethods.innerHTML;
}
test('Checkout escapes custom payment names and preserves payment codes and selection', () => {
  const html = checkout({ card_enabled: true, cash_on_delivery_enabled: true,
    card_label: '  Card & <b>online</b> ', cash_on_delivery_label: 'Plătesc la livrare' });
  assert.match(html, /<strong>Card &amp; &lt;b&gt;online&lt;\/b&gt;<\/strong>/);
  assert.match(html, /<strong>Plătesc la livrare<\/strong>/);
  assert.match(html, /value="card" checked/);
  assert.match(html, /value="cash_on_delivery"/);
  assert.equal(html.match(/ checked/g).length, 1);
});

test('Configured order, eligibility, first purchase, previous purchase and manual selection are independent', () => {
  const methods = { card_enabled: true, cash_on_delivery_enabled: true, first_order_method: 'apple_pay',
    method_order: ['cash_on_delivery', 'google_pay', 'card', 'apple_pay'] };
  const ready = { availableWallets: new Set(['apple_pay', 'google_pay']) };
  const html = checkout(methods, ready);
  assert.deepEqual([...html.matchAll(/value="([^"]+)"/g)].map(match => match[1]), methods.method_order);
  assert.match(html, /value="apple_pay" checked/);
  assert.match(checkout(methods), /value="cash_on_delivery" checked/);
  assert.match(checkout(methods, { ...ready, lastMethod: 'google_pay' }), /value="google_pay" checked/);
  assert.match(checkout(methods, { ...ready, lastMethod: 'google_pay', manualMethod: 'card' }), /value="card" checked/);
});

test('Checkout keeps standard names for older settings and handles single and disabled methods', () => {
  const single = checkout({ card_enabled: false, cash_on_delivery_enabled: true, cash_on_delivery_label: ' ' });
  assert.match(single, /Ramburs la curier/);
  assert.match(single, /value="cash_on_delivery" checked/);
  assert.doesNotMatch(single, /value="card"/);
  assert.match(checkout({ card_enabled: true }), /Card online/);
  assert.match(checkout({}), /Nu există momentan/);
});
