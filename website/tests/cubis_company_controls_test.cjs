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
const watchers = new Set();
let width = 900;
function matchMedia(query) {
  assert.ok(["(max-width: 900px)", "(min-width: 901px)"].includes(query));
  return {
    get matches() { return query.startsWith("(max") ? width <= 900 : width >= 901; },
    addEventListener(event, fn) { assert.equal(event, "change"); watchers.add(fn); },
    removeEventListener(event, fn) { assert.equal(event, "change"); watchers.delete(fn); },
  };
}
const source = shop.slice(shop.indexOf("let stopWhatsAppWatch"), shop.indexOf("export async function initShell"));
const render = vm.runInNewContext(source.replace("export function", "function") + "\nrenderWhatsApp", {document,matchMedia,icon: () => "logo"});
render({}, true);
assert.ok(!link);
const company = {whatsapp_number:"40726285155"};
render(company, true);
assert.equal(link.href,"https://wa.me/40726285155");
for (const device of ["mobile", "desktop", "both", null]) {
  render(company, true, device);
  assert.equal(watchers.size, Number(device === "mobile" || device === "desktop"));
  for (width of [900, 901, 390, 1280]) {
    watchers.forEach(sync => sync());
    assert.equal(Boolean(link), device === "both" || device === (width <= 900 ? "mobile" : "desktop"));
  }
}
const contact = { href: "https://wa.me/40700000000", querySelector: () => null };
document.querySelectorAll = () => [contact];
render(company, true, "mobile");
assert.ok(!link);
assert.equal(contact.href,"https://wa.me/40726285155");
render(company, false, "desktop");
assert.equal(watchers.size, 0);
assert.ok(!link);
assert.equal(contact.href,"https://wa.me/40726285155");
render({whatsapp_number:""}, true);
assert.ok(!link);
for (const [file, page] of Object.entries({index:"home",magazin:"catalog",produs:"product",cos:"cart",checkout:"checkout"})) {
  assert.ok(read(`../${file}.html`).includes(`data-floating-page="${page}"`), file);
}
for (const page of ["contact", "plata-finalizata", "plata-esuata"]) {
  assert.doesNotMatch(read(`../${page}.html`), /data-floating-page/);
}
assert.match(shop,/href="\/despre-noi">Despre noi/);
assert.match(shop,/href="\/politica-de-confidentialitate#solicitare-gdpr"/);
assert.match(read("../cont.html"),/solicitare-gdpr/);
assert.doesNotMatch(read("../produs.html"),/data-delivery-card/);
assert.match(read("../cubis-product.mjs"),/\["Compatibilități", product.brandNames/);
console.log("Company and storefront controls OK");
