import assert from "node:assert/strict";
import { activeShippingMethods, shippingAmount } from "../cubis-shipping.mjs";

const courier = { cost: "25.00", free_above: "399.99" };
const pickup = { cost: 0, is_active: true };
const config = { shipping_methods: [{ cost: 99, is_active: false }, courier, pickup] };
assert.deepEqual(activeShippingMethods(config), [courier, pickup]);
assert.deepEqual(activeShippingMethods(null), []);
assert.equal(shippingAmount(null, 150), null);
assert.equal(shippingAmount(courier, 399.98), 25);
assert.equal(shippingAmount(courier, 399.99), 0);
assert.equal(shippingAmount(courier, 100.21 + 299.78), 0);
assert.equal(shippingAmount(courier, 400), 0);
assert.equal(shippingAmount(pickup, 1), 0);
for (const free_above of [null, 0, undefined]) {
  assert.equal(shippingAmount({ cost: "19.99", free_above }, 500), 19.99);
}
console.log("Shared cart and checkout delivery costs, activation, method order and thresholds OK");
