import test from "node:test";
import assert from "node:assert/strict";

// Isolate the storefront's own cart storage. No network or browser session is required.
const storage = new Map();
globalThis.location = new URL("http://localhost/cos?demo=1");
globalThis.window = { location, addEventListener() {} };
globalThis.document = { querySelectorAll: () => [], addEventListener() {}, dispatchEvent() {} };
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
} });

const { commerce, renderShippingProgress } = await import("../cubis-storefront.mjs");
const courier = { cost: "25.00", free_above: "399.99" };
const config = { shipping_methods: [{ cost: "1.00", is_active: false }, courier] };
const product = { id: "p1", slug: "acumulator", sku: "BAT", price: 199.99, sale_price: 179.99, stock_quantity: 3 };
commerce.registerProducts([product, {
  id: "p2", slug: "cablu", price: 49, stock_mode: "unlimited",
  variants: [{ id: "blue", attribute: "Culoare", value: "Albastru", sku: "BLUE", stock_quantity: 2, price: 49, promotion_price: 44 }],
}]);

test("The preview and cart use the first active shipping method and the exact free threshold", () => {
  storage.clear();
  commerce.add("acumulator");
  const first = commerce.cartSummary(config);
  assert.equal(first.savings, 20);
  assert.equal(first.total, 204.99);
  assert.equal(first.delivery, 25);
  assert.equal(first.canCheckout, true);
  commerce.changeQuantity("acumulator", 1);
  assert.equal(commerce.cartSummary(config).delivery, 25);
  commerce.changeQuantity("acumulator", 1);
  const free = commerce.cartSummary(config);
  assert.equal(free.delivery, 0);
  assert.equal(free.total, free.subtotal);
  assert.equal(commerce.cartSummary({}).delivery, null);
  commerce.remove("acumulator");
  assert.equal(commerce.cartSummary(config).canCheckout, false);
});

test("Variant prices, quantities, removals and legacy keys stay independent", () => {
  storage.clear();
  commerce.add("cablu::blue", 1);
  commerce.add("cablu::blue", 10);
  commerce.changeQuantity("cablu::blue", 1);
  const summary = commerce.cartSummary(config);
  assert.equal(summary.rows[0].quantity, 2);
  assert.equal(summary.rows[0].product.variantLabel, "Culoare: Albastru");
  assert.equal(summary.total, 113);
  commerce.remove("cablu::blue");
  for (const id of ["p1", "BAT"]) {
    commerce.add(id);
    assert.equal(commerce.cartSummary(config).total, 204.99);
    commerce.remove(id);
  }
  storage.set("cubis-preview-cart-v1", JSON.stringify([{id: "cablu::gone", quantity: 1}]));
  assert.equal(commerce.cartSummary(config).canCheckout, false);
  assert.equal(commerce.cartSummary(config).rows[0].product, null);
});

test("Only an explicit add carries the popup trigger", () => {
  storage.clear();
  const events = [];
  const record = e => events.push(e.detail);
  commerce.addEventListener("change", record);
  commerce.toggleCart("acumulator");
  commerce.changeQuantity("acumulator", 1);
  commerce.toggleCart("acumulator");
  commerce.clearCart();
  commerce.removeEventListener("change", record);
  assert.deepEqual(events.map(event => event.addedId), ["acumulator", undefined, undefined, undefined]);
});

test("Display 100% only when shipping is free and keep the animated track mounted", () => {
  const meter = { setAttribute(key, value) { this[key] = value; } };
  const percentage = {};
  const message = {};
  const host = {
    classList: { toggle() {} }, style: { setProperty() {} },
    set innerHTML(markup) { assert.ok(!this.firstElementChild); this.firstElementChild = markup; },
    querySelector: key => ({ span: message, ".cs-shipping-meter": meter, ".cs-shipping-percent": percentage })[key],
  };
  const progress = (subtotal, delivery, methods = [courier]) => renderShippingProgress(host, {
    methods, subtotal, delivery, currency: "RON", canCheckout: true,
  });
  progress(179.99, 25);
  assert.equal(percentage.textContent, "45%");
  assert.match(message.innerHTML, /220,00/);
  progress(399.98, 25);
  assert.equal(percentage.textContent, "99%");
  assert.equal(meter["aria-valuenow"], "99");
  progress(399.99, 0);
  assert.equal(percentage.textContent, "100%");
  assert.match(message.innerHTML, /Ai livrare gratuită/);
  progress(100, 25, [{ cost: 25 }]);
  assert.equal(host.hidden, true);
  progress(100, null, []);
  assert.equal(host.hidden, true);
});
