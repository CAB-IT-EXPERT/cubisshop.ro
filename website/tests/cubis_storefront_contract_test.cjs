const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const website = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(website, file), 'utf8');
const pages = {
  'index.html': ['data-home-featured', 'data-home-benefits', 'cubis-home.mjs'],
  'magazin.html': ['data-catalog-grid', 'data-filter-panel', 'cubis-catalog.mjs'],
  'produs.html': ['data-product-detail', 'data-product-tabs', 'cubis-product.mjs'],
  'contact.html': ['data-contact-form', 'data-direct-phone', 'data-direct-whatsapp', 'contact@cubisshop.ro', 'cubis-contact.mjs'],
  'cos.html': ['data-cart-items', 'data-cart-subtotal', 'cubis-cart.mjs'],
  'login.html': ['data-auth-form', 'data-auth-mode="login"', 'data-google-auth', 'cubis-auth.mjs'],
  'cont-nou.html': ['data-auth-form', 'data-auth-mode="register"', 'account_consent', 'cubis-auth.mjs'],
  'cont.html': ['data-account-app', 'data-account-profile-form', 'data-account-orders', 'cubis-account.mjs'],
};

for (const [file, markers] of Object.entries(pages)) {
  const html = read(file);
  assert.match(html, /Cubis Shop/i, `${file} must expose Cubis Shop identity`);
  assert.doesNotMatch(html, /G-Trots|GTrots|g-trots|assets\/logo\.png|theme\.js|theme\.css/i, `${file} leaked the legacy public identity or theme`);
  assert.match(html, /cubis-storefront\.css/, `${file} must use the shared design system`);
  for (const marker of markers) assert.ok(html.includes(marker), `${file} is missing ${marker}`);
}

const core = read('cubis-storefront.mjs');
const headerSource = core.slice(core.indexOf('function shellHeader'), core.indexOf('function shellFooter'));
const home = read('index.html');
const homeModule = read('cubis-home.mjs');
const catalogModule = read('cubis-catalog.mjs');
const commerceApi = read('cubis-commerce-api.mjs');
// The full logo must never displace a usable icon and wordmark until it loads.
const branding = read('cubis-branding.mjs');
const brandState = { logo: null };
let brandImage;
const brandLink = {
  querySelector() { return brandImage; },
  prepend(img) { brandImage = img; },
};
const updateBrandLink = vm.runInNewContext(
  branding.slice(branding.indexOf('function updateBrandLink('), branding.indexOf('export function applyBranding(')) + '\nupdateBrandLink',
  { current: brandState, Image: class {
    constructor() {
      this.naturalWidth = 301;
      this.naturalHeight = 62;
      this.classList = { toggle: (name, value) => { this.wide = name === 'is-wide' && value; } };
    }
    remove() { if (brandImage === this) brandImage = undefined; }
  } },
);
updateBrandLink(brandLink);
assert.equal(brandImage, undefined);
brandState.logo = '/first.png';
updateBrandLink(brandLink);
const firstLogo = brandImage;
assert.equal(firstLogo.hidden, true);
firstLogo.onload();
updateBrandLink(brandLink);
assert.equal(brandImage, firstLogo);
assert.equal(brandImage.hidden, false);
assert.equal(brandImage.wide, true);
brandState.logo = '/second.png';
updateBrandLink(brandLink);
assert.equal(brandImage.src, brandState.logo);
brandImage.onerror();
assert.equal(brandImage, undefined);
updateBrandLink(brandLink);
brandImage.onload();
brandState.logo = null;
updateBrandLink(brandLink);
assert.equal(brandImage, undefined);

