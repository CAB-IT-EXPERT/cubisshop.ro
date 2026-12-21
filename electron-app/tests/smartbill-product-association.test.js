'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const desktop = fs.readFileSync(path.join(root, 'electron-app', 'renderer', 'js', 'shop-commerce.js'), 'utf8');
const mobile = fs.readFileSync(path.join(root, 'components', 'ShopProductsManager.tsx'), 'utf8');
const api = fs.readFileSync(path.join(root, 'shop-api', 'api.php'), 'utf8');

for (const [name, source] of [['desktop', desktop], ['mobile', mobile]]) {
  assert.match(source, /smartBillAssociationRequested/, `${name}: salvarea trebuie să distingă o asociere solicitată`);
  assert.match(source, /associationPersisted/, `${name}: asocierea trebuie recitită și verificată după salvare`);
  assert.match(source, /Produsul a fost salvat, dar asocierea SmartBill nu a fost confirmată/, `${name}: eșecul asocierii nu trebuie ascuns`);
  assert.match(source, /Așteaptă verificarea SKU-ului în SmartBill înainte de salvare/, `${name}: salvarea nu trebuie să continue cu o verificare incompletă`);
}

assert.match(desktop, /saved \? 'Asociat' : readyToAssociate \? 'Găsit · salvează'/, 'desktop: „Găsit” și „Asociat” trebuie afișate distinct');
assert.doesNotMatch(desktop, /saved \|\| found \? 'linked'/, 'desktop: un SKU doar găsit nu trebuie colorat ca asociat');
assert.match(mobile, /form\.smartbill_link_status === 'linked'.*styles\.smartBillStatusOk/s, 'mobile: verdele trebuie legat de asocierea persistată');
assert.doesNotMatch(mobile, /smartbill_sku === form\.sku \|\| smartBillSkuState === 'verified'\) && styles\.smartBillStatusOk/, 'mobile: simpla verificare nu trebuie colorată ca asociere');
assert.match(desktop, /function isSmartBillProductLinked\(product\)/, 'desktop: lista trebuie să distingă asocierea persistată de tipul stocului');
assert.match(desktop, /stock_mode === 'unlimited'.*smartBillAssociationMark\('Asociat'\)/, 'desktop: stocul nelimitat nu trebuie să ascundă asocierea SmartBill');
assert.match(desktop, /smartbill-association-mark.*smartbill-logo\.png/s, 'desktop: gestiunea asociată trebuie să afișeze marcajul SmartBill');
assert.match(mobile, /productSmartBillRow.*product\.smartbill_warehouse_name/s, 'mobile: cardul produsului trebuie să afișeze gestiunea SmartBill asociată');
assert.match(mobile, /detailSmartBillCard.*Asociere confirmată pentru SKU/s, 'mobile: fișa produsului trebuie să confirme asocierea SmartBill');
assert.match(api, /p\.smartbill_warehouse_name/, 'API: lista produselor trebuie să includă gestiunea SmartBill persistată');
assert.match(api, /p\.smartbill_link_status/, 'API: lista produselor trebuie să includă starea asocierii SmartBill');
assert.match(api, /\$row\['smartbill_stock_quantity'\].*\(float\)/, 'API: lista produselor trebuie să normalizeze stocul SmartBill');

console.log('smartbill_product_association_test: OK');
