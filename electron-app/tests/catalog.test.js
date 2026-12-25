const test = require('node:test');
const assert = require('node:assert/strict');
const {
  indexCatalog, filterCatalog, deletionNote, productFilterGroups, productChoices, productFilterLabel, productSorts,
  catalogFilterGroups, catalogSorts, initialBranches, visibleBranches, branchSelection, partialBranches, branchGuides,
} = require('../../shared/catalog');

const data = [
  { id: '1', name: 'Cămăși', is_active: true, created_at: '2026-04-10' },
  { id: '2', parent_id: '1', name: 'Model 10', is_active: false, description: 'Roșu', updated_at: '2026-04-15' },
  { id: '3', parent_id: '2', name: 'Model 2', is_active: true, website_url: 'https://shop.example.ro' },
];
const rows = indexCatalog(data);
const ids = (...args) => filterCatalog(rows, ...args).map(row => row.item.id);

const nested = [
  { id: 'root', name: 'Foto' },
  { id: 'bat', name: 'Acumulatori', parent_id: 'root' },
  { id: 'a', name: 'Canon', parent_id: 'bat' },
  { id: 'b', name: 'Sony', parent_id: 'bat' },
  { id: 'c', name: 'Încărcătoare', parent_id: 'root' },
  { id: 'other', name: 'Video' },
];
const indexed = indexCatalog(nested);
const parent = catalogFilterGroups('categories', indexed).find(g => g.key === 'parent_id');
const tree = parent.tree;

test('Același arbore păstrează traseul rezultatului și trasează doar ramurile vizibile', () => {
  const product = productFilterGroups({ categories: nested }).find(g => g.key === 'category_id');
  assert.deepEqual(tree, product.tree);
  assert.deepEqual(visibleBranches(tree, initialBranches(tree), '').map(n => n.id), ['root', 'bat', 'c', 'other']);
  const results = visibleBranches(tree, new Set(), 'incarcatoare');
  assert.deepEqual(results.map(n => n.id), ['root', 'c']);
  assert.deepEqual(branchGuides(results), [[], [false]]);
  assert.deepEqual(branchGuides(tree), [[], [true], [true, true], [true, false], [false], []]);
  assert.equal(productFilterLabel(product, { category_id: ['b'] }), 'Foto › Acumulatori › Sony');
  assert.equal(productFilterLabel(parent, { parent_id: ['b', 'c'] }, true), '2 categorii');
});

test('Bifarea se propagă inclusiv copiilor ascunși, debifarea marchează părinții parțial', () => {
  const original = new Set(['other']);
  const checked = branchSelection(tree, original, 'root', true);
  assert.deepEqual(checked, new Set(nested.map(item => item.id)));
  assert.deepEqual(original, new Set(['other']));
  const partial = branchSelection(tree, checked, 'a', false);
  assert.deepEqual(partial, new Set(['b', 'c', 'other']));
  assert.deepEqual(partialBranches(tree, partial), new Set(['root', 'bat']));
  assert.deepEqual(initialBranches(tree, [...partial]), new Set(['root', 'bat']));
  const matches = filterCatalog(indexed, '', { parent_id: [...partial], level: 'child' });
  assert.deepEqual(matches.map(r => r.item.id), ['b', 'c']);
  assert.deepEqual(branchSelection(tree, partial, 'a', true), checked);
  assert.deepEqual(branchSelection(tree, partial, 'root', false), original);
  assert.equal(filterCatalog(indexed, '', { parent_id: [] }).length, nested.length);
});

test('Filtrele produselor includ ierarhia, inclusiv categoriile inactive, și pot fi căutate fără diacritice', () => {
  const groups = productFilterGroups({ categories: data, sources: [{ id: 's1', name: 'Sursa 1' }] });
  assert.equal(new Set(groups.map(g => g.key)).size, 8);
  assert.equal(new Set(productSorts.map(([id]) => id)).size, 9);
  const category = groups.find(g => g.key === 'category_id');
  const selected = { category_id: '3' };
  assert.deepEqual(productChoices(category.options, 'Model 2 CAMASI'), [['3', 'Cămăși › Model 10 › Model 2']]);
  assert.equal(productFilterLabel(category, selected, true), 'Model 2');
  assert.equal(productFilterLabel(category, {}), 'Toate');
  assert.equal(productFilterLabel(category, selected), 'Cămăși › Model 10 › Model 2');
  assert.equal(productFilterLabel(groups.find(g => g.key === 'source_id'), { source_id: '__unassigned' }), 'Fără sursă asociată');
});

test('Căutarea include strămoși, descriere și domeniu, ignorând diacriticele', () => {
  assert.deepEqual(ids(' ROSU   camasi '), ['2']);
  assert.deepEqual(ids('camasi model-10 example.ro'), ['3']);
  assert.deepEqual(ids('model', 'hidden'), ['2']);
  assert.deepEqual(ids('model', 'active'), ['3']);
  assert.deepEqual(ids('inexistent'), []);
});

