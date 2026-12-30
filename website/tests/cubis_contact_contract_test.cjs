const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const website = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(website, "contact.html"), "utf8");
const css = fs.readFileSync(path.join(website, "cubis-contact.css"), "utf8");
const moduleSource = fs.readFileSync(path.join(website, "cubis-contact.mjs"), "utf8");
const storefront = fs.readFileSync(path.join(website, "cubis-storefront.mjs"), "utf8");

for (const marker of ["data-site-header", "data-site-footer", "data-contact-form", "full_name", "email", "subject", "message"]) {
  assert.ok(html.includes(marker), `contact page is missing ${marker}`);
}
assert.match(html, /data-direct-phone hidden/);
assert.match(html, /data-direct-phone hidden[\s\S]*?<em data-phone-hours><\/em>/);
assert.doesNotMatch(html, /09:00|Luni–Vineri/);
assert.match(html, /data-direct-whatsapp hidden/);
assert.doesNotMatch(html + moduleSource, /(?:wa\.me\/|tel:\+?)\d|40726285155|726 285 155/);
assert.match(html, /mailto:contact@cubisshop\.ro/);
assert.doesNotMatch(html, />\s*Adresă\s*</i, "the contact page must not render an address section");
assert.match(moduleSource, /dialNumber\(company\?\.phone\)/);
assert.match(moduleSource, /company\?\.whatsapp_number/);
assert.ok(moduleSource.includes('https://wa.me/${number}'));
assert.ok(moduleSource.includes('${directWhatsApp.href}?text='));
assert.match(moduleSource, /encodeURIComponent\(whatsappMessage/);
assert.match(moduleSource, /Nume:/);
assert.match(moduleSource, /Email:/);
assert.match(moduleSource, /Subiect:/);
assert.match(moduleSource, /Mesaj:/);
assert.match(moduleSource, /initShell\(\{ active: "contact" \}\)/);
assert.match(storefront, /whatsapp: '<path fill="currentColor" stroke="none"/, "contact actions must use the solid WhatsApp brand glyph");
assert.match(html, /name="channel" value="email" checked[\s\S]*name="channel" value="whatsapp" disabled/);
assert.match(html, /class="cs-contact-channel-icon"[\s\S]*Contact rapid[\s\S]*Scrie-ne un mesaj/);
assert.equal((html.match(/class="cs-contact-input"/g) || []).length, 2);
assert.match(moduleSource, /channelIcon.innerHTML = icon\(email \? "mail" : "whatsapp"\)/);
assert.doesNotMatch(css, /\.cs-contact-submit:hover\s*\{[^}]*transform:/, "button stays put when validation changes the form height");
assert.match(css, /\[data-channel="whatsapp"\] \.cs-contact-channels::before\s*\{\s*transform: translateX/);
assert.match(moduleSource, /commerceApiRequest\("sendContactMessage", \{ method: "POST", auth: false/);
for (const breakpoint of ["1180px", "900px", "680px", "390px"]) assert.ok(css.includes(breakpoint));
assert.match(css, /\.cs-contact-field input, \.cs-contact-field select \{ height: 44px;/, "mobile inputs keep 44px tap targets");
assert.match(css, /\.cs-contact-submit \{[^}]*min-height: 46px;/);
assert.match(html, /data-direct-phone[\s\S]*data-direct-whatsapp[\s\S]*data-contact-form/, "direct contact is available before the form on mobile");

console.log("cubis-contact: OK · WhatsApp, e-mail, responsive layout");
