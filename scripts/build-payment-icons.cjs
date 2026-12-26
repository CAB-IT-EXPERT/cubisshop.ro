// Bundle the checkout SVGs for both admin apps. Metro excludes website/assets.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

function icon(file, width) {
  const source = fs.readFileSync(path.join(root, 'website/assets', file), 'utf8');
  // The same mark can appear in the editor and its preview at the same time.
  const svg = source.slice(source.indexOf('<svg')).trim().replace(/\r\n/g, '\n')
    .replace(/\s+id="[^"]*"/g, '');
  const [, w, h] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  return { svg, width, height: Math.round(width * h / w) };
}

function build() {
  return {
    card: icon('cubis-card-online.svg', 44),
    cod: icon('cubis-cash-on-delivery.svg', 44),
    // The official mark includes clear space inside its viewBox.
    google_pay: icon('google-pay-mark.svg', 74),
    apple_pay: icon('apple-pay-mark.svg', 48),
  };
}

if (require.main === module) {
  fs.writeFileSync(path.join(root, 'shared/payment-icons.json'), JSON.stringify(build(), null, 2) + '\n');
}
module.exports = build;
