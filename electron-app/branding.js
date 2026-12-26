const { app, ipcMain, nativeImage } = require('electron');
const fs = require('node:fs');
const path = require('path');
const about = require(fs.existsSync(path.join(__dirname, 'shared/about.js')) ? './shared/about' : '../shared/about');
const delivery = require(fs.existsSync(path.join(__dirname, 'shared/delivery.js')) ? './shared/delivery' : '../shared/delivery');
const compliance = require(fs.existsSync(path.join(__dirname, 'shared/cubis-compliance.mjs')) ? './shared/cubis-compliance.mjs' : '../website/cubis-compliance.mjs');
const social = require(fs.existsSync(path.join(__dirname, 'shared/cubis-social.mjs')) ? './shared/cubis-social.mjs' : '../website/cubis-social.mjs');
const phone = require(fs.existsSync(path.join(__dirname, 'shared/phone.js')) ? './shared/phone' : '../shared/phone');

const endpoint = 'https://cubisshop.ro/shop-api/branding-api.php';
const cachedIconPath = () => path.join(app.getPath('userData'), 'cubis-window-icon.png');
const bundledIcon = () => path.join(__dirname, 'assets', process.platform === 'win32' ? 'cubis-shop-icon.ico' : 'cubis-shop-icon.png');

// BrowserWindow needs an icon before the renderer and its branding request exist.
exports.startupIcon = () => {
  const cached = nativeImage.createFromPath(cachedIconPath());
  return cached.isEmpty() ? bundledIcon() : cached;
};

exports.registerBranding = getWindow => {
  ipcMain.handle('catalog-filters:request', (event, token, message) => {
    if (event.sender !== getWindow()?.webContents) throw new Error('Fereastră necunoscută.');
    if (!app.isPackaged || !token) return null;
    return require('./shared/catalog-filters').request({ base: 'https://cubisshop.ro/shop-api', token }, message);
  });
  const activeIcons = new WeakMap();
  let revision = 0;
  async function applyIcon(data, requestId) {
    const window = getWindow();
    if (!window || window.isDestroyed()) return;
    const sources = ['favicon', 'icon'].filter(key => typeof data[key] === 'string' &&
      /^https:\/\/cubisshop\.ro\/shop-api\/uploads\/branding\/(favicon|icon)-[a-f0-9]{32}\.png$/.exec(data[key])?.[1] === key);
    const url = sources.length ? data[sources[0]] : null;
    if (activeIcons.get(window) === url) return;
    let image;
    let loadedUrl = null;
    for (const key of sources) {
      try {
        const res = await fetch(data[key], { redirect: 'error', signal: AbortSignal.timeout(10000) });
        if (!res.ok) continue;
        const candidate = nativeImage.createFromBuffer(Buffer.from(await res.arrayBuffer()));
        if (candidate.isEmpty()) continue;
        image = candidate;
        loadedUrl = data[key];
        break;
      } catch { /* The full icon can also serve as the window icon. */ }
    }
    if (url && !image) return;
    if (requestId !== revision || window !== getWindow() || window.isDestroyed()) return;
    if (process.platform === 'darwin') app.dock?.setIcon(image || bundledIcon());
    else window.setIcon(image || bundledIcon());
    activeIcons.set(window, loadedUrl);
    try {
      if (image) fs.writeFileSync(cachedIconPath(), image.toPNG());
      else fs.rmSync(cachedIconPath(), { force: true });
    } catch { /* The active icon still works with a read-only profile. */ }
  }

  // Only the fixed Cubis endpoint can receive this session. No renderer-provided URLs.
  async function request(event, token, changes) {
    if (event.sender !== getWindow()?.webContents) throw new Error('Fereastră necunoscută.');
    const requestId = ++revision;
    const res = await fetch(endpoint, {
      redirect: 'error',
      signal: AbortSignal.timeout(changes ? 45000 : 10000),
      ...(changes ? {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
        body: JSON.stringify(changes),
      } : {}),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.version) return { conflict: data?.conflict === true, error: data?.error || 'Nu s-a putut accesa serviciul de personalizare.' };
    if (requestId === revision) applyIcon(data, requestId).catch(() => { /* Retry on the next read. */ });
    return data;
  }

  ipcMain.handle('about:request', (event, token, body) => {
    if (event.sender !== getWindow()?.webContents) throw new Error('Fereastră necunoscută.');
    return about.request('https://cubisshop.ro/shop-api', token, body);
  });

  ipcMain.handle('delivery:request', (event, token, body) => {
    if (event.sender !== getWindow()?.webContents) throw new Error('Fereastră necunoscută.');
    return delivery.request('https://cubisshop.ro/shop-api', token, body);
  });

  ipcMain.handle('compliance:request', (event, token, productId, body) => {
    if (event.sender !== getWindow()?.webContents || (body && !token)) throw new Error('Cerere invalidă.');
    return compliance.request('https://cubisshop.ro/shop-api', token, productId, body);
  });

  ipcMain.handle('social:request', (event, token, body) => {
    if (event.sender !== getWindow()?.webContents || (body && !token)) throw new Error('Cerere invalidă.');
    return social.request('https://cubisshop.ro/shop-api', token, body);
  });

  ipcMain.handle('phone:request', (event, token, body) => {
    if (event.sender !== getWindow()?.webContents) throw new Error('Fereastră necunoscută.');
    return phone.request('https://cubisshop.ro/shop-api', token, body);
  });

  ipcMain.handle('hero:request', async (event, token, body) => {
    if (event.sender !== getWindow()?.webContents || (body && !token)) throw new Error('Cerere invalidă.');
    const res = await fetch('https://cubisshop.ro/shop-api/hero-api.php', {
      redirect: 'error', signal: AbortSignal.timeout(body ? 45000 : 12000),
      ...(body ? {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
        body: JSON.stringify(body),
      } : {}),
    });
    const data = await res.json().catch(() => null);
    return res.ok && data ? data : { error: data?.error || 'Nu am putut contacta magazinul.', conflict: res.status === 409 };
  });

  ipcMain.handle('branding:read', event => request(event));
  ipcMain.handle('branding:save', (event, token, changes) => {
    if (!token || !changes?.images) throw new Error('Cerere incompletă.');
    return request(event, token, changes);
  });
};
