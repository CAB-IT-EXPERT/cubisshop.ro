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
function catalogSorts(view) {
  const title = view === 'categories' ? 'Părinte' : 'Site web';
  return [...sorting, ['oldest', 'Cele mai vechi'], ['inactive', 'Inactive întâi'],
    ['detail_asc', title + ' A–Z'], ['detail_desc', title + ' Z–A']];
}

// Build branches from IDs, including leaves as context in the parent filter.
// The label is for searching and tooltips only. It never determines the hierarchy.
function categoryFilterGroup(rows, parentsOnly) {
  const nodes = new Map(rows.map(({ item }) => [String(item.id), {
    id: String(item.id), name: item.name, parent: item.parent_id == null ? null : String(item.parent_id), children: [],
  }]));
  const roots = [];
  for (const node of nodes.values()) {
    const parent = nodes.get(node.parent);
    if (parent && parent !== node) parent.children.push(node);
    else roots.push(node);
  }
  const tree = [], seen = new Set();
  const byName = (a, b) => compare(a.name, b.name);
  function visit(node, ancestors, path) {
    if (seen.has(node.id)) return;
    seen.add(node.id);
    const label = path ? path + ' › ' + node.name : node.name;
    const children = node.children.filter(child => !seen.has(child.id)).sort(byName);
    tree.push({ id: node.id, name: node.name, label, ancestors, count: children.length });
    for (const child of children) visit(child, [...ancestors, node.id], label);
  }
  for (const node of roots.sort(byName)) visit(node, [], '');
  // Orphaned cycles must not hang the picker or hide the rest of the catalog.
  for (const node of nodes.values()) if (!seen.has(node.id)) visit(node, [], '');
  return {
    key: parentsOnly ? 'parent_id' : 'category_id',
    label: parentsOnly ? 'Categorie părinte' : 'Categorie',
    options: tree.filter(node => !parentsOnly || node.count).map(node => [node.id, node.label]),
    tree,
  };
}

function initialBranches(tree, selected) {
  const ids = new Set(Array.isArray(selected) ? selected : [selected]);
  const open = partialBranches(tree, ids);
  const first = tree.find(node => ids.has(node.id) && node.count) || (!open.size && tree.find(node => node.count));
  if (first) open.add(first.id);
  return open;
}

// A partial parent is never sent as a match: products can be linked to
// both the leaf and its ancestors. Otherwise an unchecked child would leak back in.
function branchSelection(tree, ids, changedId, checked) {
  const next = new Set(ids);
  const target = tree.find(node => node.id === changedId);
  if (!target) return next;
  for (const node of tree) {
    if (node.id !== changedId && !node.ancestors.includes(changedId)) continue;
    if (checked) next.add(node.id);
    else next.delete(node.id);
  }
  for (const ancestor of [...target.ancestors].reverse()) {
    if (checked && tree.every(node => node.ancestors.at(-1) !== ancestor || next.has(node.id))) next.add(ancestor);
    else next.delete(ancestor);
  }
  return next;
}

function partialBranches(tree, ids) {
  const partial = new Set();
  for (const node of tree) {
    if (ids.has(node.id)) for (const id of node.ancestors) if (!ids.has(id)) partial.add(id);
  }
  return partial;
}

// Track which vertical lines continue past a row, even across nested subtrees.
function branchGuides(rows) {
  const last = new Map(rows.map(node => [node.ancestors.at(-1), node.id]));
  return rows.map(({ancestors, id}) => ancestors.map((parent, level) =>
    last.get(parent) !== (ancestors[level + 1] ?? id)));
}

function visibleBranches(tree, expanded, query) {
  if (!query.trim()) return tree.filter(node => node.ancestors.every(id => expanded.has(id)));
  const matches = new Set(productChoices(tree.map(node => [node.id, node.label]), query).map(([id]) => id));
  for (const node of tree) {
    if (matches.has(node.id)) for (const id of node.ancestors) matches.add(id);
  }
  return tree.filter(node => matches.has(node.id));
}