test('Sortarea păstrează ordinea inițială și compară numeric modelele', () => {
  assert.deepEqual(ids('', 'all', 'asc'), ['1','3','2']);
  assert.deepEqual(ids('', 'all', 'desc'), ['2','3','1']);
  assert.deepEqual(ids('', 'all', 'active'), ['1','3','2']);
  assert.equal(ids('', 'all', 'recent')[0], '1');
  assert.equal(ids('', 'all', 'updated')[0], '2');
  assert.deepEqual(ids(''), ['1','2','3']);
});

test('O referință circulară nu blochează catalogul', () => {
  const cyclic = indexCatalog([{...data[0], parent_id:'2'},data[1]]);
  assert.equal(cyclic[0].path, 'Model 10');
  assert.equal(cyclic[1].path, 'Cămăși');
  const group = catalogFilterGroups('categories', cyclic).find(g => g.key === 'parent_id');
  assert.deepEqual(group.tree.map(n => n.id), ['1', '2']);
  assert.deepEqual(branchSelection(group.tree, new Set(), '1', true), new Set(['1', '2']));
});

test('Filtrele de categorii se combină cu textul și disting părintele direct și tipul de iconiță', () => {
  const categories = indexCatalog([
    data[0], { ...data[1], icon_key: 'camera', icon_url: 'camera.svg', thumbnail_url: 'image.png' },
    { ...data[2], icon_url: 'uploaded.svg', description: '   ' },
  ]);
  const group = catalogFilterGroups('categories', categories).find(item => item.key === 'parent_id');
  assert.deepEqual(group.options, [['1', 'Cămăși'], ['2', 'Cămăși › Model 10']]);
  const matching = (filters, query = '') => filterCatalog(categories, query, filters).map(row => row.item.id);
  assert.deepEqual(matching({ level: 'root', icon: 'none' }), ['1']);
  assert.deepEqual(matching({ level: 'child', parent_id: '1', status: 'hidden', icon: 'library',
    thumbnail: 'yes', description: 'yes' }, 'rosu camasi'), ['2']);
  assert.deepEqual(matching({ thumbnail: 'no', description: 'no', icon: 'custom' }), ['3']);
  assert.deepEqual(matching({ level: 'root', parent_id: '2' }), []);
});

test('Compatibilități și producători: număr de model, relevanță, domeniu și logo', () => {
  const entries = indexCatalog([
    { id: 'a', name: 'Canon LP-E8', website_url: 'https://www.Canon.ro/support', logo_url: 'canon.png', is_active: true },
    { id: 'b', name: 'LP E8', website_url: 'http://canon.ro/', is_active: false },
    { id: 'c', name: 'Canon EOS', website_url: '  ', is_active: true },
    { id: 'd', name: 'Nikon', website_url: 'https://nikon.ro', is_active: true },
  ]);
  const matches = (q, filters = {}, sort) => filterCatalog(entries, q, filters, sort).map(row => row.item.id);
  for (const q of ['LPE8', 'lp e8', 'LP-E8']) assert.deepEqual(matches(q), ['b', 'a']);
  assert.deepEqual(productChoices([['a','Canon LP-E8'], ['c','Canon EOS']], 'lpe8 canon'), [['a','Canon LP-E8']]);
  assert.ok(catalogFilterGroups('brands', [], 'canon.ro').some(group => group.key === 'domain'));
  assert.deepEqual(matches('lpe8', {}, 'asc'), ['a', 'b']);
  assert.deepEqual(matches('www.canon.ro', { website: 'yes', logo: 'no', status: 'hidden' }), ['b']);
  assert.deepEqual(matches('canon', { website: 'no' }), ['c']);
  assert.deepEqual(matches('', { logo: 'yes', domain: 'canon.ro' }), ['a']);
  assert.deepEqual(matches('', {}, 'detail_desc'), ['d', 'a', 'b', 'c']);
  assert.equal(matches('', {}, 'inactive')[0], 'b');
  assert.deepEqual(catalogFilterGroups('brands', entries).map(g => g.key), ['status', 'website', 'domain']);
  assert.deepEqual(catalogFilterGroups('manufacturers', entries).find(g => g.key === 'domain').options,
    [['canon.ro', 'canon.ro'], ['nikon.ro', 'nikon.ro']]);
  assert.deepEqual(entries.map(row => row.item.id), ['a', 'b', 'c', 'd']);
});

test('Sortarea și filtrele se aplică pe lista completă înaintea paginării', () => {
  const entries = indexCatalog(Array.from({ length: 87 }, (_, index) => ({
    id: String(index), name: 'Model ' + index, is_active: index % 2 === 0,
    created_at: String(1000 + index), updated_at: String(2000 - index),
  })));
  for (const [order] of catalogSorts('brands')) {
    const list = filterCatalog(entries, 'model', { status: 'active' }, order);
    assert.equal(new Set(list.map(row => row.item.id)).size, 44);
    assert.deepEqual(list, filterCatalog(entries, 'model', { status: 'active' }, order));
  }
  assert.equal(filterCatalog(entries, 'model', {}, 'oldest')[0].item.id, '0');
  assert.equal(filterCatalog(entries, 'model', { status: 'active' }, 'desc')[0].item.id, '86');
});

test('Confirmarea ștergerii explică efectul asupra subcategoriilor', () => {
  assert.match(deletionNote(0), /dezactiva/);
  assert.match(deletionNote(1), /va deveni/);
  assert.match(deletionNote(2), /2 subcategorii/);
});
