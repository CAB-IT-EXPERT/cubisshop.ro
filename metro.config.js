const { getDefaultConfig } = require('expo/metro-config');
const fs = require('node:fs');
const path = require('node:path');

const config = getDefaultConfig(__dirname);

// Only shared storefront code should enter the Expo dependency graph.
config.resolver.blockList = [
  /[\\/]website[\\/](?!cubis-(?:product-search|search-normalize|social|compliance|description|schedule)\.mjs$).*/,
  /[\\/]website_public_g-trots\.ro[\\/].*/,
  /[\\/]website_downloads[\\/].*/,
  /[\\/]electron-app[\\/].*/,
  /[\\/]desktop-update-server[\\/].*/,
  /[\\/]shop-api[\\/].*/,
  /[\\/]backups[\\/].*/,
  /[\\/]outputs?[\\/].*/,
  /[\\/]tmp[\\/].*/,
  /[\\/]\.codex-tmp[\\/].*/,
];

// Expo Web can serve the same public preview files as Electron on its own
// origin. EAS native builds omit the storefront and do not need this middleware.
const storefront = path.join(__dirname, 'website');
if (fs.existsSync(path.join(storefront, 'index.html'))) {
  const { withBannerPreview } = require('./scripts/expo-banner-preview.cjs');
  const enhance = config.server.enhanceMiddleware;
  config.server.enhanceMiddleware = (middleware, server) =>
    withBannerPreview(enhance ? enhance(middleware, server) : middleware, storefront);
}

module.exports = config;
