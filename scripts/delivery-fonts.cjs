// Rebuild the offline preview's font faces from the shop when Manrope is updated.
// Metro excludes the website folder, and the isolated preview cannot load local files.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, 'website', file));
const css = read('cubis-hero.css').toString().match(/@font-face\s*\{[^}]*manrope-latin[^}]*\}/gi);
if (css?.length !== 2) throw new Error('Manrope font definitions not found.');
const style = css.join('\n').replace(/url\(\/(assets\/fonts\/manrope-latin(?:-ext)?\.woff2)\)/g,
  (_, file) => 'url(data:font/woff2;base64,' + read(file).toString('base64') + ')');
fs.writeFileSync(path.join(root, 'shared/delivery-fonts.json'), JSON.stringify({
  license: read('assets/fonts/Manrope-LICENSE.txt').toString().replace(/\r\n/g, '\n'), style,
}, null, 2) + '\n');
