const { app, ipcMain, nativeImage } = require('electron');
const path = require('path');
const about = require(require('fs').existsSync(path.join(__dirname, 'shared/about.js')) ? './shared/about' : '../shared/about');
const delivery = require(require('fs').existsSync(path.join(__dirname, 'shared/delivery.js')) ? './shared/delivery' : '../shared/delivery');
const compliance = require(require('fs').existsSync(path.join(__dirname, 'shared/cubis-compliance.mjs')) ? './shared/cubis-compliance.mjs' : '../website/cubis-compliance.mjs');
const social = require(require('fs').existsSync(path.join(__dirname, 'shared/cubis-social.mjs')) ? './shared/cubis-social.mjs' : '../website/cubis-social.mjs');
const phone = require(require('fs').existsSync(path.join(__dirname, 'shared/phone.js')) ? './shared/phone' : '../shared/phone');

const endpoint = 'https://cubisshop.ro/shop-api/branding-api.php';

exports.registerBranding = getWindow => {
  ipcMain.handle('catalog-filters:request', (event, token, message) => {
    if (event.sender !== getWindow()?.webContents) throw new Error('Fereastră necunoscută.');
    if (!app.isPackaged || !token) return null;
    return require('./shared/catalog-filters').request({ base: 'https://cubisshop.ro/shop-api', token }, message);
  });
  let lastIcon;
  async function applyIcon(url) {
    if (url === lastIcon) return;
    lastIcon = url;
    const window = getWindow();
    if (!window || window.isDestroyed()) return;
    if (!url) {
      window.setIcon(path.join(__dirname, 'assets', 'cubis-shop-icon.png'));
      return;
    }
    if (!/^https:\/\/cubisshop\.ro\/shop-api\/uploads\/branding\/favicon-[a-f0-9]{32}\.png$/.test(url)) return;
    const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error('Icon unavailable');
    const icon = nativeImage.createFromBuffer(Buffer.from(await res.arrayBuffer()));
    if (lastIcon === url && !window.isDestroyed() && !icon.isEmpty()) window.setIcon(icon);
  }

  // Only the fixed Cubis endpoint can receive this session. No renderer-provided URLs.
  async function request(event, token, changes) {
    if (event.sender !== getWindow()?.webContents) throw new Error('Fereastră necunoscută.');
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
    applyIcon(data.favicon).catch(() => { lastIcon = undefined; });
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
