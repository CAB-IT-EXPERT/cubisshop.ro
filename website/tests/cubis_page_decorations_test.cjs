const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// Keep the shipping announcement and functional icons while removing the clipped rings.
const bar = read('cubis-free-shipping.css');
assert.doesNotMatch(bar, /cs-free-shipping-orbit|\.cs-free-shipping-bar::after/);
assert.match(bar, /\.cs-free-shipping-bar__track > span\s*\{[^}]*animation: cs-free-shipping-wrap-a/);
assert.match(bar, /@media \(prefers-reduced-motion: reduce\)/);
const home = read('cubis-storefront.css');
assert.match(home, /\.cs-collection-heading__eyebrow::before\s*\{[^}]*border-radius: 50%/);
assert.doesNotMatch(home, /\.cs-departments__grid a div::before|\.cs-trust-grid article::before|\.cs-promo-grid > a::after|\.cs-newsletter-success-modal__panel::before/);
assert.doesNotMatch(read('resetare-parola.html'), /cs-auth-story__orb/);
assert.doesNotMatch(read('solicita-retur.html'), /cs-return-hero__orbit/);
for (const section of ['account','auth','checkout','contact','legal','order-banner','order-tracking','return']) {
  const css = read('cubis-' + section + '.css');
  assert.doesNotMatch(css, /\.cs-(?:account-hero|auth-story|checkout-success|contact-direct|legal-main|order-banner|payment-result|return-hero|track-overview)::(?:before|after)\s*\{[^}]*border-radius:\s*50%/, section);
}
