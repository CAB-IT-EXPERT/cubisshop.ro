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
function iconLabel(entry) {
  return entry.label + ' · ' + entry.key.replace(':', ' / ').replace(/-/g, ' ');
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
  iconGroups, iconMotions, iconColors, iconLabel, categoryIconDraft, categoryIconChanges, homeImageOptions, homeImageChoice, menuImageOptions, menuImageChoice, menuImagePreference, menuImageHelp };
