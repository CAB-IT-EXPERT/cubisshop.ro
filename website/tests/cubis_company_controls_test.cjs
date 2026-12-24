const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = file => fs.readFileSync(path.resolve(__dirname, file), "utf8");
const shop = read("../cubis-storefront.mjs");
const desktop = read("../../electron-app/renderer/js/shop-commerce.js");
const nodes = {
  "shop-company-phone": { value: "" },
  "company-wa-switch": { getAttribute(k) { return this[k]; }, setAttribute(k,v) { this[k] = v; } },
  "company-wa-row": { classList: { toggle() {} }, setAttribute() {}, removeAttribute() {} },
};
const sync = vm.runInNewContext(desktop.slice(desktop.indexOf("  function companyWhatsAppChecked"),desktop.indexOf("  function openCompany(id")) + "\nsyncCompanyWhatsApp", { $: id => nodes[id], window: { cubisWhatsApp: require("../../shared/whatsapp") } });
const button = nodes["company-wa-switch"];
sync(true);
assert.equal(button.disabled,true);
assert.equal(button["aria-checked"],"false");
nodes["shop-company-phone"].value = "+40 726 285 155";
sync(true);
assert.equal(button.disabled,false);
assert.equal(button["aria-checked"],"true");
nodes["shop-company-phone"].value = "  ";
sync();
assert.equal(button.disabled,true);
assert.equal(button["aria-checked"],"false");

let link;
const document = {
  querySelector: () => link, querySelectorAll: () => [], head: { append() {} },
  createElement: () => ({ dataset:{}, setAttribute() {}, remove() { link = null; } }),
  body: { append(node) { link = node; } },
};
const render = vm.runInNewContext(shop.slice(shop.indexOf("function renderWhatsApp"),shop.indexOf("export async function initShell")) + "\nrenderWhatsApp", {document,icon: () => "logo"});
render({});
assert.ok(!link);
render({whatsapp_number:"40726285155"});
assert.equal(link.href,"https://wa.me/40726285155");
render({whatsapp_number:""});
assert.ok(!link);
assert.match(shop,/href="\/despre-noi">Despre noi/);
assert.match(shop,/href="\/politica-de-confidentialitate#solicitare-gdpr"/);
assert.match(read("../cont.html"),/solicitare-gdpr/);
assert.doesNotMatch(read("../produs.html"),/data-delivery-card/);
assert.match(read("../cubis-product.mjs"),/\["Compatibilități", product.brandNames/);
console.log("Company and storefront controls OK");
