const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const compliance = import('../cubis-compliance.mjs');
const guarantees = import('../cubis-guarantee-data.mjs');

test('Product compliance overrides the store per field, without persisting inherited values', async () => {
  const { withDefaults, prepare } = await compliance;
  const item = { manufacturer_email: 'produs@example.org', manufacturer_address: ' ', safety_documents: [] };
  const globals = prepare({ product_model: 'ignore', manufacturer_email: 'contact@example.org',
    manufacturer_address: 'Adresă comună', safety_documents: 'https://example.org/doc.pdf' }, false);
  assert.equal('product_model' in globals, false);
  const view = withDefaults(item, globals);
  assert.equal(view.manufacturer_email, item.manufacturer_email);
  assert.equal(view.manufacturer_address, globals.manufacturer_address);
  assert.deepEqual(view.safety_documents, ['https://example.org/doc.pdf']);
  assert.equal(prepare(item, true).manufacturer_address, '');
  assert.equal(prepare(item, true).safety_documents, '');
  assert.equal(withDefaults(item, { manufacturer_address: 'Adresă nouă' }).manufacturer_address, 'Adresă nouă');
});

test('Documents use distinct public web links and invalid settings are rejected', async () => {
  const { prepare } = await compliance;
  const { documentLinks } = await guarantees;
  const url = 'https://example.org/ghid.pdf';
  const invalid = ['data:,bad', 'javascript:print()', 'https://user@example.com/doc', 'https://', '/private'];
  assert.deepEqual(documentLinks([null, url, ...invalid, url]), [url]);
  for (const link of invalid) assert.throws(() => prepare({ safety_documents: link }, false));
  assert.throws(() => prepare({ manufacturer_email: 'invalid' }, true));
  assert.throws(() => prepare({ product_model: 'x'.repeat(181) }, true));
  assert.equal(prepare({ compliance_documents: [url, url] }, true).compliance_documents, url);
});

test('Unverified commercial terms never generate a GARAN label, even when SKUs match', async () => {
  const { garanFor, legalWarrantyMonths } = await guarantees;
  const product = { apiId: 'product', sku: 'CS-1', variantId: 'one', commercial_warranty_months: 36 };
  const verified = { productId: 'product', variantId: 'one', brand: 'Brand', model: 'Model',
    free: true, entireProduct: true, months: 36, image: '/assets/garan/model.png' };
  assert.equal(garanFor(product, []), null);
  assert.equal(garanFor(product, [verified]), verified);
  for (const change of [{ productId: 'other' }, { variantId: 'two' }, { free: false }, { entireProduct: false },
    { brand: ' ' }, { model: '' }, { months: 24 }, { image: 'https://other.example/file.svg' }]) {
    assert.equal(garanFor(product, [{ ...verified, ...change }]), null);
  }
  for (const months of [24, 25]) {
    assert.equal(garanFor({ ...product, commercial_warranty_months: months }, [{ ...verified, months }]), null);
  }
  assert.equal(legalWarrantyMonths({ legal_warranty_months: '24' }), 24);
  for (const months of [undefined, 12, 121]) assert.equal(legalWarrantyMonths({ legal_warranty_months: months }), 0);
});

test('Keep the original Romanian Commission notice on product pages and at checkout without duplicating it below the catalog', () => {
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'magazin.html'), 'utf8'), /data-legal-notice/);
  for (const file of ['produs.html', 'checkout.html']) {
    assert.match(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), /data-legal-notice/);
  }
  const hashes = {
    pdf: '4da63af3fa0a6c483b06e6051716cad44c95f35390147e6f0292255ed2a962c6',
    png: '51d641e25d29a9cd4d087a6540d474ade46fd52b2e38f1ac65befb1108caa032',
  };
  for (const [ext, hash] of Object.entries(hashes)) {
    const data = fs.readFileSync(path.join(__dirname, '..', 'assets', 'garantie-legala-ue-ro.' + ext));
    assert.equal(createHash('sha256').update(data).digest('hex'), hash);
  }
});
