const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const core = fs.readFileSync(path.join(__dirname, '../cubis-storefront.mjs'), 'utf8').replace(/\r\n/g, '\n');
const css = fs.readFileSync(path.join(__dirname, '../cubis-storefront.css'), 'utf8');
assert.match(css, /\.cs-mobile-drawer aside \{[^}]*display: flex;[^}]*overflow: hidden;/, 'the fixed panel must never scroll content behind its header');
assert.match(css, /\.cs-mobile-drawer__scroll \{[^}]*overflow-y: auto;[^}]*scrollbar-width: none;/, 'only the inner drawer body may scroll');
assert.match(css, /\.cs-mobile-drawer \{[^}]*z-index:\s*1000[^}]*height:\s*100dvh[^}]*overflow:\s*hidden/, 'mobile drawer must cover the full viewport above the sticky shell');
assert.match(css, /\.cs-mobile-drawer aside \{[^}]*inset:\s*0 auto 0 0[^}]*height:\s*100dvh[^}]*border-radius:\s*0 24px 24px 0/, 'mobile menu panel must start at the first pixel without exposing page content above it');
assert.match(css, /\.cs-mobile-drawer__scroll::-webkit-scrollbar \{ display: none;/);
assert.match(css, /\.cs-mobile-drawer__head \{ position: relative;[^}]*flex: 0 0 auto;/);
const context = vm.createContext({
  escapeHtml: value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])),
  safeUrl: value => /^https?:\/\//.test(value) ? value : '',
  previewUrl: value => value,
  icon: name => `<svg data-icon="${name}"></svg>`,
  readJson: () => null, STORAGE: { customerProfile: 'customer' },
  PREVIEW_DEMO: false,
});
vm.runInContext(core.slice(core.indexOf('function categoryIdentity'), core.indexOf('function shellFooter')), context);
{
  const image = {};
  const card = { dataset: {productPhoto:'https://example.test/alternative.jpg'}, querySelector:()=>image, contains:()=>true };
  const category = { id:'test', thumbnail_url:'https://example.test/thumb.png', icon_url:'https://example.test/star.svg',
    menu_image_url:'https://example.test/menu.jpg', home_image_source:'thumbnail' };
  context.renderCategoryCard(card, category);
  assert.match(card.innerHTML, /thumb\.png/);
  assert.doesNotMatch(card.innerHTML, /star\.svg|menu\.jpg/);
  image.onerror();
  assert.match(card.innerHTML, /star\.svg/);
  image.onerror();
  assert.match(card.innerHTML, /alternative\.jpg/);
  image.onerror();
  assert.match(card.innerHTML, /data-icon="grid"/);
  context.renderCategoryCard(card, {...category, home_image_source:'icon'});
  assert.match(card.innerHTML, /star\.svg/);
  assert.doesNotMatch(card.innerHTML, /thumb\.png/);
  image.onerror();
  assert.match(card.innerHTML, /thumb\.png/);
  context.renderCategoryCard(card, {...category, thumbnail_url:null});
  assert.match(card.innerHTML, /star\.svg/);
  context.renderCategoryCard(card, {...category, home_image_source:'icon', icon_url:'javascript:x'});
  assert.match(card.innerHTML, /thumb\.png/);
}
context.filters = { categories: [
  { id: 'auto', slug: 'trotinete-electrice', name: 'Auto și mobilitate', thumbnail_url: null },
  { id: 'accessories & more', slug: 'baterii-si-incarcatoare', parent_id: 'auto', name: 'Accesorii auto', thumbnail_url: 'https://example.test/category.png' },
  { id: 'third', parent_id: 'accessories & more', name: 'A treia <categorie>', thumbnail_url: null },
  { id: 'unsafe', name: 'Invalid image', thumbnail_url: 'javascript:alert(1)' },
] };
const header = vm.runInContext('shellHeader("", filters, {})', context);
const mobileMarkup = header.slice(header.indexOf('<div class="cs-mobile-drawer"'));
assert.equal(mobileMarkup.match(/href="\/#newsletter-title"/g)?.length, 1, 'a single offer link opens the newsletter');
assert.match(mobileMarkup, /class="cs-mobile-drawer__newsletter"[\s\S]*?<span>Oferte și noutăți<\/span>/);
const checkoutHeader = vm.runInContext('shellHeader("cart", filters, {}, [], true)', context);
assert.doesNotMatch(checkoutHeader, /class="cs-category-bar"|id="cs-mega-menu"/);
assert.match(checkoutHeader, /data-global-search/);
assert.match(checkoutHeader, /data-mobile-menu-open/);
assert.match(mobileMarkup, /data-menu-source="thumbnail"[^>]*><img [^>]+category\.png/, 'mobile uses the same thumbnail as the Mega Menu');
assert.doesNotMatch(mobileMarkup, /cs-mobile-category-icon|data-icon="car"|data-icon="home"|data-icon="run"|javascript:/);
assert.match(mobileMarkup, /category=accessories%20%26%20more/);
assert.doesNotMatch(header, /#catalog/, 'navigation keeps the catalog banner visible on desktop and mobile');
assert.match(mobileMarkup, /A treia &lt;categorie&gt;/);
assert.match(mobileMarkup, /aria-controls="cs-mobile-category-1-accessories%20%26%20more"/);
assert.match(mobileMarkup, /id="cs-mobile-category-1-accessories%20%26%20more" hidden/);
assert.match(mobileMarkup, /role="dialog" aria-modal="true"/);
assert.match(mobileMarkup, /class="cs-mobile-drawer__scroll" data-mobile-menu-scroll/, 'scrollable content must be isolated below the fixed drawer header');
for (const route of ['/login', '/favorite', '/cos', '/despre-noi', '/urmarire-comanda', '/contact', '/#newsletter-title']) {
  assert.ok(mobileMarkup.includes(`href="${route}"`), `mobile menu preserves ${route}`);
}
const support = mobileMarkup.split('class="cs-mobile-drawer__support"')[1];
assert.deepEqual([...support.matchAll(/href="([^"]+)"/g)].map(m => m[1]).slice(0, 4),
  ['/despre-noi', '/urmarire-comanda', '/contact', '/#newsletter-title'], 'the newsletter link follows Contact in the mobile menu');
const accountNav = vm.runInContext('shellHeader("favorites", filters, {})', context).split('class="cs-account-nav"')[1].split('</nav>')[0];
assert.match(accountNav, /href="\/favorite" aria-current="true"/);
assert.match(accountNav, /data-favorite-count hidden/);
assert.match(accountNav, /data-cart-count hidden/);
const desktopMarkup = header.slice(0, header.indexOf('<div class="cs-mobile-drawer"'));
assert.doesNotMatch(desktopMarkup, /data-mobile-category-image|cs-mobile-category-image/);
assert.match(desktopMarkup, /aria-controls="cs-mega-menu"/);
assert.match(desktopMarkup, /data-mega-item="accessories &amp; more"/);
assert.match(desktopMarkup, /data-mega-item="third"/, 'the desktop menu must keep deep links');
assert.match(desktopMarkup, /class="cs-mega-preview"/);
assert.doesNotMatch(desktopMarkup, /javascript:/);
const menuItem = (markup, id='accessories &amp; more') => markup.split('data-mega-item="'+id+'"')[1].split('</a>')[0];
assert.match(menuItem(header), /data-menu-source="thumbnail"[^>]*><img [^>]+category\.png/);
assert.doesNotMatch(header.split('class="cs-mega-rail"')[1].split('class="cs-mega-all"')[0], /<img|data-icon="(?!chevron")/);
assert.doesNotMatch(menuItem(header, 'third'), /<img|<svg/, 'unconfigured deep links remain compact');
assert.match(css, /\[data-category-icon\]:empty, \.cs-mega-mark:has\(> \[data-category-icon\]:empty\) \{ display:none;/);
context.filters.categories[1].menu_image_url = 'https://example.test/mega.webp';
const customHeader = vm.runInContext('shellHeader("", filters, {})', context);
assert.match(menuItem(customHeader), /category\.png/);
assert.doesNotMatch(customHeader, /mega\.webp/, 'the large photo is not a label');
assert.deepEqual(Array.from(vm.runInContext('categoryImages(filters.categories[1])', context)),
  ['https://example.test/mega.webp','https://example.test/category.png']);
context.filters.categories[1].menu_image_url = 'javascript:alert(1)';
assert.deepEqual(Array.from(vm.runInContext('categoryImages(filters.categories[1])', context)), ['https://example.test/category.png']);
context.filters.categories[1].menu_image_url = 'https://example.test/mega.webp';
context.filters.categories[1].icon_key = 'lucide:camera';
context.filters.categories[1].icon_url = 'https://example.test/icon.svg';
context.filters.categories[1].icon_motion = 'pulse';
const withIcon = vm.runInContext('shellHeader("", filters, {})', context);
assert.match(withIcon, /data-category-icon="accessories &amp; more" data-motion="pulse" data-icon-color="black"/);
context.filters.categories[1].icon_color = 'blue';
const tinted = vm.runInContext('shellHeader("", filters, {})', context);
for (const area of tinted.split('class="cs-mobile-drawer"')) {
  assert.match(area, /data-category-icon="accessories &amp; more" data-motion="pulse" data-icon-color="blue"/);
  assert.equal((area.match(/src="https:\/\/example.test\/icon.svg"/g) || []).length, 1);
}
assert.match(vm.runInContext('categoryIcon({id:"x", icon_key:"lucide:camera", icon_color:"unexpected"})', context), /data-icon-color="black"/);
for (const ext of ['png','webp']) {
  const uploaded = { id:'custom', icon_key:null, icon_color:'blue', icon_motion:'swing', icon_url:'https://example.test/own.'+ext };
  const markup = context.categoryIcon(uploaded);
  assert.match(markup, /data-motion="swing" data-icon-color="original"/);
  assert.ok(markup.includes(uploaded.icon_url));
}
assert.match(withIcon.split('class="cs-mobile-drawer"')[1], /src="https:\/\/example.test\/icon.svg"/);
assert.deepEqual(Array.from(vm.runInContext('categoryImages(filters.categories[1])', context)),
  ['https://example.test/mega.webp','https://example.test/category.png']);
assert.doesNotMatch(vm.runInContext('categoryIcon({id:"x", icon_url:"javascript:x", icon_motion:"random"})', context), /<img|javascript:|random/);
context.filters.categories[1].icon_key = null;
context.filters.categories[1].icon_url = null;
context.filters.categories[1].thumbnail_url = null;
context.filters.categories[1].menu_image_url = null;
const noAssets = vm.runInContext('shellHeader("", filters, {})', context);
assert.doesNotMatch(menuItem(noAssets), /<img|<svg/, 'the slug never generates a symbol');
for (const slug of ['curele-ceasuri','folii-de-protectie-ecran','incarcatoare-ceasuri']) {
  assert.doesNotMatch(context.categoryIcon({slug}, 'group'), /<img|<svg/);
}
const category = context.filters.categories[1];
Object.assign(category, {menu_icon_source:'thumbnail', home_image_source:'icon', thumbnail_url:'https://example.test/thumbnail.png',
  menu_image_url:'https://example.test/right.png', icon_url:'https://example.test/star.svg', icon_key:'lucide:star'});
const explicitThumb = vm.runInContext('shellHeader("", filters, {})', context);
for (const area of explicitThumb.split('class="cs-mobile-drawer"')) {
  assert.match(area, /data-motion="none" data-icon-color="original"[^>]+data-menu-source="thumbnail"[^>]*><img [^>]+thumbnail\.png/);
  assert.doesNotMatch(area, /star\.svg|right\.png/);
}
assert.match(context.categoryIcon(category), /star\.svg/, 'the navbar uses only the configured icon');
for (const icon_motion_trigger of ['auto','hover','both']) {
  for (const icon_motion_target of ['navbar','mega','both']) {
    const item = {...category,icon_motion_trigger,icon_motion_target,menu_icon_source:'icon',icon_motion:'swing'};
    for (const mode of ['navbar','group','heading','link']) {
      const active = icon_motion_target==='both' || (mode==='navbar' ? icon_motion_target==='navbar' : icon_motion_target==='mega');
      const mark = context.categoryIcon(item,mode);
      assert.ok(mark.includes('data-motion="'+(active?'swing':'none')+'"'),mode+' '+icon_motion_target);
      assert.ok(mark.includes('data-motion-trigger="'+icon_motion_trigger+'"'));
      assert.match(mark,/star\.svg/, 'disabling animation keeps the symbol');
    }
    assert.match(context.categoryIcon(item), /data-motion="none"/, 'filters and home cards are not menu targets');
    assert.match(context.categoryIcon({...item,menu_icon_source:'thumbnail'},'group'),/data-motion="none".*thumbnail\.png/);
    assert.match(context.categoryIcon({...item,icon_motion:'none'},'navbar'),/data-motion="none"/);
  }
}
category.menu_icon_source = 'none';
for (const mode of ['group', 'link', 'heading']) {
  assert.doesNotMatch(context.categoryIcon(category, mode), /<img|<svg/);
}
const textOnly = vm.runInContext('shellHeader("", filters, {})', context);
assert.doesNotMatch(textOnly, /star\.svg|thumbnail\.png|right\.png/, 'no image on desktop and mobile menu labels');
assert.match(context.categoryIcon(category), /star\.svg/, 'the saved icon is still available outside the menu');
assert.equal(context.categoryImages(category)[0],category.menu_image_url);
category.menu_icon_source = 'icon';
category.home_image_source = 'thumbnail';
context.filters.categories[2].menu_icon_source = 'icon';
const explicitIcon = vm.runInContext('shellHeader("", filters, {})', context);
assert.match(menuItem(explicitIcon), /star\.svg/);
assert.doesNotMatch(menuItem(explicitIcon), /thumbnail\.png|right\.png/);
assert.doesNotMatch(menuItem(explicitIcon, 'third'), /<img|<svg/);
category.icon_url = null;
assert.doesNotMatch(context.categoryIcon(category,'group'), /<img|<svg/, 'clearing a chosen icon leaves just the name');

const classes = new Set();
const bodyClasses = new Set();
const attributes = new Map([['aria-expanded', 'false']]);
const background = { inert: false };
const events = {};
const timers = new Map();
let nextTimer = 0;
let restoredFocus = false;
let closeFocused = false;
const closeButton = { addEventListener(type, callback) { this.click = callback; }, focus() { closeFocused = true; }, closest: () => null, getClientRects: () => [{}] };
const submenu = { hidden: true };
const categoryAttributes = new Map([['aria-expanded', 'false']]);
const otherSubmenu = { hidden: false };
const otherToggle = {
  setAttribute(name, value) { if (name === 'aria-expanded') this.expanded = value; },
  closest: selector => selector === 'li' ? { querySelector: () => otherSubmenu } : { classList: { toggle() {} } },
};
const rootList = { matches: selector => selector.includes('.cs-mobile-categories'), querySelectorAll: () => [otherToggle] };
const categoryToggle = {
  getAttribute: name => categoryAttributes.get(name), setAttribute: (name, value) => categoryAttributes.set(name, value),
  closest: selector => selector === 'li' ? { parentElement: rootList, querySelector: () => submenu } : { classList: { toggle() {} } },
  addEventListener(type, callback) { this.click = callback; },
};
const panel = {
  querySelector: () => closeButton,
  querySelectorAll: () => [closeButton],
  addEventListener(type, callback) { events.panelClick = callback; },
  contains: () => true,
};
const drawer = {
  hidden: true,
  classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name) },
  querySelector: () => panel,
  querySelectorAll: selector => selector === '[data-mobile-menu-close]' ? [closeButton] : selector === '[data-mobile-category-toggle]' ? [categoryToggle] : [],
};
const opener = {
  addEventListener(type, callback) { events.open = callback; },
  getAttribute: name => attributes.get(name), setAttribute: (name, value) => attributes.set(name, value),
  focus() { restoredFocus = true; },
};
context.document = {
  querySelector: selector => selector === '[data-mobile-drawer]' ? drawer : opener,
  querySelectorAll: () => [background], addEventListener(type, callback) { events.keydown = callback; },
  body: { classList: { add: name => bodyClasses.add(name), remove: name => bodyClasses.delete(name) } },
};
context.window = { matchMedia: () => ({ matches: false, addEventListener() {} }) };
context.location = { href: 'http://localhost/' };
context.requestAnimationFrame = callback => callback();
context.setTimeout = (callback, delay) => { const id = ++nextTimer; timers.set(id, { callback, delay }); return id; };
context.clearTimeout = id => timers.delete(id);
vm.runInContext(core.slice(core.indexOf('function bindMobileDrawer'), core.indexOf('function bindShellInteractions')), context);
vm.runInContext('bindMobileDrawer()', context);
events.open();
assert.equal(drawer.hidden, false);
assert.equal(background.inert, true);
assert.ok(closeFocused && classes.has('is-open'));
categoryToggle.click();
assert.equal(submenu.hidden, false);
assert.equal(otherSubmenu.hidden, true, 'opening a main category closes the previous category');
assert.equal(otherToggle.expanded, 'false');
assert.equal(categoryAttributes.get('aria-expanded'), 'true');
assert.ok(classes.has('is-open'), 'expanding subcategories must not close the drawer');
let prevented = false;
events.panelClick({ target: { closest: () => ({ href: 'http://localhost/magazin?category=auto' }) }, button: 0, preventDefault() { prevented = true; } });
assert.ok(prevented && !classes.has('is-open'));
assert.equal(drawer.hidden, false, 'drawer remains rendered during the exit animation');
assert.equal(context.location.href, 'http://localhost/', 'navigation waits for the animation');
assert.equal(background.inert, false);
assert.equal([...timers.values()][0].delay, 250);
[...timers.values()][0].callback();
assert.equal(drawer.hidden, true);
assert.equal(context.location.href, 'http://localhost/magazin?category=auto');
events.open();
events.keydown({ key: 'Escape', preventDefault() {} });
assert.ok(restoredFocus && !classes.has('is-open'));
assert.equal(background.inert, false);
console.log('cubis-mobile-menu: OK · menu source choices, text-only labels, separate photos, nested category filters, animated navigation, Escape/focus restoration');
