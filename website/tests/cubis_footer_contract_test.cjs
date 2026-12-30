const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const website = path.join(__dirname, '..');
const core = fs.readFileSync(path.join(website, 'cubis-storefront.mjs'), 'utf8').replace(/\r\n/g, '\n');
const html = fs.readFileSync(path.join(website, 'index.html'), 'utf8');
const home = fs.readFileSync(path.join(website, 'cubis-home.mjs'), 'utf8');
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const sections = Array.from({ length: 2 }, () => ({
  open: true,
  summary: { tabIndex: 0, addEventListener(event, callback) { this.onClick = callback; } },
  querySelector() { return this.summary; },
}));
const mobile = { matches: true, addEventListener(event, callback) { this.onChange = callback; } };
const context = vm.createContext({
  escapeHtml, icon: name => `<svg data-icon="${name}"></svg>`,
  document: { querySelectorAll: () => sections }, window: { matchMedia: () => mobile },
});
vm.runInContext(core.slice(core.indexOf('function cleanCompany'), core.indexOf('function categoryIdentity')), context);
vm.runInContext(core.slice(core.indexOf('function shellFooter'), core.indexOf('class CatalogSearch')), context);
context.filters = { categories: [{ id: 'root & one', name: 'Categorie <test>' }, { id: 'child', parent_id: 'root & one', name: 'Subcategorie' }] };
context.config = { company: { legal_name: 'Cubis & Company', email: 'support@example.com', phone: '+40 123 456', address: 'Strada Test', cui: 'RO1234', city: 'Test', county: 'Test', registration_number: 'J123' } };
const footer = vm.runInContext('shellFooter(filters, config)', context);
for (const route of ['/livrare-si-plata', '/politica-de-retur', '/termeni-si-conditii', '/politica-de-confidentialitate', '/contact', '/urmarire-comanda', '/solicita-retur', '/garantii-si-reclamatii', '/politica-cookies', '/plata-si-facturare', '/siguranta-produselor', '/solutionarea-litigiilor', '/conditii-b2b', '/accesibilitate']) {
  assert.ok(footer.includes(`href="${route}"`), `preserve ${route}`);
}
assert.match(footer, /data-cookie-settings/);
assert.match(footer, /href="https:\/\/cab-it\.ro\/"/);
assert.match(footer, /assets\/cab-it-original\.png/);
assert.deepEqual(fs.readFileSync(path.join(website, 'assets/cab-it-original.png')), fs.readFileSync(path.join(website, '../assets/images/cab-it-logo.png')));
assert.match(footer, /mailto:support@example.com/);
assert.match(footer, /tel:\+40123456/);
assert.match(footer, /Cubis &amp; Company/);
assert.doesNotMatch(footer, /Subcategorie|Piese mici|Posibilități mari|facebook|instagram|tiktok/i);
assert.match(footer, /class="cs-footer__sal" href="https:\/\/reclamatiisal\.anpc\.ro\/"[^>]*>\s*<img src="\/assets\/anpc-sal\.png"/);
assert.doesNotMatch(footer, /anpc-logo\.png|Depune o reclamație/);
assert.match(footer, /anpc-sal\.png[^>]*>\s*<\/a>\s*<a [^>]*href="https:\/\/www\.anpc\.ro\/"[^>]*>anpc\.ro<\/a>/);
assert.match(footer, /Strada Test, Test</);
assert.match(footer, /CUI: RO1234/);
assert.match(footer, /Reg. Com.: J123/);
assert.match(footer, /Informații &amp; Politici/);
assert.match(footer, /cs-footer__social"[^>]+hidden/);
assert.equal((footer.match(/Designed by/g) || []).length, 1);
assert.equal((footer.match(/data-footer-section/g) || []).length, 2);
assert.doesNotMatch(footer, /assets\/payments/);
assert.doesNotMatch(vm.runInContext('shellFooter({}, {})', context), /tel:|mailto:|undefined|cs-footer__help|cs-footer__legal/);
context.config.payments = { card_enabled: true, stripe_configured: true };
const enabled = vm.runInContext('shellFooter({}, config)', context);
const compact = vm.runInContext('shellFooter({}, config, true)', context);
assert.match(compact, /cs-checkout-footer/);
assert.doesNotMatch(compact, /data-footer-section|cs-footer__help|cs-footer__social|cs-footer__assurance/);
for (const part of ['class="cs-brand is-footer"', 'Cubis &amp; Company', 'RO1234', 'J123', '/termeni-si-conditii',
  '/politica-de-retur', '/politica-de-confidentialitate', 'data-cookie-settings', 'https://reclamatiisal.anpc.ro/', 'https://www.anpc.ro/']) {
  assert.ok(compact.includes(part), 'checkout preserves ' + part);
}
assert.doesNotMatch(vm.runInContext('shellFooter({}, {}, true)', context), /cs-footer__payments|undefined/);
for (const name of ['visa', 'mastercard', 'google-pay', 'apple-pay', 'stripe']) {
  assert.ok(compact.includes('/assets/payments/' + name + '.svg'));
  assert.ok(enabled.includes('/assets/payments/' + name + '.svg'));
  assert.ok(fs.existsSync(path.join(website, 'assets/payments', name + '.svg')));
}
vm.runInContext('bindFooterSections()', context);
assert.deepEqual(sections.map(section => section.open), [false, false]);
assert.ok(sections.every(section => section.summary.tabIndex === 0));
let prevented = false;
sections[0].summary.onClick({ preventDefault() { prevented = true; } });
assert.equal(prevented, false, 'native mobile disclosure must remain operable');
mobile.matches = false;
mobile.onChange();
assert.ok(sections.every(section => section.open && section.summary.tabIndex === -1));
sections[0].summary.onClick({ preventDefault() { prevented = true; } });
assert.equal(prevented, true, 'desktop columns stay expanded');
assert.match(html, /autocomplete="email"/);
assert.match(html, /data-newsletter-message role="status"/);
assert.match(home, /bindNewsletter\(\{ previewDemo: PREVIEW_DEMO \}\)/);
assert.match(html, /id="newsletter-consent"/);
console.log('cubis-footer: OK · original logos, preserved links/company data, safe escaping, responsive disclosures, shared newsletter binding');
