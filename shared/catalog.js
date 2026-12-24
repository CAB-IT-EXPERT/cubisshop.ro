// The API supplies the complete registries. Keep the same ordering and search on both clients.
const definitions = {
  categories: { title: 'Categorii', noun: 'categorie', edit: 'categoria', example: 'Accesorii foto', hint: 'Organizează produsele pe categorii și subcategorii.', search: 'Nume, descriere sau categorie părinte' },
  brands: { title: 'Compatibilități', noun: 'compatibilitate', edit: 'compatibilitatea', example: 'Canon LP-E8', hint: 'Definește modelele și dispozitivele compatibile cu produsele tale.', search: 'Model, compatibilitate sau site web' },
  manufacturers: { title: 'Producători', noun: 'producător', edit: 'producătorul', example: 'Canon', hint: 'Gestionează logo-urile și site-urile producătorilor.', search: 'Nume producător sau site web' },
};
const sorting = [
  ['default', 'Ordinea din catalog'], ['asc', 'Nume A–Z'], ['desc', 'Nume Z–A'],
  ['recent', 'Adăugate recent'], ['updated', 'Modificate recent'], ['active', 'Active întâi'],
];
const statuses = [['all', 'Toate stările'], ['active', 'Active'], ['hidden', 'Inactive']];
const normalize = text => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const compare = new Intl.Collator('ro', { sensitivity: 'base', numeric: true }).compare;
function indexCatalog(items) {
  const index = new Map(items.map(item => [item.id, item]));
  return items.map(item => {
    const ancestors = [];
    const seen = new Set([item.id]);
    let cursor = item;
    while (cursor.parent_id && !seen.has(cursor.parent_id)) {
      seen.add(cursor.parent_id);
      const parent = index.get(cursor.parent_id);
      if (parent) ancestors.unshift(parent.name);
      else if (cursor.parent_name) ancestors.unshift(cursor.parent_name);
      if (!parent) break;
      cursor = parent;
    }
    const path = ancestors.join(' › ');
    const keywords = normalize([item.name, item.slug, item.description, item.website_url, path].join(' '));
    return { item, path, keywords };
  });
}
function filterCatalog(rows, query, status = 'all', order = 'default') {
  const words = normalize(query).split(' ');
  const results = rows.filter(({item, keywords}) =>
    (status === 'all' || Boolean(item.is_active) === (status === 'active')) && words.every(word => keywords.includes(word)));
  if (order === 'default') return results;
  return results.sort(({item: a}, {item: b}) => {
    const name = compare(a.name, b.name);
    if (order === 'active') return Number(b.is_active) - Number(a.is_active) || name;
    if (order === 'recent' || order === 'updated') {
      const field = order === 'recent' ? 'created_at' : 'updated_at';
      return String(b[field] || '').localeCompare(String(a[field] || '')) || name;
    }
    return order === 'desc' ? -name : name;
  });
}
function deletionNote(childCount) {
  if (!childCount) return 'Această acțiune este permanentă. Poți dezactiva elementul în loc să îl ștergi.';
  return childCount === 1 ? 'Subcategoria directă va deveni categorie principală. Ștergerea este definitivă.'
    : `Cele ${childCount} subcategorii directe vor deveni categorii principale. Ștergerea este definitivă.`;
}
const iconGroups = [
  ['', 'Toate'],
  ['watch', 'Ceasuri'],
  ['photo', 'Foto și video'],
  ['pc', 'PC și laptop'],
  ['power', 'Baterii și încărcare'],
  ['games', 'Console și jocuri'],
  ['scooter', 'Trotinete și piese'],
  ['gear', 'Accesorii'],
  ['shop', 'Magazin'],
  ['general', 'Generale'],
];
const iconMotions = [['none','Statică'], ['float','Plutire'], ['pulse','Puls'], ['swing','Balans']];
// Matches --cs-blue-700 in the storefront.
const iconColors = [
  {id:'black', name:'Negru', hex:'#000000'},
  {id:'blue', name:'Albastru Cubis', hex:'#006ae6'},
];
const homeImageOptions = [['thumbnail','Miniatură'],['icon','Iconiță']];
const menuImageOptions = [...homeImageOptions, ['none','Fără iconiță']];
// Use the form's current files, including unsubmitted uploads and removals.
function homeImageChoice(preference, hasThumbnail, hasIcon) {
  if (hasThumbnail && (!hasIcon || preference === 'thumbnail')) return 'thumbnail';
  return hasIcon ? 'icon' : null;
}
function menuImageChoice(preference, hasThumbnail, hasIcon) {
  if (preference === 'none') return 'none';
  if (preference === 'thumbnail') return hasThumbnail ? 'thumbnail' : 'none';
  if (preference === 'icon') return hasIcon ? 'icon' : 'none';
  return homeImageChoice('icon', hasThumbnail, hasIcon) || 'none';
}
// An explicit removal must not silently switch a legacy menu to the thumbnail.
// Keep any separate choice made in the Mega Menu section.
function menuImagePreference(preference, symbol) {
  return preference ?? (symbol.cleared ? 'none' : null);
}
function menuImageHelp(selected) {
  return selected === 'none' ? 'Se afișează doar denumirea.' : 'Lângă denumirea categoriei.';
}
// The icon pack indexes Romanian topics and the original SVG names. Narrow
// ambiguous topics with those names, preserving paging and group filtering.
const iconQueries = new Map([
  ['truck', 'camion|camioane|camioneta|camionete|duba|dubita|dube|autoutilitara|tir|masina de livrare|masina de transport'],
  ['truck delivery', 'curier|curieri|curierat|livrare prin curier|livrare la domiciliu|expediere|expeditie|transport|transportator'],
  ['truck fast', 'livrare rapida|transport rapid|curier rapid|livrare expres|livrare express|livrare urgenta'],
  ['truck return', 'retur prin curier|retur colet|colet returnat'],
  ['livrare', 'livrari|livrarea|expedieri|livrare gratuita|transport gratuit'],
  ['package livrare', 'colet|colete|coletul|pachet|pachete|pachetul|ambalaj|ambalaje|impachetare'],
  ['box livrare', 'cutie|cutii|cutia|cutie de carton|cutie colet'],
  ['warehouse', 'depozit|depozite|magazie'],
  ['undo', 'retur|retururi|retur simplu|retur gratuit|returnare|returnari|returnarea|returnare produs|retur produs|inapoi|inapoiere|sageata inapoi|anulare'],
  ['rotate ccw', 'rotire|sageata circulara|sageata retur|sageata de retur'],
  ['arrow left', 'sageata stanga|sageata la stanga|spre stanga'],
  ['arrow right', 'sageata dreapta|sageata la dreapta|spre dreapta'],
  ['arrows exchange', 'schimb|schimb produs|inlocuire|schimbare'],
  ['refund', 'rambursare|restituire|returnare bani|bani inapoi|restituire bani|rambursare bani'],
  ['payment', 'plata|plati|metode de plata|modalitati de plata|plata online|plata electronica'],
  ['credit plata', 'card bancar|carduri bancare|card de credit|card de debit|plata cu cardul|plata cu card|cu cardul|card de plata|card credit|card debit|plata card'],
  ['cash plata', 'ramburs|plata ramburs|plata cash|numerar|plata in numerar|plata numerar|plata la livrare|plata la curier|bancnote|bancnota|bani cash'],
  ['money plata', 'bani|suma|preturi|bani gheata'],
  ['wallet', 'portofel|portofele|portofelul|portmoneu|portofel electronic'],
  ['coins', 'moneda|monede|maruntis'],
  ['bank', 'banca|banci|transfer bancar|ordin de plata'],
  ['receipt', 'factura|facturi|bon|bon fiscal|chitanta|chitante'],
  ['lock lacat', 'lacat|lacate|lacatul|incuietoare|incuiat|inchis|securizat|securizata|securitate|plata securizata|plati securizate|plata sigura|plati sigure|plata in siguranta'],
  ['shield', 'scut|scuturi|protectie|siguranta|garantie|garantii'],
  ['cart magazin', 'cos|cosuri|cos de cumparaturi|cos cumparaturi|carucior|carucior de cumparaturi'],
  ['store magazin', 'magazin|magazine|magazin online'],
  ['discount', 'reducere|reduceri|promotie|promotii|oferta|oferte'],
  ['tag pret', 'eticheta|etichete|eticheta pret|eticheta de pret'],
  ['gift', 'cadou|cadouri|dar|cutie cadou'],
  ['headset', 'suport clienti|relatii clienti|asistenta|serviciu clienti|casti cu microfon'],
  ['map pin', 'locatie|locatii|adresa|punct de ridicare'],
  ['mail', 'posta|plic|mesaj email|posta electronica'],
].flatMap(([query, words]) => words.split('|').map(word => [word,query])));

