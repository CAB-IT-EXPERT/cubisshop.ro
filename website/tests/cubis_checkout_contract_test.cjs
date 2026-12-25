const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const checkout = read("checkout.html");
const script = read("cubis-checkout.mjs");
const payment = read("cubis-payment-result.mjs");
const styles = read("cubis-checkout.css");
const stripe = fs.readFileSync(path.resolve(root, "..", "shop-api", "stripe.php"), "utf8");
const api = fs.readFileSync(path.resolve(root, "..", "shop-api", "api.php"), "utf8");

assert.match(checkout, /data-checkout-form/);
assert.match(script, /<small class="cs-checkout-variant">\$\{escapeHtml\(product\.variantLabel\)\}/, "the option must remain readable outside the clamped product title");
assert.match(checkout, /name="customer_type"/);
assert.match(checkout, /data-shipping-methods/);
assert.equal((checkout.match(/data-checkout-progress/g) || []).length, 2);
assert.match(checkout, /data-shipping-methods[^>]*><\/div>\s*<div[^>]*data-checkout-progress[^>]*hidden/);
assert.match(checkout, /data-checkout-subtotal[\s\S]*?data-checkout-progress[\s\S]*?data-checkout-shipping/);
assert.match(script, /delivery > 0 && state\.rows\.every/, "Only show the two meters when shipping costs money");
assert.match(script, /method\.icon_url && safeUrl\(method\.icon_url\)/);
assert.match(script, /const symbol = url \? [^\n]* : icon\("truck"\)/, "Existing methods keep the standard truck");
assert.match(script, /shippingMethods\.addEventListener\("error"[\s\S]*?icon\("truck"\)/, "Broken carrier artwork falls back to the standard truck");
assert.match(checkout, /data-payment-methods/);
assert.match(checkout, /name="accept_terms"/);
assert.doesNotMatch(checkout, /name="confirm_order"/);
assert.match(checkout, /name="accept_terms" required/);
assert.match(checkout, /name="newsletter_opt_in">/);
assert.equal((checkout.match(/type="submit" data-checkout-submit/g) || []).length, 2);
assert.match(checkout, /cs-checkout-bottom[\s\S]*?data-bottom-total[\s\S]*?data-checkout-submit[\s\S]*?<\/form>/);
assert.match(script, /state\.submitting \|\|/, "both buttons share one in-flight submission guard");
assert.match(script, /elements\.bottomTotal\.textContent = elements\.total\.textContent/);
assert.match(styles, /\.cs-checkout-bottom \{ display: none;[\s\S]*@media \(max-width: 900px\)[\s\S]*\.cs-checkout-bottom \{\s+display: grid/);
assert.match(checkout, /data-checkout-summary-title|checkout-summary-title/);
assert.doesNotMatch(checkout, /G-Trots|GTrots|g-trots/i);
assert.doesNotMatch(checkout, /cs-checkout-submit-note|Comanda este verificată din nou pe server/);
assert.doesNotMatch(styles, /\.cs-checkout-page::before\s*\{/, "the decorative gradient must not limit the Mega Menu backdrop");
assert.match(styles, /:has\(\.cs-category-flyout:not\(\[hidden\]\)\)::before\s*\{[^}]*backdrop-filter:\s*blur\(/);
const shared = read("cubis-order-banner.css");
for (const page of [checkout, read("cos.html")]) {
  assert.match(page, /cs-order-assurances/);
  assert.match(page, /cubis-order-banner\.css/);
}
for (const [css, selector, min] of [
  [styles, ".cs-checkout-product__copy strong", 15],
  [styles, ".cs-checkout-totals > div", 15],
  [styles, ".cs-checkout-consents em", 14],
  [shared, ".cs-order-assurances strong", 15],
  [shared, ".cs-order-assurances small", 14],
  [read("cubis-cart.css"), ".cs-cart-item__sku", 13],
]) {
  const rules = css.split(selector + " {").slice(1).map(s => s.split("}")[0]);
  const sizes = rules.map(rule => rule.match(/font-size:\s*([\d.]+)px/)?.[1]).filter(Boolean);
  assert.ok(sizes.length && sizes.every(size => Number(size) >= min), selector + " must remain readable");
}

assert.match(script, /checkoutApi\.products/);
assert.match(script, /checkoutApi\.promotionQuote/);
assert.match(script, /checkoutApi\.createOrder/);
assert.match(script, /name="shipping_method_id"/);
assert.match(script, /name="payment_method"/);
assert.match(script, /return_base_url:\s*location\.origin/);
assert.match(script, /stripe_checkout_url/);
assert.match(script, /commerce\.clearCart\(\)/);
assert.match(script, /new URL\("\/plata-finalizata"/);
assert.match(script, /"cash_on_delivery"/);
assert.match(script, /"status", "cod"/);

assert.match(stripe, /\/plata-finalizata\?session_id=\{CHECKOUT_SESSION_ID\}/);
assert.match(stripe, /\/plata-esuata\?comanda=/);
assert.match(api, /stripeDiscardUnpaidCheckout\(\$db, \(string\)\$order\['id'\], 'Sesiunea Stripe nu a putut fi creata\.'/);
assert.match(payment, /checkoutApi\.stripeStatus/);
assert.match(payment, /\(\?:test\|live\)/, "pagina de confirmare trebuie să accepte identificatori Stripe TEST și LIVE înaintea validării server-side");
assert.match(payment, /checkoutApi\.cancelStripe/);
assert.match(payment, /commerce\.clearCart\(\)/);
assert.match(payment, /Comanda ta a fost înregistrată!/);
assert.match(payment, /Așteptăm confirmarea plății/);
assert.match(payment, /Plata a fost anulată/);
assert.match(payment, /Plata nu a putut fi finalizată/);
assert.match(payment, /Urmărește comanda/);
assert.match(payment, /stored\.tracking_token/);
assert.match(payment, /order\.trackingUrl/);
assert.match(payment, /\/urmarire-comanda\?token=/);
assert.match(stripe, /'trackingUrl'/);
assert.match(stripe, /\/urmarire-comanda\?token=/);
assert.equal(fs.existsSync(path.join(root, "comanda-plasata.html")), false);

for (const page of ["plata-finalizata.html", "plata-esuata.html"]) {
  const source = read(page);
  assert.match(source, /data-payment-result=/);
  assert.match(source, /cubis-payment-result\.mjs/);
  assert.doesNotMatch(source, /G-Trots|GTrots|g-trots/i);
}

console.log("Cubis checkout + Stripe return contract OK");
