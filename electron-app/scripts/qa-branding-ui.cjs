// Run from electron-app with: electron scripts/qa-branding-ui.cjs
// Isolated Electron profile. Neither IPC nor the renderer can call the live store.
const { app, BrowserWindow, ipcMain, nativeImage } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const branding = require('../branding');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const output = process.env.CUBIS_QA_OUTPUT;
app.setPath('userData', fs.mkdtempSync(path.join(app.getPath('temp'), 'cubis-brand-')));
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.disableHardwareAcceleration();

function artwork(width, height, color) {
  const bitmap = Buffer.alloc(width * height * 4);
  bitmap.fill(Buffer.from([...color, 255]));
  return nativeImage.createFromBitmap(bitmap, { width, height }).toPNG();
}

async function test() {
  const base = 'https://cubisshop.ro/shop-api/';
  const preset = (id, letter) => base + 'uploads/branding/' + id + '-' + letter.repeat(32) + '.png';
  const blue = artwork(1024, 1024, [228, 87, 28]);
  const cyan = artwork(301, 62, [194, 172, 12]);
  const first = { version: 'a'.repeat(64), icon: preset('icon','a'), logo: preset('logo','b'), favicon: preset('favicon','a') };
  const second = { version: 'b'.repeat(64), icon: preset('icon','c'), logo: preset('logo','d'), favicon: preset('favicon','c') };
  const assets = new Map([
    [first.icon, blue], [first.logo, cyan], [first.favicon, artwork(96, 96, [228, 87, 28])],
    [second.icon, artwork(1024, 1024, [78, 162, 25])], [second.logo, artwork(1200, 800, [109, 57, 134])],
    [second.favicon, artwork(96, 96, [78, 162, 25])],
  ]);
  let current = first;
  let offline = false;
  const image = url => assets.has(url)
    ? new Response(assets.get(url), { headers: { 'Content-Type': 'image/png' } })
    : new Response(null, { status: 404 });
  let saves = 0;
  global.fetch = async (url, opts = {}) => {
    if (url !== base + 'branding-api.php') return image(url);
    if (offline) return Response.json({ error: 'Offline test' }, { status: 503 });
    if (opts.method === 'POST') {
      assert.equal(JSON.parse(opts.body).version, second.version);
      assert.deepEqual(JSON.parse(opts.body).images, { icon: null });
      current = { ...second, icon: null, favicon: null, version: 'c'.repeat(64) };
      saves++;
    }
    return Response.json(current);
  };

  let win;
  const icons = [];
  branding.registerBranding(() => win);
  ipcMain.handle('app-update:get-state', () => ({}));
  win = new BrowserWindow({
    show: false, width: 1340, height: 860, icon: branding.startupIcon(),
    webPreferences: {
      preload: path.resolve(__dirname, '../preload.js'), nodeIntegration: true, contextIsolation: false,
      partition: 'qa-branding', offscreen: true, backgroundThrottling: false,
    },
  });
  const original = win.setIcon.bind(win);
  win.setIcon = next => { icons.push(next); original(next); };
  const c = win.webContents;
  const errors = [];
  c.session.protocol.handle('https', req => image(req.url));
  c.session.protocol.handle('http', () => new Response(null, { status: 404 }));
  c.on('console-message', ({ level, message }) => {
    if (level === 'error' && !/Failed to load resource|Offline test/.test(message)) errors.push(message.slice(0,200));
  });
  const run = script => c.executeJavaScript(script, true);
  const wait = async predicate => {
    for (let n = 0; n < 80; n++) {
      if (await predicate()) return;
      await sleep(60);
    }
    throw new Error('Timeout ' + predicate.toString().slice(0,180) + ' ' + errors.join(' '));
  };
  const capture = async (name, delay = 300) => {
    if (!output) return;
    fs.mkdirSync(output, { recursive: true });
    c.invalidate();
    await sleep(delay);
    fs.writeFileSync(path.join(output, 'qa-brand-' + name + '.png'), (await c.capturePage()).toPNG());
  };
  const snapshot = () => run("Array.from(document.querySelectorAll('img[data-cubis-brand]'),img=>[img.dataset.cubisBrand,img.getAttribute('src'),img.naturalWidth,img.naturalHeight])");
  const checkImages = async data => {
    const expected = key => data[key] || '../assets/cubis-shop-' + key + '.png';
    await wait(async () => (await snapshot()).every(([key, url, w, h]) => url === expected(key) && w && h));
    assert.equal(await run("document.querySelector('link[rel=icon]').getAttribute('href')"), data.favicon || expected('icon'));
    assert.ok((await run("document.documentElement.style.getPropertyValue('--cubis-loading-icon')")).includes(path.basename(expected('icon'))));
    assert.ok(await run("document.querySelectorAll('img[src*=cubis-shop-]:not([data-cubis-brand]):not(.branding-preview img)').length === 0"));
  };
  await win.loadFile(path.resolve(__dirname,'../renderer/index.html'));
  await run('window.cubisBrandReady');
  await capture('start', 100);
  await checkImages(first);
  assert.ok((await snapshot()).length >= 11);
  for (const selector of ['.startup-wordmark', '.auth-mark', '.auth-mobile-brand img', '.logo-icon', '.version-logo',
    '.app-update-modal-icon img', '.cubis-update-progress img', '.pe-result-site img', '.shop-nir-export-progress-orb img']) {
    assert.ok(await run('!!document.querySelector(' + JSON.stringify(selector + '[data-cubis-brand]') + ')'), selector);
  }
  await wait(() => icons.length > 0);
  assert.equal(branding.startupIcon().getSize().width, 96);
  console.log('PASS initial logo, login, sidebar, settings, app updates, SEO, NIR and native window cache');

  const openExport = async () => {
    await run('(' + function () {
      window.AUTH = { ...window.AUTH, isAdmin: () => true, isLoggedIn: () => true, getToken: () => 'qa' };
      window.SHOP_API = new Proxy({
        getDashboardStats: async () => ({ recent_orders: [] }),
        loadProductManager: async () => ({ products: [], total: 0, page: 1, categories: [], brands: [], manufacturers: [], sources: [] }),
        exportProducts: () => new Promise(() => {}),
      }, { get: (target, key) => target[key] || (async () => []) });
      for (const id of ['startup-loader', 'auth-overlay']) document.getElementById(id).style.display = 'none';
      document.querySelectorAll('[data-admin-only]').forEach(x => { x.hidden = false; x.style.removeProperty('display'); });
      window.switchTab('shop-products');
    }.toString() + ')()');
    await wait(() => run("!!document.querySelector('#shop-product-export-trigger')"));
    await run("document.querySelector('#shop-product-export-trigger').click(); document.querySelector('#shop-product-export-panel .shop-export-start').click()");
    await wait(() => run("!!document.querySelector('.shop-export-orbit img')"));
  };
  await openExport();
  await checkImages(first);
  await capture('export');
  current = second;
  await run("window.dispatchEvent(new Event('online'))");
  await checkImages(second);
  assert.equal(await run("document.querySelector('.startup-wordmark').naturalWidth"), 1200);
  await wait(() => icons.length >= 2);
  assert.notDeepEqual(icons[0].toPNG(), icons[1].toPNG());
  console.log('PASS live refresh with open product export, both logo formats, native icon replacement');

  await run("document.querySelector('.branding-icon .branding-clear').click()");
  await checkImages(second);
  await run("document.querySelector('#tab-shop-logos .branding-save').click()");
  await wait(() => saves === 1);
  await checkImages(current);
  await wait(() => typeof branding.startupIcon() === 'string');
  console.log('PASS draft isolation, single-slot reset and native cache reset');
  // Start subsequent launches on the dashboard before installing the mock product loader.
  await run("localStorage.removeItem('cubisshop.lastShopTab.v1')");
  offline = true;
  await win.loadFile(path.resolve(__dirname,'../renderer/index.html'));
  await run('window.cubisBrandReady');
  await checkImages(current);
  offline = false;
  current = { ...first, logo: preset('logo','f') };
  await run("window.dispatchEvent(new Event('online'))");
  await checkImages({ ...first, logo: null });
  current = { ...first, logo:'https://example.invalid/logo.png', icon:first.logo, favicon:null };
  await run("window.dispatchEvent(new Event('online'))");
  await checkImages({});
  await wait(() => typeof branding.startupIcon() === 'string');
  current = { ...first, favicon: preset('favicon','f') };
  await run("window.dispatchEvent(new Event('online'))");
  await wait(() => branding.startupIcon().getSize?.().width === 1024);
  current = { version: '0'.repeat(64), icon: null, logo: null, favicon: null };
  await run("window.dispatchEvent(new Event('online'))");
  await wait(() => typeof branding.startupIcon() === 'string');
  await checkImages(current);
  if (output) {
    await win.loadFile(path.resolve(__dirname, '../renderer/index.html'));
    await run('window.cubisBrandReady');
    await checkImages(current);
    await capture('cubis', 120);
    await wait(() => run("document.getElementById('startup-loader').style.display === 'none'"));
    await capture('login', 1450);
    await run("document.getElementById('auth-overlay').style.display='none'; document.getElementById('app-update-modal').hidden=false; document.getElementById('app-update-modal').classList.add('visible'); document.getElementById('app-update-confirm-view').hidden=true; document.getElementById('app-update-loading-view').hidden=false");
    await capture('update', 650);
    await run("document.getElementById('app-update-modal').hidden=true");
    await openExport();
    await checkImages(current);
    await capture('cubis-export', 850);
  }
  assert.deepEqual(errors, []);
  console.log('PASS cached launch, offline API, missing or incorrect artwork, no renderer errors');
}

app.whenReady().then(test).then(() => app.exit(0)).catch(error => { console.error(error); app.exit(1); });
