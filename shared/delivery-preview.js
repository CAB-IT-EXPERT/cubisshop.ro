const { fields } = require('./delivery');
const fonts = require('./delivery-fonts.json');

// Widths of the product panel itself, excluding the page margins.
const widths = { phone: 362, desktop: 1296 };
const chevron = '<svg class="cs-icon" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>';
const star = '<path d="m12 2.8 2.8 5.7 6.3.9-4.6 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2-4.6-4.4 6.3-.9L12 2.8Z"/>';
const truck = fields.find(field => field.key === 'delivery').glyph;

function previewData(draft, shipping, desktop) {
  const cards = fields.map(({ key, title, hint }) => {
    const symbol = draft.icons[key];
    return {
      title: draft.titles[key].trim() || title,
      text: draft[key].trim() || (key === 'delivery' && shipping) || hint,
      hidden: !!symbol.cleared,
      blue: !!symbol.key,
      image: symbol.svg ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(symbol.svg) : symbol.uri,
    };
  });
  return { source: 'delivery-editor', desktop, cards };
}

// An isolated copy of the public product tab. Keep the tab bar and card metrics in
// sync with cubis-storefront.css. Only built-in paths enter the HTML. Drafts are
// sent as data, never inserted into script or markup, and never sent to the shop.
const html = `<!doctype html>
<html lang="ro"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https://cubisshop.ro; font-src data:">
<style>
${fonts.style}
* { box-sizing:border-box }
html, body { margin:0; overflow:hidden; background:white; -webkit-text-size-adjust:100%; text-size-adjust:100% }
body { color:#08265b; font:15px/1.5 Manrope,Arial,sans-serif }
main { position:relative; margin-inline:auto; transform-origin:top left }
.cs-icon { width:24px; height:24px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round }
.cs-product-tabs { display:flex; overflow:hidden; border-bottom:1px solid #dce7f4; border-radius:8px 8px 0 0; background:#f8fbff }
.cs-product-tabs button { font:700 12px/1.5 Manrope,Arial,sans-serif; min-width:140px; min-height:52px; padding:10px 20px; border:0; border-bottom:3px solid transparent; color:#3f5878; background:transparent }
.cs-product-tabs button:last-child { color:#006ae6; border-bottom-color:#0786f8 }
.cs-product-tabs-back, .cs-product-tabs-more, .cs-product-tabs .cs-icon { display:none }
.phone { font-size:14px; border:1px solid #dce7f4; border-radius:16px; overflow:hidden }
.phone .tab-bar { display:grid; grid-template-columns:34px minmax(0,1fr) 34px; background:#fafcff; border-bottom:1px solid #dce7f4 }
.phone .cs-product-tabs { background:transparent; border:0; border-radius:0 }
.phone .cs-product-tabs button:nth-child(-n+3) { display:none }
.phone .cs-product-tabs button {
  display:flex; flex:0 0 50%; min-width:0; min-height:58px; flex-direction:column;
  justify-content:center; align-items:center; padding:8px 4px; gap:4px; border:0;
  font-weight:750; letter-spacing:-.015em; white-space:nowrap; color:#475f80;
}
.phone .cs-product-tabs button .cs-icon { display:block; width:18px; height:18px; color:#607da1 }
.phone .cs-product-tabs button:last-child {
  color:#005fc8; background:linear-gradient(0deg,#e9f4ff,#f3f9ff); box-shadow:inset 0 -3px #087ff5;
}
.phone .cs-product-tabs button:last-child .cs-icon { color:#0077ec; transform:scale(1.09) }
.phone .cs-product-tabs-back, .phone .cs-product-tabs-more { display:grid; place-items:center }
.phone .cs-product-tabs-back { color:#016adb; border-right:1px solid #dce7f4 }
.phone .cs-product-tabs-more { color:#9eb4ca; border-left:1px solid #dce7f4 }
.phone .cs-product-tabs-back .cs-icon, .phone .cs-product-tabs-more .cs-icon { width:18px; height:18px; stroke-width:2.2 }
.phone .cs-product-tabs-back .cs-icon { transform:rotate(180deg) }
.cs-delivery-details { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px; padding:16px }
.phone .cs-delivery-details { grid-template-columns:1fr; gap:7px; padding:10px }
article { display:flex; gap:10px; padding:10px 14px; border:1px solid #dce7f4; border-radius:8px; overflow-wrap:anywhere }
article .cs-icon { display:block; width:21px; height:21px; flex:0 0 21px; color:#006ae6; object-fit:contain }
article img.blue { filter:url(#blue) }
article h3 { margin:0; font-size:15px; line-height:1.4 }
article p { margin:2px 0 0; color:#516989; font-size:14px; line-height:1.4; white-space:pre-line }
.phone article { padding:8px 11px }
.phone article h3 { font-size:14px }
.phone article p { font-size:13px }
[hidden] { display:none!important }
</style></head>
<body><main>
<svg width="0" height="0" style="position:absolute"><defs><filter id="blue" color-interpolation-filters="sRGB">
<feFlood flood-color="#006ae6"/><feComposite in2="SourceAlpha" operator="in"/></filter></defs></svg>
<div class="tab-bar" aria-hidden="true">
  <span class="cs-product-tabs-back">${chevron}</span>
  <div class="cs-product-tabs">
    <button tabindex="-1">Descriere</button>
    <button tabindex="-1">Specificații</button>
    <button tabindex="-1">Compatibilitate</button>
    <button tabindex="-1"><svg class="cs-icon" viewBox="0 0 24 24">${star}</svg>Recenzii</button>
    <button tabindex="-1"><svg class="cs-icon" viewBox="0 0 24 24">${truck}</svg>Livrare și retur</button>
  </div>
  <span class="cs-product-tabs-more">${chevron}</span>
</div>
<div class="cs-delivery-details">${fields.map(({ glyph }) =>
  '<article><svg class="cs-icon" viewBox="0 0 24 24">' + glyph + '</svg><img class="cs-icon" alt="" hidden><div><h3></h3><p></p></div></article>').join('')}</div>
</main><script>
const sheet = document.querySelector('main');
const cards = Array.from(document.querySelectorAll('article'));
let lastHeight = 0;
function measure() {
  const scale = Math.min(1, innerWidth / sheet.offsetWidth);
  sheet.style.transform = 'scale(' + scale + ')';
  const height = Math.ceil(sheet.getBoundingClientRect().height);
  if (!height || lastHeight === height) return;
  lastHeight = height;
  const data = { source:'delivery-height', height };
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(data));
  else parent.postMessage(data, '*');
}
function receive(event) {
  if (parent !== window && event.source !== parent) return;
  const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
  if (data?.source !== 'delivery-editor') return;
  sheet.classList.toggle('phone', !data.desktop);
  sheet.style.width = (data.desktop ? ${widths.desktop} : ${widths.phone}) + 'px';
  cards.forEach((card, i) => {
    const item = data.cards[i];
    card.querySelector('h3').textContent = item.title;
    card.querySelector('p').textContent = item.text;
    const image = card.querySelector('img');
    const icon = card.querySelector('svg');
    icon.toggleAttribute('hidden', item.hidden || !!item.image);
    image.hidden = item.hidden || !item.image;
    image.classList.toggle('blue', item.blue);
    if (item.image && image.getAttribute('src') !== item.image) image.src = item.image;
    if (!item.image) image.removeAttribute('src');
  });
  measure();
}
window.addEventListener('message', receive);
document.addEventListener('message', receive);
window.addEventListener('resize', measure);
new ResizeObserver(measure).observe(sheet);
document.fonts.ready.then(measure);
</script></body></html>`;

module.exports = { html, widths, previewData };
