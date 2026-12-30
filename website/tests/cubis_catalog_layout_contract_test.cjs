const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const website = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(website, file), 'utf8');
const html = read('magazin.html');
const script = read('cubis-catalog.mjs');
const css = read('cubis-catalog.css');
const storefront = read('cubis-storefront.mjs');
const rules = require('../cubis-filter-rules.mjs');

for (const page of fs.readdirSync(website).filter(name => name.endsWith('.html'))) {
  assert.doesNotMatch(read(page), /data-category-carousel|data-catalog-categories|data-catalog-compatibility|data-compatibility-mobile-toggle|Găsește produsul potrivit/, page);
}
assert.doesNotMatch(script, /data-category-tab|data-catalog-categories|data-catalog-compatibility|data-compatibility-|bindCategoryCarousel|bindCompatibility/);
assert.match(html, /class="cs-catalog-results" aria-labelledby="catalog-results-title">\s*<p class="sr-only" id="catalog-results-title">[^\n]*data-results-range[^\n]*\s*<div class="cs-catalog-toolbar">/, 'the accessible result range stays outside the toolbar');
const toolbar = html.slice(html.indexOf('<div class="cs-catalog-toolbar">'), html.indexOf('<div class="cs-product-grid'));
assert.match(toolbar, /data-active-filters[\s\S]*data-catalog-sort/);
assert.doesNotMatch(toolbar, /data-results-range|data-reset-filters/);
assert.match(html, /cs-filter-panel__head[^\n]*data-reset-filters/);
assert.match(css, /\.cs-filter-panel__head button \{[^}]*min-height: 40px[^}]*font-size: 14px/);
assert.match(css, /\.cs-catalog-toolbar select \{[^}]*height: 40px[^}]*font-size: 14px/);
const mobileCatalog = css.slice(css.indexOf('@media (max-width: 768px)'));
assert.match(mobileCatalog, /\.cs-catalog-toolbar > label,[^{]*\.cs-active-filters:empty\s*\{ display: none;/, 'phones keep active filters and use their dedicated sort control');
assert.match(mobileCatalog, /\.cs-catalog-toolbar \{ display: contents;/, 'the mobile toolbar should not leave a blank card');
assert.match(css, /\.cs-catalog-empty \{[^}]*flex: 1 0 100%;/, 'empty catalog spans the whole product row');
assert.ok(fs.existsSync(path.join(website, 'assets/catalog-empty.svg')));
const emptyState = { products: [{}], categories: new Set(['empty']), brands: new Set(), manufacturers: new Set(), availability: new Set(), selections: new Map(), query: '', min: 0, max: 10, priceCeiling: 10 };
const renderEmpty = vm.runInNewContext(
  script.slice(script.indexOf('function activeFilterCount()'), script.indexOf('function renderChips()'))
    + script.slice(script.indexOf('function emptyCatalog()'), script.indexOf('let lastCategory;')) + '\nemptyCatalog',
  { state: emptyState, icon: () => '', previewUrl: url => url },
);
assert.match(renderEmpty(), /data-reset-filters>Vezi toate produsele/);
emptyState.selections.set('custom-test', new Set(['0']));
assert.match(renderEmpty(), /data-reset-filters>\s*Resetează filtrele/);
emptyState.selections.clear();
emptyState.query = 'x';
assert.match(renderEmpty(), /data-reset-filters>\s*Resetează filtrele/);
emptyState.products = [];
assert.match(renderEmpty(), /href="\/contact"/, 'resetting filters cannot help if the shop itself is empty');

for (const marker of [
  'cubis-catalog.css',
  'cs-catalog-intro',
  '<h1 id="catalog-page-title">Magazin</h1>',
  'cs-mobile-catalog-controls',
  'data-filter-categories',
  'data-filter-brands',
  'data-filter-manufacturers',
  'data-mobile-load-more',
  'data-filter-group-toggle',
  'data-filter-chevron',
  'data-filter-close-icon',
  'cs-filter-panel__mobile-reset',
  'name="price_range_min"',
]) assert.ok(html.includes(marker), `catalog markup is missing ${marker}`);

for (const marker of [
  'quickCategoryRows',
  'categoryProductCount',
  'searchFilterOptions',
  'syncPriceTrack',
  'data-mobile-load-more',
  'data-filter-group-toggle',
  'querySelectorAll("[data-filter-chevron]")',
  'querySelectorAll("[data-reset-filter-icon]")',
  'querySelectorAll("[data-catalog-sort]")',
]) assert.ok(script.includes(marker), `catalog behavior is missing ${marker}`);

assert.match(css, /\.cs-catalog-page \.cs-product-grid--catalog \{[^}]*display:\s*flex[^}]*flex-wrap:\s*wrap/, 'desktop catalog must use a wrapping rail that fills the final row');
assert.match(css, /\.cs-product-grid--catalog \.cs-product-card \{[^}]*flex:\s*1 1 calc\(\(100% - 30px\) \/ 4\)/, 'desktop catalog uses four cards per row');
assert.match(script, /visible\.length % 4/);
assert.match(css, /\.cs-catalog-page \.cs-catalog-hero \{[^}]*linear-gradient\(135deg,\s*#fff,\s*#f1f8ff\)/, 'catalog hero must use the compact light panel');
assert.match(css, /@media \(max-width: 768px\)[\s\S]*\.cs-catalog-page \.cs-catalog-hero__eyebrow,[\s\S]*\.cs-catalog-page \.cs-assistance-card \{ display:\s*none;/, 'mobile catalog header must show only the Magazin title');
assert.match(css, /@media \(max-width: 768px\)[\s\S]*cs-product-grid--catalog \.cs-product-card \{[^}]*flex-basis:\s*calc\(\(100% - 9px\) \/ 2\)/, 'mobile catalog must keep two flexible product columns');
assert.match(css, /cs-catalog-card-enter/, 'catalog cards must animate smoothly into the product grid');
assert.match(css, /@media \(min-width: 769px\) and \(hover: hover\)[\s\S]*\.cs-add-button--media \{[^}]*opacity:\s*0[^}]*translateY\(14px\)[\s\S]*\.cs-product-card:hover \.cs-add-button--media/, 'desktop add-to-cart actions must reveal over the image on card hover');
assert.match(storefront, /addButton\("media"\)[\s\S]*addButton\(catalogCard \? "body" : ""\)/, 'catalog cards must use an overlay desktop action and a separate in-flow mobile action');
assert.match(css, /\.cs-add-button--body \{ display:\s*none;/, 'the in-flow action must not reserve empty space on desktop');
assert.match(css, /@media \(max-width: 768px\)[\s\S]*\.cs-add-button--media \{ display:\s*none; \}[\s\S]*\.cs-add-button--body \{ display:\s*flex; \}/, 'mobile cards must swap to the in-flow touch action');
assert.match(css, /\.cs-product-grid--catalog \.cs-add-button\.is-added \{[^}]*background:\s*linear-gradient\(135deg,\s*#00ad75,\s*#008f60\)/, 'added catalog products must keep a persistent green action');
assert.match(storefront, /label\.textContent = active \? "Adăugat în coș"/, 'added product actions must show an explicit confirmation label');
assert.match(storefront, /const iconName = active \? "check" : "cart"/, 'added product actions must replace the cart with a check icon');
assert.doesNotMatch(storefront, /Fără recenzii/, 'products without reviews must not render an empty-review message');
assert.match(storefront, /class="cs-product-card__image-backdrop"[\s\S]*class="cs-product-card__image"/, 'product cards must pair a frame-filling backdrop with a complete foreground image');
assert.match(css, /cs-product-card__media \{[^}]*height:\s*auto[^}]*aspect-ratio:\s*1 \/ 1[^}]*flex:\s*0 0 auto/, 'product media must follow the square source ratio so the complete image fills its own frame');
assert.match(css, /cs-product-card__image-backdrop \{ display:\s*none;/, 'catalog cards must not show a second cropped copy behind the original image');
assert.match(css, /cs-product-card__image \{[^}]*width:\s*100%[^}]*height:\s*100%[^}]*padding:\s*0[^}]*object-fit:\s*contain[^}]*transform:\s*none/, 'the foreground product image must use the full frame without cropping or inset scaling');
assert.match(css, /cs-product-card__title \{[^}]*font-size:\s*16px/, 'desktop product titles must remain comfortably readable');
assert.match(read('cubis-storefront.css'), /cs-product-card__category \{[^}]*font-size:\s*12\.5px/, 'desktop product categories must remain comfortably readable');
const card = storefront.slice(storefront.indexOf('export function productCard('), storefront.indexOf('function categoryIcon('));
assert.ok(card.indexOf('class="cs-product-card__category"') >= 0 && card.indexOf('class="cs-product-card__category"') < card.indexOf('class="cs-product-card__title"'));
assert.doesNotMatch(card, /cs-product-card__compatibility|product\.brandNames|product\.manufacturerName/);
assert.match(read('cubis-storefront.css'), /\.cs-product-card__title \{[^}]*-webkit-line-clamp:\s*3;[^}]*text-overflow: ellipsis/);
assert.match(card, /class="cs-product-card__title"[^>]+title="\$\{escapeHtml\(product.name\)\}"/);
assert.match(script, /productCard\(product, \{ catalogCard: true \}\)/);
assert.doesNotMatch(card, /cs-product-card__description/);
assert.match(card, /cs-product-card__stock/);
assert.match(storefront, /const discountPercent = Math\.round/, 'sale cards must derive a discount badge when the API only supplies old and current prices');
assert.match(storefront, /is-discounted/, 'sale cards must expose a dedicated visual state');
assert.match(css, /is-discounted \.cs-product-card__price strong \{ color:\s*#ed2949/, 'sale prices must use the prominent red treatment');
assert.match(css, /@media \(max-width: 360px\)[\s\S]*\.cs-catalog-page \.cs-product-grid--catalog \.cs-product-card \{[^}]*flex-basis:\s*calc\(\(100% - 7px\) \/ 2\)/, 'narrow phones must preserve two product columns');
assert.match(css, /\.cs-catalog-page \.cs-mobile-load-more \{(?=[^}]*linear-gradient\(135deg,)(?=[^}]*border-radius:\s*16px)(?=[^}]*box-shadow:)[^}]*\}/, 'mobile load more must use a polished gradient CTA treatment');
assert.ok(html.includes('data-mobile-load-more-icon'), 'mobile load more must use an SVG icon target instead of a text glyph');
assert.match(script, /querySelector\("\[data-mobile-load-more-icon\]"\)\.innerHTML = icon\("chevron"\)/, 'mobile load more must render the shared chevron icon');
assert.match(css, /@media \(max-width: 768px\)[\s\S]*\.cs-catalog-page \.cs-filter-group legend button \{[^}]*min-height:\s*44px/, 'mobile filter groups must expose touch-friendly targets');
assert.match(css, /@media \(max-width: 768px\)[\s\S]*\.cs-catalog-page \.cs-filter-panel \{[^}]*overflow-y:\s*auto[^}]*scrollbar-width:\s*none/, 'mobile filters must scroll without a visible scrollbar');
assert.match(css, /@media \(max-width: 768px\)[\s\S]*\.cs-catalog-page \.cs-filter-panel \{[^}]*right:\s*auto[^}]*left:\s*0[^}]*translate3d\(-105%,\s*0,\s*0\)[^}]*cubic-bezier/, 'the mobile filter drawer must slide smoothly in from the left');
assert.match(css, /\.cs-catalog-page \.cs-filter-panel\.is-open \{[^}]*translate3d\(0,\s*0,\s*0\)/, 'the opened mobile filter drawer must settle fully on screen');
assert.match(css, /\.cs-catalog-page \.cs-filter-panel__mobile-head \{[^}]*position:\s*sticky[^}]*z-index:\s*6[^}]*top:\s*-10px/, 'the mobile filter header must remain fixed above the scrolling filter content');
assert.match(css, /\.cs-catalog-page\.cs-filter-open \{[^}]*overflow:\s*hidden/, 'opening the filter drawer must lock the page behind it');
assert.match(css, /\.cs-catalog-page \.cs-filter-scrim \{[^}]*backdrop-filter:\s*blur\(14px\)/, 'the open mobile filter drawer must visibly blur the page behind it');
assert.ok(html.includes('class="cs-filter-scrim" type="button" data-filter-scrim data-filter-close'), 'the mobile blur backdrop must be addressable and close the drawer when tapped');
assert.match(script, /querySelectorAll\("\[data-filter-close\]"\)\.forEach\(button => button\.addEventListener\("click", close\)\)/, 'every mobile close target, including the backdrop, must dismiss the drawer');
assert.match(script, /document\.body\.append\(scrim, panel\)/, 'the mobile drawer and backdrop must render in the page top layer');
assert.match(script, /window\.clearTimeout\(closeTimer\)/, 'reopening the drawer must cancel a pending backdrop hide');
assert.match(script, /void panel\.offsetWidth;[\s\S]*openFrame = requestAnimationFrame\(\(\) => \{[\s\S]*panel\.classList\.add\("is-open"\)/, 'the mobile drawer must paint its off-screen state before the opening transition starts');
assert.match(css, /cs-filter-option-in/, 'opening a filter group must animate its options');
assert.match(css, /\[data-filter-categories\] label\.is-root/, 'category roots must be visually distinct from subcategories');
assert.match(css, /cs-filter-group\.is-collapsed/, 'filter groups must be collapsible');
assert.match(storefront, /new ResizeObserver\(measureHeader\)\.observe\(header\)/, 'the catalog must respond to late header changes');
assert.match(storefront, /setProperty\("--cs-header-height", Math\.ceil\(header\.getBoundingClientRect\(\)\.height\)/);
assert.match(css, /--cs-filter-top:\s*calc\(var\(--cs-header-height, \d+px\) \+ 14px\)/);
assert.match(css, /@media \(min-width: 769px\)[\s\S]*\.cs-catalog-page \.cs-filter-panel \{[^}]*position:\s*sticky[^}]*top:\s*var\(--cs-filter-top\)[^}]*max-height:\s*calc\(100dvh - var\(--cs-filter-top\) - 14px\)/, 'filters must fit between the actual header and viewport bottom');
assert.doesNotMatch(css, /\.cs-catalog-page \.cs-filter-panel \{[^}]*\btop:\s*[1-9]\d*px/, 'desktop rules must not restore a fixed offset');
assert.equal((html.match(/data-filter-group-toggle aria-expanded="true"/g) || []).length, 3);
assert.equal((html.match(/data-filter-group-toggle aria-expanded="false"/g) || []).length, 1);
assert.match(html, /data-category-filter-search/);
assert.match(html, /data-brand-filter-search/);
assert.match(css, /\.cs-filter-options \{[^}]*overflow-x: hidden;[^}]*overflow-y: auto;/);
assert.doesNotMatch(css, /\.cs-filter-options label:hover \{[^}]*transform:/);
assert.match(html, /role="switch" name="availability" value="in_stock"/);
assert.doesNotMatch(html, /data-price-preset|cs-filter-help|value="out_of_stock"/);
assert.doesNotMatch(html, /cs-filter-group__chevron">[⌃^]/, 'filter expand controls must use SVG icons instead of text glyphs');
assert.match(css, /cs-price-range-wrap/, 'price filter must render the two-handle visual track');
assert.match(css, /\.cs-active-filters button \{[^}]*min-height:\s*44px[^}]*font-size:\s*13px/, 'active filter chips must expose readable touch-friendly targets');
assert.doesNotMatch(script.slice(script.indexOf('function renderChips()'), script.indexOf('function paginationSequence(')), /data-reset-filters/);
assert.match(script, /data-remove-filter="query"[\s\S]*\$\{icon\("close"\)\}/, 'active filters must use SVG close icons instead of text glyphs');