for (const action of ['publicCatalogFilters', 'publicProductsPage', 'publicProduct', 'publicShopConfig']) {
  assert.ok(core.includes(action) || commerceApi.includes(action), `storefront core is missing live API action ${action}`);
}
assert.match(commerceApi, /API_URL = "\/shop-api\/api-v2\.php"/, 'storefront must use the same-origin API contract');
assert.match(commerceApi, /migrateHistoricalStorage/, 'existing browser commerce data must have an explicit migration path');
assert.match(core, /cubis-commerce-api\.mjs/, 'storefront must consume the preserved Cubis commerce client');
assert.doesNotMatch(core, /cs-topbar/, 'the shared header must not render the removed benefits bar');
assert.doesNotMatch(core, /Datele juridice vor fi afișate după configurarea publică a magazinului/, 'the shared footer must not expose placeholder legal copy');
assert.match(core, /cs-all-categories/, 'the desktop header must expose the all-categories entry');
assert.doesNotMatch(headerSource, /filter\(category => !category\.parent_id\)\.slice\(0, 6\)/, 'the desktop header must not truncate primary categories');
assert.match(core, /function categoryTree/, 'the shared header must build the API category hierarchy');
assert.match(core, /desktopCategoryBranch/, 'the desktop header must render cascading category panels');
assert.match(core, /data-mobile-category-toggle/, 'the mobile menu must expose nested category controls');
assert.doesNotMatch(headerSource, /categoryIconName/, 'category navigation must not render decorative category icons');
assert.match(core, /registration\.unregister\(\)/, 'legacy service worker registrations must be removed');
assert.match(core, /\^g-trots-\/i/, 'legacy browser caches must be removed');
assert.doesNotMatch(home, /cs-hero__catalog-link|cs-hero__note/, 'the homepage hero must only link through its visible products button');
assert.doesNotMatch(homeModule, /cs-hero__catalog-link|cs-hero__note/, 'runtime hero rendering must not restore removed overlays');
assert.match(catalogModule, /expandedCategorySelection/, 'catalog filtering must include descendants of a selected parent category');
assert.match(catalogModule, /const targets = \{ category: state\.categories/, 'category URL state must map to the real categories set');

const product = read('cubis-product.mjs');
assert.ok(product.includes('publicProductReviews'), 'product page must read public reviews');
assert.ok(product.includes('safeRichText'), 'product description must be sanitized');
const productQuestionsMarkup = vm.runInNewContext(product.slice(product.indexOf('function productQuestionsMarkup('), product.indexOf('function descriptionMarkup(')) + '\nproductQuestionsMarkup', {
  icon: () => '',
  escapeHtml: text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;'),
});
assert.equal(productQuestionsMarkup({}), '');
assert.equal(productQuestionsMarkup({ questions: [null, {}, { question: '   ', answer: 'Da' }, { question: 'Ce?', answer: 4 }] }), '');
const questionsHtml = productQuestionsMarkup({ questions: [
  { question: 'Se potrivește?', answer: 'Da, <text> & detalii' },
  { question: 'Lipsă răspuns' },
  { question: 'Ce include?', answer: 'Două bucăți' },
] });
assert.equal((questionsHtml.match(/<details/g) || []).length, 2);
assert.equal((questionsHtml.match(/<details open>/g) || []).length, 1);
assert.ok(questionsHtml.includes('Da, &lt;text> &amp; detalii'));
assert.ok(!questionsHtml.includes('Lipsă răspuns') && questionsHtml.indexOf('Se potrivește?') < questionsHtml.indexOf('Ce include?'));
const descriptionMarkup = vm.runInNewContext(product.slice(product.indexOf('function descriptionMarkup('), product.indexOf('async function renderPanels(')) + '\ndescriptionMarkup', {
  safeRichText: html => html,
  escapeHtml: text => text.replaceAll('&', '&amp;'),
});
for (const description_title of [null, '', '  ', 'Descriere produs', ' DESCRIERE PRODUS ']) {
  assert.equal(descriptionMarkup({ description_title, description_html: '<p>Detalii</p>' }), '<div class="cs-rich-text"><p>Detalii</p></div>');
}
assert.equal(descriptionMarkup({ description_title: 'Foto & video', short_description: 'Accesorii' }),
  '<div class="cs-rich-text"><h2>Foto &amp; video</h2><p>Accesorii</p></div>');
const richText = product.slice(product.indexOf('function safeRichText'), product.indexOf('function stars'));
assert.match(richText, /"FIGURE"/, 'keep the width of images added in the product editor');
assert.match(richText, /"IMG"/, 'photos in the long description must survive sanitization');
assert.match(richText, /node\.removeAttribute\(attribute\.name\)/, 'strip attributes before restoring approved image properties');
assert.match(richText, /url\.protocol === "https:"/, 'only load secure photos or images on the local server');
assert.ok(read('produs.html').includes('data-sticky-purchase'), 'keep the purchase controls available below the summary');
// Previously generated product URLs use the old template until the item is edited.
const bars = [];
const stylesheet = {};
let removedDelivery = false;
const purchaseBar = vm.runInNewContext(product.slice(product.indexOf('function purchaseBar('), product.indexOf('function bindPurchase(')) + '\npurchaseBar', {
  document: {
    querySelector(selector) {
      if (selector === '[data-sticky-purchase]') return bars[0];
      if (selector === '[data-delivery-card]') return { remove() { removedDelivery = true; } };
      if (selector.startsWith('link[')) return stylesheet;
    },
    createElement(tag) { return { tag, setAttribute(key, value) { this[key] = value; } }; },
    body: { append(bar) { bars.push(bar); } },
  },
});
const legacyBar = purchaseBar();
assert.equal(legacyBar.tag, 'aside');
assert.equal(legacyBar.hidden, true);
assert.equal(legacyBar['data-sticky-purchase'], '');
assert.equal(legacyBar.className, 'cs-sticky-purchase');
assert.equal(removedDelivery, true);
assert.ok(read('produs.html').includes(stylesheet.href));
assert.equal(purchaseBar(), legacyBar);
assert.equal(bars.length, 1);
const relatedProducts = vm.runInNewContext(product.slice(product.indexOf('function relatedProducts('), product.indexOf('async function renderRelated(')) + '\nrelatedProducts');
const current = { id: 'case', category_id: 7, categorySlug: 'insta360-x5' };
const same = { id: 'battery', category_id: '7' };
const other = { id: 'cable', category_id: 8, categorySlug: current.categorySlug };
const bySlug = { id: 'mount', categorySlug: current.categorySlug };
assert.deepEqual(relatedProducts(current, [current, same, other, bySlug]), [same, bySlug]);
assert.deepEqual(relatedProducts(current, [current, other]), [], 'do not fill empty spots with unrelated items');
assert.deepEqual(relatedProducts({ id: 'a' }, [{ id: 'b' }]), [], 'uncategorized products cannot be matched');
assert.doesNotMatch(product, /Produs fără recenzii/, 'products without reviews must not render a negative review label');
assert.match(product, /rating\.hidden = !hasReviews/, 'the summary rating row must disappear when there are no reviews');
assert.match(product, /main\.animate/, 'product image changes must use a visible transition');
assert.doesNotMatch(product, /Prețul, stocul și atributele afișate sunt încărcate direct din API-ul magazinului/, 'technical API copy must stay out of the customer-facing product description');
assert.match(product, /function bindRelatedCarousel/, 'related products must use an interactive carousel');
assert.match(product, /schedule\(1000\)/, 'related products must start automatic scrolling');
// Stopping an in-flight Web Animation is local to the gallery.
const commerceSource = product.replace(/\bgalleryAnimation\??\.cancel\(\)/g, '');
assert.doesNotMatch(commerceSource, /createPublicReview|createPublicOrder|cancel/i, 'Phase C preview must not issue commerce or fiscal mutations');

const css = read('cubis-storefront.css');
for (const width of ['1280px', '900px', '768px', '520px']) assert.ok(css.includes(width), `responsive CSS is missing ${width}`);
assert.match(css, /cs-category-flyout/, 'responsive CSS must style cascading category panels');
assert.match(css, /\.cs-product-thumbs button[\s\S]*?overflow: hidden/, 'product thumbnails must clip images inside their frame');
assert.match(css, /\.cs-product-tabs::-webkit-scrollbar[\s\S]*?display: none/, 'the touch-scrollable product tabs must hide their visual scrollbar');
assert.match(css, /\.cs-product-card__image-backdrop \{ display: none; \}/, 'product cards must not stack the decorative backdrop as a second product image');
assert.match(home, /class="cs-container cs-hero"/, 'the hero must share the categories container');
assert.match(home, /class="cs-container cs-departments"/);
const mobileHero = read('cubis-hero.css').split('@media(max-width:768px)')[1];
assert.match(mobileHero, /:is\(\.cs-hero:not\(\.has-carousel\),\.cs-slide--original\) \.cs-hero__actions\s*\{\s*display:grid;\s*grid-template-columns:minmax\(0,1fr\)/, 'actions above the mobile image must stack for single banners and carousels');
assert.match(css, /\.cs-header,\s*\.cs-page > main\s*\{[^}]*width: var\(--cs-page-width\)/, 'desktop sections must share the same width');
for (const page of [home, read('produs.html')]) {
  assert.match(page, /<\/main>[\s\S]*<section class="cs-newsletter"[\s\S]*data-site-footer/, 'newsletter and footer must sit outside the desktop frame');
}
assert.doesNotMatch(css, /(?:^|\s)body\s*\{[^}]*\s(?:max-)?width:\s*\d+(?:%|px)/, 'the shipping bar must span even ultra-wide screens');
assert.doesNotMatch(read('cubis-catalog.css'), /\.cs-catalog-main > \.cs-container\s*\{[^}]*\bwidth:/, 'the catalog must not override the shared page width');
for (const asset of ['cubis-home-hero-background.png', 'cubis-home-hero-desktop.png', 'cubis-home-hero-mobile.png']) {
  assert.ok(fs.existsSync(path.join(website, 'assets', asset)), `homepage hero asset is missing: ${asset}`);
}

console.log('cubis-storefront: OK · live API, light identity, safe product content, responsive contracts');
