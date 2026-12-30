const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const website = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(website, "cos.html"), "utf8");
const css = fs.readFileSync(path.join(website, "cubis-cart.css"), "utf8");
const script = fs.readFileSync(path.join(website, "cubis-cart.mjs"), "utf8");
const core = fs.readFileSync(path.join(website, "cubis-storefront.mjs"), "utf8");
const mini = fs.readFileSync(path.join(website, "cubis-mini-cart.mjs"), "utf8");

for (const marker of [
  "data-site-header", "data-site-footer", "data-cart-content", "data-cart-items",
  "data-cart-empty", "data-cart-subtotal", "data-cart-total", "data-cart-checkout",
]) assert.ok(html.includes(marker), `cart page is missing ${marker}`);

assert.match(script, /commerce\.cart\(\)/, "cart page must read the shared cart store");
assert.match(script, /commerce\.changeQuantity/, "cart quantities must be editable");
assert.match(script, /commerce\.remove/, "cart products must be removable");
assert.match(core, /commerce\.registerProducts\(products\)/, "catalog must register current API products");
assert.match(script, /data\.catalog\(\)/, "cart must resolve products from the current catalog");
assert.match(core, /normalizedProduct\.apiId/, "saved carts using historical API ids must still resolve current products");
assert.match(core, /oldSubtotal - subtotal/, "cart must calculate promotional savings");
assert.doesNotMatch(script, /product\.(short_description|categoryName)/, "cart titles should not repeat descriptions or categories");
assert.match(script, /SKU: \$\{escapeHtml\(product\.sku\)\}/);
assert.match(script, /cs-cart-item__meta[\s\S]*?cs-cart-item__sku[\s\S]*?cs-cart-item__stock/);
assert.doesNotMatch(css, /\.cs-cart-item__stock \{[^}]*position: absolute/);
assert.match(html, /id="cart-coupon"[\s\S]*?data-coupon-apply[\s\S]*?data-cart-discount-row/);
assert.match(script, /quote: checkoutApi\.promotionQuote/);
assert.doesNotMatch(html, /Se calculează la checkout/);
assert.match(html, /data-cart-delivery/);
assert.match(core, /shippingAmount\(methods\[0\], subtotal\)/);
assert.match(script, /commerce\.cartSummary\(state\.config\)/);
assert.match(mini, /commerce\.cartSummary\(config\)/);
assert.doesNotMatch(html + script + mini, /Total estimat|Livrare estimată|Se calculează la checkout/i);
assert.match(html, /data-cart-total-label>Total<\/span>/);
assert.match(html, /data-cart-subtotal[\s\S]*data-cart-progress[\s\S]*data-cart-delivery-row[\s\S]*data-cart-total-label/);
assert.match(script, /renderShippingProgress\(elements.progress, summary\)/);
assert.match(mini, /renderShippingProgress\(shipping, summary\)/);
assert.doesNotMatch(css, /\.cs-cart-main\s*\{[^}]*(?:radial|linear)-gradient/);
assert.match(script, /card_enabled.*cash_on_delivery_enabled/);
assert.doesNotMatch(script, /createPublicOrder|cancel|invoice|anaf|spv/i, "cart layout must not create or mutate orders");
assert.match(css, /\.cs-cart-layout \{[^}]*grid-template-columns: minmax\(0, 1fr\) minmax\(330px, 390px\)/, "desktop cart must separate products and summary");
assert.match(css, /@media \(max-width: 900px\)[\s\S]*\.cs-cart-layout \{ grid-template-columns: 1fr;/, "mobile and tablet cart must stack sections");
assert.match(css, /@media \(max-width: 650px\)[\s\S]*\.cs-cart-item \{[^}]*grid-template-columns: 112px minmax\(0, 1fr\) 38px;/, "mobile cart items must use compact touch-friendly rows");
assert.match(css, /\.cs-cart-checkout \{[^}]*min-height: 62px/, "checkout CTA must be touch friendly");
assert.match(css, /@media \(max-width: 650px\)[\s\S]*\.cs-cart-hero__visual \{ display: none;/, "the decorative count must not cover the cart title on phones");

console.log("cubis-cart: OK · shared cart state, responsive layout, quantities, removal and totals");
