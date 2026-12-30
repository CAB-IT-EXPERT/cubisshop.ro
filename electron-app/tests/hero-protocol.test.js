const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { scheme, createPreviewHandler } = require('../hero-preview');
const hero = require('../../shared/hero');
const { withBannerPreview } = require('../../scripts/expo-banner-preview.cjs');
const root = path.resolve(__dirname, '../../website');
const origin = scheme + '://shop';
const request = (route, method = 'GET') => ({ url: origin + route, method });

test('Both banner views load the actual local shop without a development server', async () => {
  const handle = createPreviewHandler(root, () => { throw Error('Offline'); });
  for (const mode of ['hero', 'page']) {
    const response = await handle(request('/?cubisPreview=' + mode));
    assert.equal(response.status, 200);
    assert.match(response.headers.get('Content-Security-Policy'), /script-src 'self'/);
    assert.match(await response.text(), /cubis-home\.mjs/);
  }
  for (const [file, type] of [
    ['/cubis-hero.mjs?v=1', 'text/javascript'], ['/cubis-hero.css', 'text/css'],
    ['/assets/cubis-hero-icons.svg', 'image/svg+xml'], ['/assets/fonts/manrope-latin.woff2', 'font/woff2'],
  ]) {
    const response = await handle(request(file));
    assert.equal(response.status, 200);
    assert.ok(response.headers.get('Content-Type').startsWith(type));
  }
  assert.equal((await handle(request('/shop-api/api-v2.php?action=publicShopConfig'))).status, 502);
});

test('Preview only reads allowed public data and discards editor credentials and arbitrary parameters', async () => {
  const calls = [];
  const handle = createPreviewHandler(root, (url, options) => {
    calls.push({url, options});
    return Response.json({ total: 0, p: [] });
  });
  const api = '/shop-api/api-v2.php?action=';
  for (const req of [
    request('/'), request('/index.html'), request('/assets/../package.json'), request('/shop-api/hero-api.php'),
    request(api + 'publicCatalogFilters', 'POST'), request(api + 'updateProduct'),
    request(api + 'publicProductsPage&page=abc'), { url: scheme + '://other/?cubisPreview=hero', method: 'GET' },
  ]) assert.equal((await handle(req)).ok, false);
  assert.equal(calls.length, 0);
  const response = await handle({ ...request(api + 'publicProductsPage&page=2&extra=discard'), headers:{ Cookie:'unused' } });
  assert.deepEqual(await response.json(), { total:0, p:[] });
  assert.equal(calls[0].url, 'https://cubisshop.ro' + api + 'publicProductsPage&page_size=200&page=2');
  assert.equal(calls[0].options.credentials, 'omit');
  assert.equal(calls[0].options.headers, undefined);
});

test('Banner recommendations match image validation in both editors', () => {
  assert.equal(hero.photoGuide.recommended, '1920 × 720 px');
  assert.equal(hero.photoError(1920, 720, 4194304), '');
  assert.equal(hero.photoError(800, 360, 4194304), '');
  assert.ok(hero.photoError(799, 360, 1).includes(hero.photoGuide.minimum));
  assert.ok(hero.photoError(1920, 720, 4194305).includes(hero.photoGuide.size));
  assert.ok(hero.photoError(6000, 3000, 1).includes(hero.photoGuide.resolution));
});

test('Expo Web renders both banner modes inside Metro without taking over app routes', async () => {
  const reads = [];
  const serve = withBannerPreview(() => 'metro', root, url => {
    reads.push(url);
    return Response.json({ total:0, p:[] });
  });
  async function load(url, method = 'GET') {
    const result = {};
    const fallback = await serve({ url, method }, {
      writeHead(status, headers) { Object.assign(result, { status, headers }); },
      end(body) { result.body = body.toString(); },
    }, assert.fail);
    return fallback || result;
  }
  for (const mode of ['hero', 'page']) {
    const { status, headers, body } = await load('/_cubis-banner/?cubisPreview=' + mode);
    assert.equal(status, 200);
    assert.match(headers['content-security-policy'], /sandbox allow-scripts allow-same-origin; frame-ancestors 'self'/);
    assert.match(body, /cubis-home\.mjs/);
  }
  assert.equal((await load('/cubis-hero.mjs?v=4')).status, 200);
  for (const path of ['/', '/index.bundle?platform=android', '/assets/missing-from-shop.png', '/shop-api/hero-api.php']) {
    assert.equal(await load(path), 'metro');
  }
  const api = '/shop-api/api-v2.php?action=publicProductsPage&page=1';
  assert.equal(await load(api, 'POST'), 'metro');
  assert.equal((await load(api + '&token=ignored')).status, 200);
  assert.deepEqual(reads, ['https://cubisshop.ro/shop-api/api-v2.php?action=publicProductsPage&page_size=200&page=1']);
});