function catalogFilterGroups(view, rows, selectedDomain = '') {
  const groups = [{ key: 'status', label: 'Stare', options: statuses.slice(1) }];
  const presence = (key, label, withLabel, withoutLabel) =>
    ({ key, label, options: [['yes', withLabel], ['no', withoutLabel]] });
  if (view === 'categories') {
    groups.push(
      { key: 'level', label: 'Tip categorie', options: [['root', 'Principale'], ['child', 'Subcategorii']] },
      categoryFilterGroup(rows, true),
      { key: 'icon', label: 'Iconiță', options: [['library', 'Din bibliotecă'], ['custom', 'Încărcată'], ['none', 'Fără iconiță']] },
      presence('thumbnail', 'Imagine', 'Cu imagine', 'Fără imagine'),
      presence('description', 'Descriere', 'Cu descriere', 'Fără descriere'),
    );
  } else {
    groups.push(presence('website', 'Site web', 'Cu site web', 'Fără site web'));
    if (view === 'manufacturers') groups.push(presence('logo', 'Logo', 'Cu logo', 'Fără logo'));
    const domains = [...new Set(rows.map(row => row.domain).filter(Boolean))].sort(compare);
    // Keep an active filter removable even if an edit has removed the last entry on that domain.
    if (domains.length > 1 || selectedDomain) groups.push({ key: 'domain', label: 'Domeniu web', options: domains.map(value => [value, value]) });
  }
  return groups;
}

const withoutProtocol = value => String(value || '').trim().replace(/^(?:https?:\/\/)?(?:www\.)?/i, '');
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
    const website = withoutProtocol(item.website_url);
    const domain = website.split(/[/?#]/)[0].toLowerCase();
    const name = normalize(item.name);
    const keywords = normalize([item.name, item.slug, item.description, website, path].join(' '));
    // Keep model numbers searchable as LP-E8, LP E8 or LPE8 without joining unrelated fields.
    const compact = [name, normalize(item.slug), normalize(domain), ...ancestors.map(normalize)]
      .map(value => value.replaceAll(' ', '')).filter(Boolean);
    return { item, path, domain, name, keywords, compact };
  });
}
function catalogMatches({ item, domain }, filters) {
  const present = value => String(value || '').trim() ? 'yes' : 'no';
  if (filters.status && filters.status !== 'all' && !!item.is_active !== (filters.status === 'active')) return false;
  if (filters.level && (item.parent_id ? 'child' : 'root') !== filters.level) return false;
  if (filters.parent_id instanceof Set ? !filters.parent_id.has(String(item.id))
    : filters.parent_id && item.parent_id !== filters.parent_id) return false;
  if (filters.icon && (item.icon_key ? 'library' : item.icon_url ? 'custom' : 'none') !== filters.icon) return false;
  if (filters.thumbnail && present(item.thumbnail_url) !== filters.thumbnail) return false;
  if (filters.description && present(item.description) !== filters.description) return false;
  if (filters.website && present(item.website_url) !== filters.website) return false;
  if (filters.logo && present(item.logo_url) !== filters.logo) return false;
  return !filters.domain || filters.domain === domain;
}