const categories = [
  { id: 'parent', slug: 'parent', parent_id: null },
  { id: 'child', slug: 'child', parent_id: 'parent' },
  { id: 'grandchild', slug: 'grandchild', parent_id: 'child' },
  ...Array.from({ length: 8 }, (_, index) => ({ id: `root-${index}`, parent_id: null })),
];
const categoryState = {
  filters: { categories },
  selections: new Map(),
  products: [
    { category_id: 'parent', categorySlug: 'parent' },
    { category_id: 'parent' },
    { category_id: 'child', categorySlug: 'child' },
    { categorySlug: 'grandchild' },
    { category_id: 'root-0' },
  ],
};
const categoryBehavior = vm.runInNewContext(
  script.slice(script.indexOf('function identity('), script.indexOf('function renderFilterGroups('))
    + script.slice(script.indexOf('function matchesSet('), script.indexOf('function activeFilterCount('))
    + '\n({ quickCategoryRows, categoryProductCount, filteredRows })',
  { state: categoryState, searchScore: () => 1 },
);
assert.equal(categoryBehavior.quickCategoryRows().length, 9, 'all API root categories must be shown without a fixed limit');
assert.equal(categoryBehavior.categoryProductCount(categories[0]), 4, 'parent total must include direct products and all descendants without double-counting ID/slug matches');
assert.equal(categoryBehavior.categoryProductCount(categories[1]), 2, 'subcategory total must include deeper descendants');
assert.equal(categoryBehavior.categoryProductCount(categories[2]), 1, 'slug-only products must count');
assert.equal(categoryBehavior.categoryProductCount(categories[4]), 0, 'empty categories must remain at zero');
categoryState.products.push({category_id:'root-1', category_ids:['root-1','child','grandchild']});
assert.equal(categoryBehavior.categoryProductCount(categories[0]), 5, 'a secondary category counts once even when both descendants match');
assert.equal(categoryBehavior.categoryProductCount(categories[2]), 2);
Object.assign(categoryState, {
  categories:new Set(['parent']), brands:new Set(), manufacturers:new Set(), availability:new Set(),
  products:[{category_ids:['root-1','child'], inStock:true}, {category_id:'parent', inStock:false}, {category_id:'root-1', inStock:true}],
});
assert.equal(categoryBehavior.filteredRows().length,2);
categoryState.availability.add('in_stock');
assert.equal(categoryBehavior.filteredRows().length,1);
categoryState.availability.add('out_of_stock');
assert.equal(categoryBehavior.filteredRows().length,2, 'selecting both stock states must include both');
categoryState.custom = new Map([
  ['custom-type', [{value:'0',matches:new Set([categoryState.products[0]])}, {value:'1',matches:new Set([categoryState.products[1]])}]],
  ['custom-price', [{value:'0',matches:new Set([categoryState.products[1]])}]],
]);
categoryState.selections.set('custom-type', new Set(['0','1']));
assert.equal(categoryBehavior.filteredRows().length, 2, 'options in a filter use OR');
categoryState.selections.set('custom-price', new Set(['0']));
assert.equal(categoryBehavior.filteredRows()[0], categoryState.products[1], 'different filters intersect');
categoryState.selections.get('custom-type').delete('1');
assert.equal(categoryBehavior.filteredRows().length, 0);
assert.match(script, /filterOption\("category", identity\(row\), row\.name, categoryProductCount\(row\)/, 'sidebar counts must use hierarchical totals');
assert.match(script, /grid\.dataset\.visibleCount = String\(Math\.min\(visible\.length, 4\)\)/, 'catalog must expose the visible product count for adaptive sparse-result layouts');
assert.match(css, /data-visible-count="1"[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/, 'a single desktop result must use the available catalog width');
assert.match(css, /data-visible-count="1"[^\n]*\.cs-product-card,[\s\S]*data-visible-count="2"[^\n]*\.cs-product-card \{[^}]*display:\s*grid[^}]*minmax\(220px,\s*34%\)/, 'one or two desktop results must use balanced horizontal cards');
assert.match(script, /class="is-nav is-prev"[\s\S]*icon\("chevron"\)[\s\S]*class="is-nav is-next"/, 'pagination must use shared SVG chevrons for previous and next navigation');
assert.match(css, /\.cs-pagination button \{[^}]*min-width:\s*44px[^}]*height:\s*44px[^}]*border-radius:\s*12px/, 'pagination controls must expose touch-friendly modern targets');
assert.match(css, /\.cs-pagination-row \{[^}]*position:\s*relative[^}]*justify-content:\s*center/, 'desktop page controls must remain visually centered in their bar');
assert.match(css, /\.cs-pagination-row label \{[^}]*position:\s*absolute[^}]*right:\s*12px/, 'the page-size selector must not displace the centered page controls');
assert.match(css, /@media \(max-width: 768px\)[\s\S]*\.cs-mobile-load-more \{[^}]*display:\s*flex[\s\S]*\.cs-pagination-row \{ display:\s*none;/, 'phones must use the large load-more action instead of numeric pagination');
assert.match(css, /\.cs-pagination-row select \{[^}]*width:\s*94px[^}]*padding-right:\s*34px[^}]*font-size:\s*14px/, 'desktop page-size values must remain fully visible beside the native chevron');
assert.match(html, /data-page-size><option value="25">25<\/option><option value="30">30<\/option><option value="35">35<\/option><option value="40">40<\/option><option value="45">45<\/option><option value="50">50<\/option>/, 'desktop page-size choices must start at 25 and advance in steps of five');
assert.match(script, /pageSize:\s*25/, 'the catalog must show 25 products per page by default');
assert.match(script, /state\.pageSize \+ 5/, 'mobile load-more must add five products at a time');
assert.match(script, /grid\.dataset\.lastRowCount = String\(lastRowCount\)/, 'catalog rendering must expose the final-row remainder');
assert.match(script, /slice\(-lastRowCount\)[\s\S]*classList\.add\("is-wide-card"\)/, 'one or two products in the final desktop row must receive the compact horizontal treatment');

