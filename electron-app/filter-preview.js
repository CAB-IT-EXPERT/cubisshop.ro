// Development only. Reloading the editor also reloads the local preview bridge.
const fs = require('node:fs');
const path = require('node:path');
const fetchLocal = require('node-fetch');
const filters = require('../shared/catalog-filters');

module.exports = async function preview(token, message) {
  if (!token) return null;
  const host = '127.0.0.1';
  if (message?.type === 'icons') return filters.loadPreviewIcons(host, message.q, message.group, message.page, fetchLocal);
  const preview = { host, fetch: fetchLocal };
  if (message?.type === 'save') {
    const file = path.resolve(__dirname, '../.env.development.local');
    const env = await fs.promises.readFile(file, 'utf8').catch(() => '');
    preview.key = env.match(/^EXPO_PUBLIC_CUBIS_FILTER_PREVIEW_KEY=([a-f0-9]{32})$/m)?.[1];
  }
  return filters.request({ base: 'https://cubisshop.ro/shop-api', token, preview }, message);
};
