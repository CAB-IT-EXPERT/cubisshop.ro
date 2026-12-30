const test = require('node:test');
const assert = require('node:assert/strict');
const { productAttributeNames, isManufacturerAttribute, syncManufacturerAttribute } = require('../../shared/catalog.js');
const mobile = require('../../shared/description-editor.json');

test('manufacturer is available before loading custom attributes, with or without diacritics', () => {
  assert.deepEqual(productAttributeNames(), ['Producător']);
  assert.deepEqual(productAttributeNames(['Tensiune', 'PRODUCATOR', 'Producător ', 'Tensiune', 'Model']), ['Producător','Tensiune','Model']);
  assert.ok(isManufacturerAttribute(' producator: '));
  assert.ok(!isManufacturerAttribute('Cod producător'));
});

test('changing manufacturer updates an existing linked value, preserving manual values and other rows', () => {
  const rows = [{key:1,label:'Producător',value:''}, {key:2,label:'Tensiune',value:'12 V'}];
  const initial = syncManufacturerAttribute(rows,'','Acme');
  assert.equal(initial[0].value,'Acme');
  assert.equal(rows[0].value,'');
  const next = syncManufacturerAttribute(initial,'Acme','Cubis');
  assert.equal(next[0].value,'Cubis');
  assert.equal(next[1],rows[1]);
  assert.equal(syncManufacturerAttribute(initial,'Other','Cubis')[0].value,'Acme');
  assert.equal(syncManufacturerAttribute(next,'Cubis','')[0].value,'');
  assert.deepEqual(syncManufacturerAttribute([], '', 'Cubis'), []);
});

test('offline product editor uses the same helpers as desktop and storefront', async () => {
  const {formatDescription, pasteDescription, uniformDescription} = await import('../../website/cubis-description.mjs');
  assert.equal(mobile.source, [formatDescription, pasteDescription, uniformDescription].join('\n').replace(/\r\n/g, '\n'), 'Run node scripts/build-description-editor.mjs');
});