const nodes = {};
const node = key => nodes[key] ??= {
  dataset: {}, style: { setProperty() {} }, closest() { return this; }, querySelectorAll: () => [],
  querySelector(selector) {
    if (selector === '[data-filter-group-toggle]') return {setAttribute: (_,value) => this.expanded = value};
    return node(selector);
  },
  insertBefore() {}, classList: { toggle() {} },
};
const scoped = {
  selections: new Map(), filterConfig: rules.defaultFilters(),
  categories: new Set(['parent']), brands: new Set(['b2']), manufacturers: new Set(),
  availability: new Set(), min: 0, max: 100, priceCeiling: 100, page: 1, pageSize: 25,
  filters: {
    categories: categories.map(row => ({ ...row, name: row.id })),
    brands: [{ id: 'b1', name: 'Model A' }, { id: 'b2', name: 'Model B' }],
    manufacturers: [{ id: 'm1', name: 'Maker A' }, { id: 'm2', name: 'Maker B' }],
  },
  products: [
    { categorySlug: 'grandchild', brands: [{ id: 'b1' }], manufacturer_id: 'm1', inStock: true },
    { category_id: 'root-0', brands: [{ id: 'b2' }], manufacturer_id: 'm2' },
  ],
};
const dynamicGroups = new Set();
const panel = node('[data-filter-panel]');
const ordered = new Set();
panel.querySelectorAll = selector => selector === '[data-custom-filter]' ? [...dynamicGroups] :
  [...ordered].filter(group => !group.hidden && group !== node('[name=availability]'));
