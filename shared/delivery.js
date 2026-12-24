const { categoryIconDraft } = require('./catalog');
// Built-in artwork from icon() in website/cubis-storefront.mjs. Never use API text as SVG.
const fields = [
  { key: 'delivery', title: 'Livrare', hint: 'Termenul și costul din metoda de livrare activă',
    glyph: '<path d="M10 17h4V5H2v12h3"></path><path d="M14 9h4l4 4v4h-3"></path><circle cx="7.5" cy="17.5" r="2.5"></circle><circle cx="16.5" cy="17.5" r="2.5"></circle>' },
  { key: 'returns', title: 'Retur', hint: 'Eligibilitatea și costul returului sunt verificate conform politicii magazinului și datelor comenzii.',
    glyph: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path><path d="M3 3v5h5"></path>' },
  { key: 'payment', title: 'Plată', hint: 'Metodele active și sigure sunt afișate la checkout.',
    glyph: '<rect x="5" y="10" width="14" height="11" rx="2"></rect><path d="M8 10V7a4 4 0 0 1 8 0v3"></path>' },
];

function shippingText(methods) {
  const active = methods.find(method => method.is_active !== false);
  if (!active) return 'Opțiunile sunt confirmate la checkout.';
  const price = new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'RON' }).format(active.cost);
  return (active.eta_label || 'Termen confirmat la checkout') + '; cost ' + price + '.';
}

function iconValue(symbol) {
  if (symbol.cleared) return 'none';
  if (symbol.key) return symbol.key;
  // An unchanged upload already lives on the server. Never submit its URL as a file.
  return symbol.uri && !symbol.uri.startsWith('data:') ? null : symbol.uri;
}

function changes(saved, draft) {
  const body = { version: saved.version, titles: {}, icon_changes: {} };
  let dirty = false;
  for (const { key, title } of fields) {
    body[key] = draft[key].trim();
    body.titles[key] = draft.titles[key].trim() || title;
    if (body[key] !== saved[key] || body.titles[key] !== saved.titles[key]) dirty = true;
    const selection = iconValue(draft.icons[key]);
    if (selection !== null && selection !== iconValue(saved.icons[key])) {
      body.icon_changes[key] = selection;
      dirty = true;
    }
  }
  return dirty ? body : null;
}

async function request(base, token, draft) {
  if (draft && !token) throw new Error('Autentifică-te din nou.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const root = base.replace(/\/$/, '');
    const response = await fetch(root + '/delivery-api.php', {
      cache: 'no-store', redirect: 'error', signal: controller.signal,
      ...(draft ? {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
        body: JSON.stringify(draft),
      } : {}),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.version || fields.some(({key}) =>
      typeof data[key] !== 'string' || typeof data.titles?.[key] !== 'string' || !data.icons?.[key])) {
      throw new Error(data?.error || 'Nu am putut sincroniza textele cu magazinul.');
    }
    for (const {key} of fields) {
      const {key: id, file} = data.icons[key];
      const uri = /^[a-f0-9]{32}\.(svg|png|webp)$/.test(file) ? root + '/uploads/delivery/' + file : '';
      data.icons[key] = {
        ...categoryIconDraft(), key: uri && id !== 'upload' ? id : '', uri,
        cleared: id === 'none', color: 'blue',
      };
    }
    return data;
  } catch (error) {
    if (error instanceof TypeError || error.name === 'AbortError') {
      throw new Error('Nu am putut contacta magazinul. Verifică conexiunea și încearcă din nou.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
module.exports = { fields, changes, shippingText, request };
