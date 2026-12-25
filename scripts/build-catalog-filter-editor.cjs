// Like the About editor, the same offline frame is packaged by Metro and Electron.
const fs = require('node:fs');
const path = require('node:path');
const src = path.resolve(__dirname, '../shared/filter-editor');
function read(name) {
  return fs.readFileSync(path.resolve(src, name), 'utf8').replace(/\r\n/g, '\n');
}
const rules = read('../../website/cubis-filter-rules.mjs').replace(/^export /gm, '');
const html = read('index.html').replace('/* style */', () => read('editor.css'))
  .replace('/* scripts */', () => [rules,read('editor.js'),read('attributes.js'),read('visibility.js'),read('page-rules.js'),read('simple.js')].join('\n'));
const file = path.resolve(src, '../catalog-filters-frame.json');
if (process.argv.includes('--check')) {
  if (JSON.parse(fs.readFileSync(file, 'utf8')).html !== html) throw new Error('Run node scripts/build-catalog-filter-editor.cjs');
} else {
  fs.writeFileSync(file, JSON.stringify({ html }) + '\n');
}
