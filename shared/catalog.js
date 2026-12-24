// The API supplies the complete registries. Keep the same ordering and search on both clients.
const definitions = {
  categories: { title: 'Categorii', noun: 'categorie', edit: 'categoria', example: 'Accesorii foto', hint: 'Organizează produsele pe categorii și subcategorii.', search: 'Nume, descriere sau categorie părinte' },
  brands: { title: 'Compatibilități', noun: 'compatibilitate', edit: 'compatibilitatea', example: 'Canon LP-E8', hint: 'Definește modelele și dispozitivele compatibile cu produsele tale.', search: 'Model, compatibilitate sau site web' },
  manufacturers: { title: 'Producători', noun: 'producător', edit: 'producătorul', example: 'Canon', hint: 'Gestionează producătorii și site-urile lor oficiale.', search: 'Nume producător sau site web' },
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
module.exports = { definitions, sorting, statuses, indexCatalog, filterCatalog, deletionNote };
