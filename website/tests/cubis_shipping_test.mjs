import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { activeShippingMethods, shippingAmount } from "../cubis-shipping.mjs";
import { renderProductPage } from "../../scripts/generate-product-seo-pages.mjs";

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
for (const free_above of [null, 0, undefined, "", -1, 0.001]) {
  assert.equal(shippingAmount({ cost: "19.99", free_above }, 500), 19.99);
}

test("product shipping rates agree with cart and checkout at the configured minimum", async () => {
  const template = await readFile(new URL("../produs.html", import.meta.url), "utf8");
  for (const [price, free_above, expected] of [
    [299.99, 300, 25], [300, 300, 0], [300.01, 300, 0],
    [399.98, "399.99", 25], [399.99, "399.99", 0], [400, "399.99", 0],
    [400, null, 25], [400, 0, 25],
  ]) {
    const method = { ...courier, free_above, eta_label: "1–2 zile" };
    assert.equal(shippingAmount(method, price), expected);
    const html = renderProductPage(template, { name: "Cablu", slug: "cablu", price }, [method]);
    const schema = JSON.parse(html.match(/<script[^>]+data-gt-product-schema[^>]*>(.*?)<\/script>/s)[1]);
    assert.equal(schema.offers.shippingDetails[0].shippingRate.value, expected.toFixed(2), `price ${price}, threshold ${free_above}`);
  }
});
