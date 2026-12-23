const fs = require('node:fs');
const path = require('node:path');

module.exports = ({ config }) => {
  // EAS prepares these files in the build workspace. Local development works offline.
  const icon = './.build-branding/icon.png';
  const logo = './.build-branding/logo.png';
  if (!fs.existsSync(path.resolve(__dirname, icon)) || !fs.existsSync(path.resolve(__dirname, logo))) return config;
  return {
    ...config,
    icon,
    ios: { ...config.ios, icon },
    android: { ...config.android, adaptiveIcon: { ...config.android.adaptiveIcon, foregroundImage: icon } },
    web: { ...config.web, favicon: icon },
    plugins: config.plugins.map(plugin =>
      Array.isArray(plugin) && plugin[0] === 'expo-splash-screen' ? [plugin[0], { ...plugin[1], image: logo }] : plugin
    ),
  };
};