function filterCatalog(rows, query = '', filters = {}, order = 'default') {
  if (typeof filters === 'string') filters = { status: filters };
  if (Array.isArray(filters.parent_id)) {
    filters = { ...filters, parent_id: filters.parent_id.length ? new Set(filters.parent_id) : null };
  }
  const term = normalize(withoutProtocol(query));
  if (!term && query.trim()) return [];
  const words = term.split(' ').filter(Boolean);
  const joined = words.join('');
  const results = rows.filter(row => catalogMatches(row, filters) && (!term ||
    words.every(word => row.keywords.includes(word) || row.compact.some(field => field.includes(word))) ||
    row.compact.some(field => field.includes(joined))));
  if (order === 'default') {
    if (!term) return results;
    const rank = ({name, compact}) => name === term || compact[0] === joined ? 0
      : name.startsWith(term) ? 1 : name.includes(term) || compact[0]?.includes(joined) ? 2 : 3;
    return results.sort((a, b) => rank(a) - rank(b));
  }
  return results.sort((left, right) => {
    const a = left.item, b = right.item;
    const name = compare(a.name, b.name);
    if (order === 'active' || order === 'inactive') {
      return (order === 'active' ? 1 : -1) * (Number(b.is_active) - Number(a.is_active)) || name;
    }
    if (order === 'recent' || order === 'updated' || order === 'oldest') {
      const field = order === 'updated' ? 'updated_at' : 'created_at';
      return (order === 'oldest' ? 1 : -1) * String(a[field] || '').localeCompare(String(b[field] || '')) || name;
    }
    if (order === 'detail_asc' || order === 'detail_desc') {
      const x = left.path || left.domain, y = right.path || right.domain;
      if (!x || !y) return Number(!x) - Number(!y) || name;
      return (order === 'detail_desc' ? -1 : 1) * compare(x, y) || name;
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
const iconMotionTriggers = [['auto','Nativ'], ['hover','Hover'], ['both','Ambele']];
const iconMotionTargets = [['navbar','Navbar'], ['mega','Mega Menu'], ['both','Ambele']];
function iconMotionHelp(trigger) {
  if (trigger === 'auto') return 'Pornește automat, o dată la afișarea iconiței.';
  if (trigger === 'hover') return 'Pornește la trecerea cu mouse-ul, la focus sau la atingere.';
  return 'Pornește la afișare și se repetă la interacțiune.';
}
function iconMotionPlacement(target, child, menuSource) {
  const navbar = target !== 'mega' && !child;
  const mega = target !== 'navbar' && menuSource === 'icon';
  if (child && target === 'navbar') return 'În Navbar apar doar categoriile principale. Alege Mega Menu pentru această subcategorie.';
  if (target !== 'navbar' && !mega) return (navbar ? 'Se animă doar în Navbar. ' : '') + 'Pentru Mega Menu, alege „Iconiță” mai jos.';
  if (child) return 'Subcategoria apare doar în Mega Menu, inclusiv în meniul mobil.';
  if (target === 'navbar') return 'Doar în bara de categorii de pe calculator.';
  if (target === 'mega') return 'În meniul extins și în meniul de pe telefon.';
  return 'În bara de categorii, în meniul extins și pe telefon.';
}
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
  if (entry.key.startsWith('shipping:')) return entry.label;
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
    trigger:iconMotionTriggers.find(([key]) => key === category?.icon_motion_trigger)?.[0] || 'both',
    target:iconMotionTargets.find(([key]) => key === category?.icon_motion_target)?.[0] || 'both',
    color:category?.icon_color === 'blue' ? 'blue' : 'black'};
}
function iconMotionSaveError(existing, changes) {
  if (!existing) return '';
  const unsupported = ['icon_motion_trigger','icon_motion_target'].some(field => changes[field] && !(field in existing));
  return unsupported ? 'Pentru a salva când și unde pornește animația, actualizează API-ul magazinului.' : '';
}
function categoryIconChanges(category, draft) {
  const prev = categoryIconDraft(category);
  if (!draft.uri && !draft.key) return prev.uri || prev.key ? {icon_remove:true} : {};
  const data = {};
  if (draft.key && draft.key !== prev.key) data.icon_key = draft.key;
  if (!draft.key && draft.uri.startsWith('data:')) data.icon_base64 = draft.uri;
  if (prev.motion !== draft.motion) data.icon_motion = draft.motion;
  if (draft.trigger && draft.trigger !== prev.trigger) data.icon_motion_trigger = draft.trigger;
  if (draft.target && draft.target !== prev.target) data.icon_motion_target = draft.target;
  if (draft.key && draft.color && prev.color !== draft.color) data.icon_color = draft.color;
  return data;
}
// The product list is paged by the API. These are control labels and values only.
const productSorts = [
  ['default', 'Ordine implicită'], ['updated', 'Modificate recent'], ['created', 'Cele mai noi'],
  ['name_asc', 'Nume A–Z'], ['name_desc', 'Nume Z–A'],
  ['price_asc', 'Preț crescător'], ['price_desc', 'Preț descrescător'],
  ['stock_asc', 'Stoc crescător'], ['stock_desc', 'Stoc descrescător'],
];
function productFilterGroups({ categories, brands, manufacturers, sources }) {
  const entries = items => (items || []).map(item => [String(item.id), item.name]);
  return [
    { key: 'status', label: 'Stare', options: [['active', 'Active'], ['inactive', 'Inactive']] },
    { key: 'stock', label: 'Stoc online', options: [
      ['available', 'În stoc'], ['low', 'Stoc redus'], ['out', 'Stoc epuizat'], ['unlimited', 'Stoc nelimitat'],
    ] },
    categoryFilterGroup(indexCatalog(categories || []), false),
    { key: 'manufacturer_id', label: 'Producător', options: entries(manufacturers) },
    { key: 'brand_id', label: 'Compatibilitate', options: entries(brands) },
    { key: 'source_id', label: 'Sursă', options: [...entries(sources), ['__unassigned', 'Fără sursă asociată']] },
    { key: 'smartbill', label: 'SmartBill', options: [['linked', 'Asociate'], ['unlinked', 'Neasociate']] },
    { key: 'featured', label: 'Recomandări', options: [['yes', 'Recomandate'], ['no', 'Nerecomandate']] },
  ];
}
function productFilterLabel(group, filters, compact = false) {
  const id = filters[group.key];
  if (Array.isArray(id)) {
    if (!id.length) return 'Toate';
    const ids = new Set(id);
    const matches = group.tree?.filter(node => ids.has(node.id)) || [];
    if (!matches.length) return 'Indisponibil';
    if (!compact) return matches.map(node => node.label).join(', ');
    return matches.length === 1 ? matches[0].name : matches.length + ' categorii';
  }
  if (!id) return 'Toate';
  const name = group.options.find(item => item[0] === id)?.[1] || 'Indisponibil';
  return compact && group.tree ? group.tree.find(node => node.id === id)?.name || name : name;
}
const manufacturerAttribute = 'Producător';
function isManufacturerAttribute(label) {
  return normalize(label) === 'producator';
}
function productAttributeNames(names) {
  const others = Array.isArray(names) ? names.filter(name => typeof name === 'string' && name.trim() && !isManufacturerAttribute(name)) : [];
  return [manufacturerAttribute, ...new Set(others)];
}
// The product form can ask for specifications before the manufacturer is selected.
// Follow a changed selection only if the existing value wasn't customized.
function syncManufacturerAttribute(rows, previous, next) {
  return rows.map(row => {
    if (!isManufacturerAttribute(row.label)) return row;
    const value = (row.value || '').trim();
    if (value && value !== previous) return row;
    return { ...row, value: next || '' };
  });
}
function productChoices(options, query) {
  const words = normalize(withoutProtocol(query)).split(' ').filter(Boolean);
  if (!words.length) return options;
  const joined = words.join('');
  return options.filter(([, label]) => {
    const text = normalize(label);
    const compact = text.replaceAll(' ', '');
    return compact.includes(joined) || words.every(word => text.includes(word) || compact.includes(word));
  });
}
module.exports = { definitions, sorting, statuses, catalogSorts, catalogFilterGroups, indexCatalog, filterCatalog, deletionNote,
  productSorts, productFilterGroups, productFilterLabel, productChoices, productAttributeNames, isManufacturerAttribute, syncManufacturerAttribute,
  initialBranches, visibleBranches, branchSelection, partialBranches, branchGuides,
  iconGroups, iconMotions, iconMotionTriggers, iconMotionTargets, iconMotionHelp, iconMotionPlacement, iconMotionSaveError,
  iconColors, iconSearchQuery, iconName, iconLabel, categoryIconDraft, categoryIconChanges, homeImageOptions, homeImageChoice, menuImageOptions, menuImageChoice, menuImagePreference, menuImageHelp };
