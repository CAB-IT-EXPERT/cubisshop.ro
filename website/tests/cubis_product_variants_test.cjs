const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

async function checkInterruptedGallery(first, second) {
  const source = fs.readFileSync(require.resolve('../cubis-product.mjs'), 'utf8');
  const showImage = source.slice(source.indexOf('async function setImage('), source.indexOf('function renderGallery('));
  const main = { src: first.images[0].url, classList: { toggle() {} } };
  const dialog = {};
  const animations = new Set();
  main.getAnimations = () => [...animations];
  main.animate = (frames, options) => {
    let finish;
    const finished = new Promise(resolve => { finish = resolve; });
    const animation = {
      finished,
      finish() { finish(); },
      cancel() { animations.delete(animation); finish(); },
    };
    animations.add(animation);
    return animation;
  };
  const context = {
    currentImages: first.images, currentProduct: first, currentImageIndex: 0,
    imageTransitionId: 0, galleryAnimation: null, matchMedia: () => ({ matches: false }),
    document: {
      querySelector: key => key === '[data-product-image]' ? main : dialog,
      querySelectorAll: () => [],
    },
    Image: class {
      addEventListener(event, callback) { if (event === 'load') this.ready = callback; }
      set src(url) { this.ready(); }
    },
  };
  const setImage = vm.runInNewContext(showImage + '\nsetImage', context);
  const pending = setImage(1);
  assert.equal(animations.size, 1);
  context.currentProduct = second;
  context.currentImages = second.images;
  await setImage(0, { animate: false });
  assert.equal(animations.size, 0, 'old fade must not obscure the new primary image');
  await pending;
  assert.equal(main.src, second.imageUrl);
  assert.equal(dialog.src, second.imageUrl);
  assert.equal(context.currentImageIndex, 0);
}

async function checkVariants() {
  // Run the real storefront selection and cart code with no network or disk storage.
  global.location = new URL('http://localhost/produs/set?demo=1');
  global.window = { location, addEventListener() {} };
  global.document = { addEventListener() {} };
  global.fetch = async () => ({ ok: false });
  Object.defineProperty(global, 'localStorage', { value: { getItem: () => null }, configurable: true });
  const { normalizeProduct, selectVariant, cartSelection, cartProductId, productRoute, productCountLabel } =
    await import('../cubis-storefront.mjs');
  assert.equal(productCountLabel([]), '0 produse');
  assert.equal(productCountLabel([{ quantity: 1 }]), '1 produs');
  assert.equal(productCountLabel([{ quantity: '2' }]), '2 produse');
  assert.equal(productCountLabel([{ quantity: 3 }, { quantity: 17 }]), '20 de produse');
  const raw = {
    id: 'product', slug: 'set', name: 'Set', sku: 'BASE', price: 250, sale_price: 200,
    stock_mode: 'tracked', stock_quantity: 3,
    images: [{ id: 'a', url: '/a.jpg' }, { id: 'b', url: '/b.jpg' }],
  };
  const base = normalizeProduct(raw);
  assert.equal(cartSelection(base, 'set'), base);
  const variants = [
    { attribute: 'Culoare', value: 'Negru', id: 'black', color: '#131416' },
    { attribute: 'Culoare', value: 'Alb', id: 'white', image_ids: ['b', 'a'], price: 300, promotion_price: 270 },
    { attribute: 'Culoare', value: 'Roșu', id: 'red', sku: 'RED', stock_quantity: 0 },
  ];
  const product = normalizeProduct({ ...raw, variants });
  const [black, white, red] = variants.map(option => selectVariant(product, option));
  assert.equal(black.imageUrl, base.imageUrl);
  assert.equal(black.sku, white.sku);
  assert.equal(black.price, 200);
  assert.notEqual(black.cartId, white.cartId);
  assert.equal(white.price, 270);
  assert.equal(white.oldPrice, 300);
  assert.deepEqual(white.images.map(image => image.id), ['b', 'a']);
  assert.equal(white.imageUrl, base.images[1].url);
  await checkInterruptedGallery(white, black);
  assert.equal(red.sku, 'RED');
  assert.equal(red.price, 200);
  assert.equal(red.inStock, false);
  assert.equal(product.inStock, true);
  assert.equal(cartProductId(white.cartId), product.id);
  assert.equal(cartSelection(product, white.cartId).name, 'Set · Culoare: Alb');
  assert.equal(cartSelection(product, white.cartId).baseName, 'Set');
  assert.equal(cartSelection(product, white.cartId).variantLabel, 'Culoare: Alb');
  assert.match(productRoute(white), /optiune=white/);
  for (const key of ['set', 'set::removed', 'set::black.white']) {
    assert.equal(cartSelection(product, key), null);
  }
  const compact = [];
  compact[0] = raw.id;
  compact[1] = raw.slug;
  compact[39] = variants;
  assert.deepEqual(normalizeProduct(compact).variants, variants);
}

checkVariants().then(() => console.log('Product variants OK')).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
