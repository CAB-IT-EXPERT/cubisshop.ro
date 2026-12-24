// Run after changing the storefront view or desktop editor. Packaged Electron
// needs a local, self-contained script with no eval.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root,file),'utf8').replace(/\r\n/g,'\n');
const editor = name => read('shared/about-editor/' + name);
// Include the storefront's actual newsletter, without its subscription handler.
function newsletter() {
  const markup = read('website/despre-noi.html').match(/<section class="cs-newsletter"[\s\S]*?<\/section>/)[0];
  const icons = read('website/cubis-storefront.mjs');
  const mail = Buffer.from(read('website/assets/cubis-newsletter-mail.svg')).toString('base64');
  return markup.replace('/assets/cubis-newsletter-mail.svg', 'data:image/svg+xml;base64,' + mail)
    .replace(/<span data-icon="(\w+)" aria-hidden="true"><\/span>/g, (_, key) => {
      const path = icons.match(new RegExp("^    " + key + ": '([^']+)'", "m"))[1];
      return '<span data-icon="' + key + '"><svg viewBox="0 0 24 24" class="cs-icon">' + path + '</svg></span>';
    });
}
function newsletterStyles() {
  const sheet = read('website/cubis-storefront.css');
  // The preview has its own device width, independent of the admin window.
  const base = sheet.match(/^\.cs-newsletter \{[\s\S]*?(?=\n\nhtml\.cs-newsletter-modal-open)/m)[0];
  const responsive = [...sheet.matchAll(/@media \(max-width: (?:980|540)px\) \{\n  \.cs-newsletter [\s\S]*?\n\}/g)];
  if (responsive.length !== 2) throw new Error('Review newsletter breakpoints');
  return [base, ...responsive.map(([rule]) => rule.replace('@media','@container newsletter'))].join('\n')
    .replace(/(\d)vw/g, '$1cqi');
}
function build() {
  const cover = fs.readFileSync(path.join(root,'website/assets/cubis-about-cover.webp')).toString('base64');
  const css = '/* manrope */\n' + read('website/cubis-about.css').replace(/@font-face\s*{[^}]*}/g,'') + editor('editor.css');
  const js = [read('website/cubis-about-view.js'), '(() => {', "const COVER = 'data:image/webp;base64," + cover + "';",
    ...['core.js','selection.js','elements.js','text.js','photo.js','styles.js','buttons.js','widgets.js','guidance.js','actions.js'].map(editor), '})();'].join('\n');
  new (require('node:vm').Script)(js);
  return editor('editor.html').replace('/* styles */',() => css + '\n' + newsletterStyles())
    .replace('<!-- newsletter -->',newsletter).replace('/* runtime */',() => js);
}
if (require.main === module) {
  fs.writeFileSync(path.join(root,'shared/about-frame.json'), JSON.stringify({html:build()}) + '\n');
}
module.exports = build;