panel.insertBefore = group => {
  ordered.delete(group);
  ordered.add(group);
  if (group.dataset?.customFilter) dynamicGroups.add(group);
};
const { renderScope, renderCatalog } = vm.runInNewContext(
  script.slice(script.indexOf('function identity('), script.indexOf('initialize();'))
    + '\n({ renderScope: renderFilterGroups, renderCatalog })',
  { ...rules, state: scoped, escapeHtml: String, categoryIcon: row => `<i data-category-icon="${row.id}"></i>`, manufacturerLogo: id => `<i data-manufacturer-logo="${id}"></i>`, normalize: String,
    ...require('../cubis-product-breadcrumbs.mjs'), previewUrl: url => url, commerce: { sync() {} }, productCard: () => '',
    icon: String, document: { getElementById: node, querySelector: node, querySelectorAll: () => [],
      createElement: () => ({...node('mock-group'),dataset:{},remove(){dynamicGroups.delete(this);ordered.delete(this);}}) } },
);
renderCatalog();
assert.match(node('[data-active-filters]').innerHTML, /data-remove-filter="category"/);
assert.doesNotMatch(node('[data-active-filters]').innerHTML, /data-reset-filters/);
assert.equal(node('catalog-page-title').textContent, 'parent');
assert.match(node('.cs-catalog-main .cs-breadcrumb').innerHTML, /category=parent/);
assert.equal(node('[data-category-count]').textContent, '1 produs');
assert.match(node('[data-category-links]').innerHTML, /Toate \(1\).*category=child/);
assert.doesNotMatch(node('[data-category-links]').innerHTML, /category=grandchild|category=root-/);
const top = scoped.filters.categories.find(row => row.id === 'parent');
Object.assign(top, {name:'ACCESORII PC / LAPTOP', description:'Pentru birou', icon_url:'/laptop.svg'});
renderScope();
assert.equal(node('catalog-page-title').innerHTML, 'Accesorii <span>PC / laptop</span>');
assert.equal(node('[data-category-description]').textContent, 'Pentru birou');
assert.match(node('[data-category-symbol]').innerHTML, /data-category-icon="parent"/);
assert.match(node('[data-filter-categories]').innerHTML, /child/);
assert.doesNotMatch(node('[data-filter-categories]').innerHTML, /root-0/);
assert.match(node('[data-filter-brands]').innerHTML, /Model A/);
assert.doesNotMatch(node('[data-filter-brands]').innerHTML, /Model B/);
assert.match(node('[data-filter-manufacturers]').innerHTML, /data-manufacturer-logo="m1"/);
assert.doesNotMatch(node('[data-filter-brands]').innerHTML, /data-manufacturer-logo/);
assert.equal(scoped.brands.size, 0);
// Expanding a single option list must never change product membership or its sibling filters.
for (const key of ['category', 'brand', 'manufacturer']) {
  const row = scoped.filterConfig.global.find(item => item.id === key);
  row.valueScope = 'catalog';
  renderScope();
  const categoriesHtml = node('[data-filter-categories]').innerHTML;
  const brandsHtml = node('[data-filter-brands]').innerHTML;
  const manufacturersHtml = node('[data-filter-manufacturers]').innerHTML;
  assert.equal(categoriesHtml.includes('root-0'), key === 'category');
  assert.equal(brandsHtml.includes('Model B'), key === 'brand');
  assert.equal(manufacturersHtml.includes('Maker B'), key === 'manufacturer');
  assert.equal((categoriesHtml.match(/value="parent"/g) || []).length, 1);
  if (key === 'brand') assert.match(brandsHtml, /value="b2"[^>]* disabled/);
  if (key === 'manufacturer') assert.match(manufacturersHtml, /value="m2"[^>]* disabled/);
  delete row.valueScope;
}
scoped.categories = new Set(['root-0']);
renderScope();
assert.equal(node('catalog-page-title').textContent, 'root-0');
assert.match(node('[data-filter-manufacturers]').innerHTML, /Maker B/);
assert.doesNotMatch(node('[data-filter-manufacturers]').innerHTML, /Maker A/);
scoped.categories.clear();
renderCatalog();
assert.equal(node('catalog-page-title').textContent, 'Magazin');
assert.equal(node('[data-category-links]').innerHTML, '');
assert.equal(node('[data-category-count]').textContent, '2 produse');
assert.equal(node('[data-active-filters]').innerHTML, '');
const pager = node('[data-catalog-pagination]');
assert.equal(pager.innerHTML, '', 'one page needs no arrows or page number');
scoped.pageSize = 1;
renderCatalog();
assert.match(pager.innerHTML, /aria-current="page" aria-label="Pagina 1"/);
assert.match(pager.innerHTML, /is-prev"[^>]*disabled/);
scoped.page = 2;
renderCatalog();
assert.match(pager.innerHTML, /aria-current="page" aria-label="Pagina 2"/);
assert.match(pager.innerHTML, /is-next"[^>]*disabled/);
scoped.availability.add('in_stock');
renderCatalog();
assert.equal(scoped.page, 1);
assert.equal(pager.innerHTML, '', 'filtering back to one page clears navigation');
assert.equal(node('[data-category-count]').textContent, '1 produs');
assert.match(node('[data-active-filters]').innerHTML, /data-remove-filter="availability"/);
scoped.availability.clear();
renderCatalog();
assert.match(pager.innerHTML, /aria-label="Pagina 2"/);
scoped.pageSize = 25;
renderCatalog();
assert.equal(pager.innerHTML, '', 'increasing the page size clears navigation');
assert.equal(node('[data-category-count]').textContent, '2 produse');
assert.equal(node('[data-category-description]').textContent, '');
assert.equal(node('[data-category-symbol]').innerHTML, '');
assert.doesNotMatch(node('.cs-catalog-main .cs-breadcrumb').innerHTML, /category=parent/);

const priceGroup = node('[name=price_min]');
const stockGroup = node('[name=availability]');
scoped.filterConfig.global.find(row => row.id === 'price').visibility = {
  shop:false, categories:false, rules:[{id:'parent',scope:'tree',show:true}, {id:'child',scope:'page',show:false}],
};
scoped.filterConfig.global.find(row => row.id === 'availability').visibility = {
  shop:true, categories:true, rules:[], criteria:{minimum:2,mode:'all',conditions:[]},
};
for (const [page,price,availability] of [
  ['',false,true], ['parent',true,false], ['child',false,false],
  ['grandchild',true,false], ['root-0',false,false], ['',false,true],
]) {
  scoped.categories = new Set(page ? [page] : []);
  renderScope();
  assert.equal(!priceGroup.hidden,price,'price visibility on ' + (page || 'shop'));
  assert.equal(!stockGroup.hidden,availability,'product threshold on ' + (page || 'shop'));
}

// A CRM save can change both a generated filter's position and the order of its options.
scoped.products[0].specifications = [{label:'Material',value:'Plastic'}];
scoped.products[1].specifications = [{label:'Material',value:'Silicon'}];
scoped.filterConfig.global.push({id:'custom-all',label:'Automate',enabled:true,allAttributes:true});
renderScope();
const materialId = () => [...dynamicGroups].find(group => group.innerHTML.includes('Material')).dataset.customFilter;
const initialId = materialId();
scoped.selections.get(initialId).add('1');
scoped.products[0].specifications.push({label:'Culoare',value:'Roșu'}, {label:'Material',value:'Aluminiu'});
renderScope(true);
assert.notEqual(initialId,materialId());
assert.deepEqual([...scoped.selections.get(materialId())],['2'],'Silicon is still selected after the options moved');
assert.equal(scoped.selections.get(initialId).size,0,'no choice leaks to the new color filter');
scoped.filterConfig.global.at(-1).enabled = false;
renderScope(true);
assert.equal(scoped.selections.size,0,'a hidden custom filter cannot keep filtering the grid');
assert.equal(dynamicGroups.size,0);

// CRM order is applied after excluding unavailable options and expanding specifications.
const standard = rules.defaultFilters().global;
const get = id => standard.find(row => row.id === id);
const material = {id:'custom-material',label:'Material',enabled:true,attribute:'Material'};
const empty = {...material,id:'custom-absent',attribute:'Absent'};
scoped.filterConfig.global = [get('availability'), empty, material, get('manufacturer'), get('category'), get('brand'), get('price')];
renderScope();
assert.equal([...dynamicGroups][0].expanded,'true');
assert.equal(node('[data-filter-manufacturers]').expanded,'true');
assert.equal(node('[data-filter-categories]').expanded,'false');
assert.equal(node('[data-filter-brands]').expanded,'false');
assert.equal(priceGroup.expanded,'true');
scoped.filterConfig.global = [get('category'),get('brand'),material,get('manufacturer'),get('price'),get('availability')];
renderScope(true);
assert.equal(node('[data-filter-categories]').expanded,'true');
assert.equal(node('[data-filter-brands]').expanded,'true');
assert.equal([...dynamicGroups][0].expanded,'false');
assert.equal(node('[data-filter-manufacturers]').expanded,'false');
assert.equal(priceGroup.expanded,'true');

console.log('cubis-catalog: OK · responsive layout, compact results and hierarchical filters');
