const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

const source = readFileSync(join(__dirname, "../cubis-checkout.mjs"), "utf8");
const handlers = source.slice(source.indexOf("function setFormValue"), source.indexOf("const refreshCoupon = bindCoupon"));
const profile = { full_name: "Client", address: "Acasă", postal_code: "010101", email: "client@example.test" };
const office = { recipient_name: "Colega", address: "Birou", postal_code: "020202", is_default: true };

function checkout(addresses, session = true) {
  const fields = Object.fromEntries(["customer_name", "address", "postal_code", "customer_email", "company_name", "customer_type"]
    .map(name => [name, { value: "" }]));
  const context = {
    form: { elements: fields }, state: {}, escapeHtml: String,
    elements: { savedAddresses: {}, accountNote: { classList: { add() {} }, querySelector: () => ({}) } },
    STORAGE_KEYS: { customerToken: "token", customerProfile: "profile" },
    localStorage: { getItem: key => key === "profile" ? JSON.stringify(profile) : "session", setItem() {} },
    customerApi: {
      me: async () => { if (!session) throw new Error("Expired"); return { customer: profile }; },
      addresses: async () => addresses,
    },
  };
  return { fields, ...vm.runInNewContext(handlers + "\n({ loadCustomer, applyDeliveryAddress })", context) };
}

test("the verified default address wins over cached account data and other saved addresses", async () => {
  const { fields, loadCustomer } = checkout([{ address: "Altă adresă" }, office]);
  await loadCustomer();
  assert.equal(fields.address.value, "Birou");
  assert.equal(fields.customer_name.value, "Colega");
  assert.equal(fields.postal_code.value, "020202");
  assert.equal(fields.customer_email.value, profile.email);
});

test("choosing a delivery address leaves edited contact and invoice data intact", async () => {
  const { fields, loadCustomer, applyDeliveryAddress } = checkout([]);
  await loadCustomer();
  assert.equal(fields.address.value, profile.address);
  fields.customer_email.value = "nou@example.test";
  fields.company_name.value = "Client SRL";
  applyDeliveryAddress({ ...office, postal_code: "" }, { force: true });
  assert.equal(fields.address.value, "Birou");
  assert.equal(fields.postal_code.value, "");
  assert.equal(fields.customer_email.value, "nou@example.test");
  assert.equal(fields.company_name.value, "Client SRL");
});

test("a stale session does not prefill cached personal details", async () => {
  const { fields, loadCustomer } = checkout([office], false);
  await loadCustomer();
  assert.equal(fields.address.value, "");
  assert.equal(fields.customer_email.value, "");
});
