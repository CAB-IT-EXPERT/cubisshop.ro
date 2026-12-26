const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const source = readFileSync(join(__dirname, "../cubis-payment-result.mjs"), "utf8");
const handlers = source.slice(source.indexOf("function storedCheckout"), source.indexOf("async function cancelPayment"));
const rows = [{ id: "set::blue", quantity: 2 }];

function receipt(stored, cart = rows, payment = "paid", walletId = null) {
  const card = { setAttribute() {} };
  let cleared = 0;
  const context = {
    card, params: new URLSearchParams("session_id=cs_test_sample&comanda=CS-123&status=cod"),
    reference: "a".repeat(64), rememberGuestPayment() {}, recordPurchase() {},
    wallet: walletId && { value: walletId, status: async () => ({payment_status:payment, order:{orderNumber:"CS-123",total:99}}) },
    STORAGE_KEYS: {}, localStorage: { getItem: () => null },
    sessionStorage: {
      getItem: () => JSON.stringify(stored),
      setItem: (_, value) => { stored = JSON.parse(value); },
    },
    icon: () => "", escapeHtml: String, money: String,
    checkoutApi: { stripeStatus: async () => ({payment_status:payment, order:{orderNumber:"CS-123",total:99}}) },
    commerce: { cart: () => cart, clearCart: () => { cleared++; } },
    location: { pathname: "/plata-finalizata", search: "?session_id=cs_test_sample" },
  };
  const actions = vm.runInNewContext(handlers + "\n({confirmCashOnDelivery, confirmPayment})", context);
  return { ...actions, card, cleared: () => cleared, stored: () => stored };
}

test("reopening a cash-on-delivery receipt preserves the current cart and reflects the email result", () => {
  for (const email_sent of [true, false]) {
    const page = receipt({order_number:"CS-123", payment_method:"cash_on_delivery", email_sent});
    page.confirmCashOnDelivery();
    assert.match(page.card.className, /is-success/);
    assert.equal(page.card.innerHTML.includes("Am trimis"), email_sent);
    assert.equal(page.cleared(), 0);
  }
  const stale = receipt({order_number:"CS-456", payment_method:"cash_on_delivery"});
  stale.confirmCashOnDelivery();
  assert.doesNotMatch(stale.card.className, /is-success/);
  assert.equal(stale.cleared(), 0);
});

test("only the original paid card checkout can clear the unchanged cart, once", async () => {
  const order = {order_number:"CS-123", payment_method:"card", cart_snapshot:JSON.stringify(rows)};
  const page = receipt(order);
  await page.confirmPayment();
  await page.confirmPayment();
  assert.equal(page.cleared(), 1);
  const changed = receipt(order, [{id:"set::blue",quantity:3}]);
  await changed.confirmPayment();
  assert.equal(changed.cleared(), 0);
  const pending = receipt(order, rows, "unpaid");
  await pending.confirmPayment();
  assert.equal(pending.cleared(), 0);
  assert.equal(pending.stored().cart_snapshot, order.cart_snapshot);
});

test("wallet receipts only clear the original matching cart, even after switching wallets", async () => {
  for (const wallet of ["apple_pay", "google_pay"]) {
    const stored = { [wallet + "_reference"]: "a".repeat(64), payment_method: "card", cart_snapshot: JSON.stringify(rows) };
    const other = receipt(stored, rows, "paid", wallet === "apple_pay" ? "google_pay" : "apple_pay");
    await other.confirmPayment();
    assert.equal(other.cleared(), 0);
    const original = receipt(stored, rows, "paid", wallet);
    await original.confirmPayment();
    await original.confirmPayment();
    assert.equal(original.cleared(), 1);
  }
});

test("a previous payment cannot reuse the latest order's tracking link or overwrite it", async () => {
  const latest = {order_number:"CS-456", payment_method:"card", tracking_token:"x".repeat(40), cart_snapshot:JSON.stringify(rows)};
  const page = receipt(latest);
  await page.confirmPayment();
  assert.doesNotMatch(page.card.innerHTML, /urmarire-comanda\?token=/);
  assert.equal(page.cleared(), 0);
  assert.deepEqual(page.stored(), latest);
});
