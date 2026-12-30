import test from 'node:test';
import assert from 'node:assert/strict';
import { compatibleBrands } from '../cubis-compatible-brands.mjs';

const filters = {
  manufacturers: [
    { name:'Sony', logo_url:'sony.webp' }, { name:'SONY' }, { name:'Nikon' },
    { name:'Acme' }, { name:'Acme Photo' }, { name:'Blocat', is_active: false },
  ],
  brands: [{ name:'Sony A7' }, { name:'Insta360' }],
};
test('compatible parts group by model brand, regardless of who made the part', () => {
  const part = { manufacturerName:'Nikon', brands:[{ name:'Sony A7' }, { name:'Sony A9' }, { name:'Insta360 X5' }] };
  const groups = compatibleBrands(filters, [part, { manufacturerName:'Sony', name:'Card universal' }]);
  assert.deepEqual(groups.map(row => row.slug), ['insta360','sony']);
  assert.deepEqual(groups[1].products, [part]);
  assert.equal(groups[1].logo_url, 'sony.webp');
  assert.equal(groups[0].logo_url, '');
});
test('new models, full words and multi-word names are evaluated against the current catalog', () => {
  const products = [
    {name:'Adaptor pentru NIKON D750'}, {categoryName:'Acme Photo R2'},
    {brands:[{name:'SonyX A7'}]}, {brands:[{name:'Blocat 100'}]}, {name:'Husă pentru Acme', brands:[{name:'Sony X'}]}
  ];
  const groups = compatibleBrands(filters, products);
  assert.deepEqual(groups.map(g => g.slug), ['acme-photo', 'nikon', 'sony']);
  assert.equal(groups[2].products[0],products[4]);
  assert.deepEqual(compatibleBrands(filters, []), []);
});
