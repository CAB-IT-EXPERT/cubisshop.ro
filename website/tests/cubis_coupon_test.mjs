import test from "node:test";
import assert from "node:assert/strict";
import { bindCoupon, orderItems } from "../cubis-coupon.mjs";

const rows = quantity => [{ product: { apiId: "p1", variantId: "blue" }, quantity }];
const automatic = { subtotal: 100, discount_total: 5, promotion_title: "Promoție automată" };
const coupon = { subtotal: 100, discount_total: 10, promotion_code: "CUBIS10" };

function controls(quote) {
  const handlers = {};
  const field = {
    value: "", setAttribute() {}, focus() {},
    addEventListener(name, callback) { handlers[name] = callback; },
  };
  const button = { addEventListener(name, callback) { handlers[name] = callback; } };
  const status = { classList: { toggle() {} } };
  const nodes = { ".cs-checkout-coupon input": field, "[data-coupon-apply]": button, "[data-coupon-status]": status };
  const rendered = [];
  const refresh = bindCoupon({
    quote, render: (result, code) => rendered.push({ result, code }), onBusy() {},
    root: { querySelector: key => nodes[key] },
  });
  return { field, button, status, refresh, apply: handlers.click, latest: () => rendered.at(-1) };
}

function tab(t) {
  const storage = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key),
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else delete globalThis.sessionStorage;
  });
  return storage;
}

test("Coupon uses checkout product and variant ids, preserves automatic discounts and revalidates in checkout", async t => {
  const storage = tab(t);
  const cart = controls(async ({ items, coupon_code }) => {
    assert.deepEqual(items, [{ product_id: "p1", variant_id: "blue", quantity: 1 }]);
    return coupon_code === "CUBIS10" ? coupon : automatic;
  });
  await cart.refresh(rows(1));
  assert.deepEqual(cart.latest(), { result: automatic, code: "" });
  cart.field.value = " cubis10 ";
  await cart.apply();
  assert.deepEqual([...storage.values()], ["CUBIS10"]);
  assert.deepEqual(cart.latest(), { result: coupon, code: "CUBIS10" });
  const corrected = { subtotal: 100, discount_total: 12 };
  const checkout = controls(async ({ coupon_code }) => coupon_code === "CUBIS10" ? corrected : automatic);
  await checkout.refresh(rows(1));
  assert.deepEqual(checkout.latest(), { result: corrected, code: "CUBIS10" });
  assert.equal(checkout.field.readOnly, true);
  await checkout.apply();
  assert.deepEqual(checkout.latest(), { result: automatic, code: "" });
  assert.equal(storage.size, 0);
  assert.equal(checkout.field.readOnly, false);
  assert.deepEqual(orderItems([{ product: { apiId: "p2" }, quantity: 3 }]), [{ product_id: "p2", variant_id: null, quantity: 3 }]);
});

test("An expired code is removed on quantity change without losing an eligible automatic offer", async t => {
  const storage = tab(t);
  const cart = controls(async ({ items, coupon_code }) => {
    if (!coupon_code) return automatic;
    if (items[0].quantity < 2) throw Object.assign(new Error("Minimul nu a fost atins."), { status: 422 });
    return coupon;
  });
  await cart.refresh(rows(2));
  cart.field.value = "CUBIS10";
  await cart.apply();
  await cart.refresh(rows(1));
  assert.equal(storage.size, 0);
  assert.equal(cart.status.textContent, "Minimul nu a fost atins.");
  assert.equal(cart.button.textContent, "Aplică");
  assert.deepEqual(cart.latest(), { result: automatic, code: "" });
});

test("Slow replies cannot replace the most recent totals or restore a code after the cart empties", async t => {
  const storage = tab(t);
  let resolveSlow;
  const cart = controls(({ items, coupon_code }) => {
    if (items[0].quantity === 2) return new Promise(resolve => { resolveSlow = resolve; });
    return Promise.resolve(coupon_code ? coupon : automatic);
  });
  await cart.refresh(rows(1));
  cart.field.value = "CUBIS10";
  await cart.apply();
  const stale = cart.refresh(rows(2));
  await cart.refresh(rows(1));
  resolveSlow({ subtotal: 200, discount_total: 20 });
  await stale;
  assert.deepEqual(cart.latest(), { result: coupon, code: "CUBIS10" });
  const pending = cart.refresh(rows(2));
  await cart.refresh([]);
  resolveSlow(coupon);
  await pending;
  assert.equal(storage.size, 0);
  assert.equal(cart.field.value, "");
  assert.equal(cart.button.disabled, true);
  assert.deepEqual(cart.latest(), { result: null, code: "" });
});
