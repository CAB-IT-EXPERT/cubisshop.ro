// Expose only the commercial file, deep-link and update bridges.
const { ipcRenderer } = require('electron');
const shared = require('fs').existsSync(__dirname + '/shared/hero.js') ? './shared/' : '../shared/';
window.searchProducts = require(shared === './shared/' ? './shared/cubis-product-search.mjs' : '../website/cubis-product-search.mjs').searchProducts;
window.cubisCatalog = require(shared + 'catalog');
window.cubisDescription = require(shared === './shared/' ? './shared/cubis-description.mjs' : '../website/cubis-description.mjs');
window.cubisMegaMenu = require(shared + 'mega-menu');
window.cubisKeys = require(shared + 'automation-keys');
window.cubisProductAI = require(shared + 'product-ai');
const filters = require(shared + 'catalog-filters');
window.cubisFilters = {
  html: filters.editorHtml,
  request: shared === '../shared/'
    ? (token, message) => filters.request({ base: 'https://cubisshop.ro/shop-api', token, send: require('node-fetch') }, message)
    : (token, message) => ipcRenderer.invoke('catalog-filters:request', token, message),
};
window.cubisDiscounts = require(shared + 'discounts');
window.cubisPayments = require(shared + 'payments');
window.cubisAutomations = require(shared + 'automations');
window.cubisUsers = require(shared + 'users');
window.cubisWhatsApp = require(shared + 'whatsapp');
window.cubisAbout = {
  html: require(shared + 'about').html,
  respond: require(shared + 'about').respond,
  request: (token, input) => ipcRenderer.invoke('about:request', token, input),
};
window.cubisDelivery = {
  ...require(shared + 'delivery'),
  preview: require(shared + 'delivery-preview'),
  request: (token, draft) => ipcRenderer.invoke('delivery:request', token, draft),
};
window.cubisCompliance = {
  ...require(shared === './shared/' ? './shared/cubis-compliance.mjs' : '../website/cubis-compliance.mjs'),
  request: (token, productId, draft) => ipcRenderer.invoke('compliance:request', token, productId, draft),
};
window.cubisSocial = {
  ...require(shared === './shared/' ? './shared/cubis-social.mjs' : '../website/cubis-social.mjs'),
  request: (token, draft) => ipcRenderer.invoke('social:request', token, draft),
};
window.cubisPhone = {
  ...require(shared + 'phone'),
  request: (token, draft) => ipcRenderer.invoke('phone:request', token, draft),
};
window.cubisHero = {
  model: require(shared + 'hero'),
  request: (token, body) => ipcRenderer.invoke('hero:request', token, body),
};
window.cubisBranding = {
  read: () => ipcRenderer.invoke('branding:read'),
  save: (token, changes) => ipcRenderer.invoke('branding:save', token, changes),
};
window.saveExcel = (defaultName, buffer) => ipcRenderer.invoke('save-excel', { defaultName, buffer });
window.savePdf = (defaultName, buffer) => ipcRenderer.invoke('save-pdf', { defaultName, buffer });
window.saveRemoteFiles = (files) => ipcRenderer.invoke('save-remote-files', { files });
window.onRenderingMode = (callback) => {
  const listener = (_event, mode) => callback(mode);
  ipcRenderer.on('rendering-mode', listener);
  return () => ipcRenderer.removeListener('rendering-mode', listener);
};
window.onAppDeepLink = (callback) => {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on('app-deep-link', listener);
  return () => ipcRenderer.removeListener('app-deep-link', listener);
};
window.desktopUpdater = {
  getState: () => ipcRenderer.invoke('app-update:get-state'),
  check: () => ipcRenderer.invoke('app-update:check'),
  download: () => ipcRenderer.invoke('app-update:download'),
  install: () => ipcRenderer.invoke('app-update:install'),
  onState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('app-update-state', listener);
    return () => ipcRenderer.removeListener('app-update-state', listener);
  },
  onOpenDialog: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('app-update-open-dialog', listener);
    return () => ipcRenderer.removeListener('app-update-open-dialog', listener);
  },
};
