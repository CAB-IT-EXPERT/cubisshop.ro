const assert = require('node:assert/strict');
const { test } = require('node:test');
const rows = [
  { sku: 'CS-12', name: 'Încărcător dublu LP-E8', slug: 'incarcator', product_model: 'X5', manufacturer_name: 'Batmax', brandNames: ['Canon EOS 600D'], variants: [{sku: 'KIT-95'}], ean:'59595959' },
  { sku: 'CS-12-2', name: 'Cadru de protecție Insta360 X50', short_description: 'Aluminiu', categoryName: 'Canon', meta_title: 'Batmax' },
  { sku: 'CS-87', name: 'Cablu KuKirin G2' },
];
const queries = {
  'incarc batmax': ['CS-12'], 'incarcator pentru canon 600d': ['CS-12'],
  'LP E8': ['CS-12'], 'x5': ['CS-12'], 'kit 95': ['CS-12'], 'CS-12': ['CS-12'],
  'Insta 360 X50': ['CS-12-2'], 'aluminiu': ['CS-12-2'], 'cadru pro': [],
  'Canon': ['CS-12'], 'KuKirin G3': [], 'Kukirin G 2': ['CS-87'],
  'https://www.cubisshop.ro/magazin/produs/incarcator/?utm_source=test#x': ['CS-12'],
  'https://example.org/magazin/produs/incarcator/': [], 'CS-13': [], '59595959': [],
  'canon telefon': [], 'pentru': [], '%%%': [], 'X51': []
};
test('Storefront and inventory search', async () => {
  const {searchProducts} = await import('../cubis-product-search.mjs');
  for (const [q, expected] of Object.entries(queries)) {
    assert.deepEqual(searchProducts(rows, q).map(p => p.sku), expected, q);
  }
  assert.equal(searchProducts(rows, '59595959', true)[0], rows[0]);
});

test('Storefront corrects spelling only when there are no direct results', async () => {
  const {searchProducts} = await import('../cubis-product-search.mjs');
  for (const q of ['Incarcator eso', 'Încărcător oes', 'incarcatorr eos', 'incarctor eos',
    'incarcaotr Canon', 'incarcatir eso', 'canon batamx']) {
    assert.deepEqual(searchProducts(rows, q), [rows[0]], q);
  }
  const other = {name:'Încărcător ESO', sku:'AC-22'};
  assert.deepEqual(searchProducts([...rows, other], 'incarcator eso'), [other]);
  assert.deepEqual(searchProducts(rows, 'incarcator eso', true), []);
  for (const q of ['esx', 'incarcator E0S', 'LP-E9', 'kit 96', 'cs-13', 'Insta360 x51', 'G3', 'pro', 'incarcator Nikon']) {
    assert.deepEqual(searchProducts(rows, q), [], q);
  }
});
