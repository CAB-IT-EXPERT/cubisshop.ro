const test = require('node:test');
const assert = require('node:assert/strict');
const { indexCatalog, filterCatalog, deletionNote } = require('../../shared/catalog');

const data = [
  { id: '1', name: 'Cămăși', is_active: true, created_at: '2026-04-10' },
  { id: '2', parent_id: '1', name: 'Model 10', is_active: false, description: 'Roșu', updated_at: '2026-04-15' },
  { id: '3', parent_id: '2', name: 'Model 2', is_active: true, website_url: 'https://shop.example.ro' },
];
const rows = indexCatalog(data);
const ids = (...args) => filterCatalog(rows, ...args).map(row => row.item.id);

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
});

test('Confirmarea ștergerii explică efectul asupra subcategoriilor', () => {
  assert.match(deletionNote(0), /dezactiva/);
  assert.match(deletionNote(1), /va deveni/);
  assert.match(deletionNote(2), /2 subcategorii/);
});
