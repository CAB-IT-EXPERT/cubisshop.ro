const fs = require('fs');
const path = require('path');

const KEEP_LOCALES = new Set(['en-US.pak', 'ro.pak']);

exports.default = async function afterPack(context) {
  // The preload script imports the shared models before registering the desktop bridges.
  const resources = context.packager.getResourcesDir(context.appOutDir);
  const archive = path.join(resources, 'app.asar');
  const { extractFile } = await import('@electron/asar');
  for (const name of ['hero.js', 'hero-icons.json', 'catalog.js', 'delivery.js', 'delivery-preview.js', 'delivery-fonts.json',
    'about.js', 'about-frame.json', 'payments.js', 'payment-icons.json']) {
    const relative = path.join('shared', name);
    const source = fs.readFileSync(path.join(__dirname, '..', '..', relative));
    const packed = fs.existsSync(archive)
      ? extractFile(archive, relative)
      : fs.readFileSync(path.join(resources, 'app', relative));
    if (!source.equals(packed)) throw new Error(`Packaged file differs from source: ${relative}`);
  }

  const localesDir = path.join(context.appOutDir, 'locales');
  if (!fs.existsSync(localesDir)) return;

  for (const entry of fs.readdirSync(localesDir)) {
    if (KEEP_LOCALES.has(entry)) continue;
    const fullPath = path.join(localesDir, entry);
    try {
      fs.rmSync(fullPath, { recursive: true, force: true });
    } catch {
      // Nu blocam build-ul daca un fisier locale este tinut temporar de sistem.
    }
  }
};
