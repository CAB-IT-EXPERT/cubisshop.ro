const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Only the shared search module is needed from the storefront in Expo.
config.resolver.blockList = [
  /[\\/]website[\\/](?!cubis-product-search\.mjs$).*/,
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