function iconSearchQuery(text, guide = false) {
  const name = normalize(text);
  // Keep the search for SD cards in the category editor.
  if (guide && /^(card|cardul|carduri)$/.test(name)) return 'credit plata';
  return iconQueries.get(name) || text.trim();
}
function iconName(entry) {
  const name = entry.key.split(':')[1] || '';
  if (/^truck-return/.test(name)) return 'Retur prin curier';
  if (/^truck-fast/.test(name)) return 'Livrare rapidă';
  if (/^truck-delivery/.test(name)) return 'Curier';
  if (/^truck/.test(name)) return 'Camion';
  if (/^package/.test(name)) return 'Colet';
  if (/^box(-|$)/.test(name)) return 'Cutie';
  if (/^(undo|arrow-back|rotate-ccw)/.test(name)) return 'Retur';
  if (/refund/.test(name)) return 'Rambursare';
  if (/^wallet/.test(name)) return 'Portofel';
  if (/^(cash|banknote)/.test(name)) return 'Numerar';
  if (/^credit/.test(name)) return 'Card bancar';
  if (/^payment/.test(name)) return 'Plată';
  if (/^unlock/.test(name)) return 'Lacăt deschis';
  if (/^(lock|padlock)/.test(name)) return 'Lacăt';
  if (/^shield/.test(name)) return 'Scut';
  return entry.label;
}
function iconLabel(entry) {
  return iconName(entry) + ' · ' + entry.key.replace(':', ' / ').replace(/-/g, ' ');
}
function categoryIconDraft(category) {
  return {key:category?.icon_key || '', uri:category?.icon_url || '', motion:category?.icon_motion || 'none',
    color:category?.icon_color === 'blue' ? 'blue' : 'black'};
}
function categoryIconChanges(category, draft) {
  const prev = categoryIconDraft(category);
  if (!draft.uri && !draft.key) return prev.uri || prev.key ? {icon_remove:true} : {};
  const data = {};
  if (draft.key && draft.key !== prev.key) data.icon_key = draft.key;
  if (!draft.key && draft.uri.startsWith('data:')) data.icon_base64 = draft.uri;
  if (prev.motion !== draft.motion) data.icon_motion = draft.motion;
  if (draft.key && draft.color && prev.color !== draft.color) data.icon_color = draft.color;
  return data;
}
module.exports = { definitions, sorting, statuses, indexCatalog, filterCatalog, deletionNote,
  iconGroups, iconMotions, iconColors, iconSearchQuery, iconName, iconLabel, categoryIconDraft, categoryIconChanges, homeImageOptions, homeImageChoice, menuImageOptions, menuImageChoice, menuImagePreference, menuImageHelp };
