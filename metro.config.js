const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Only shared storefront code should enter the Expo dependency graph.
config.resolver.blockList = [
  /[\\/]website[\\/](?!cubis-(?:product-search|search-normalize|social|compliance|schedule)\.mjs$).*/,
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

module.exports = config;
