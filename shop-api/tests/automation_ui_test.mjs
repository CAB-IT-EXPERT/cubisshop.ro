// Optional real-browser checks against the disposable server and database.
// Set CUBIS_TEST_BROWSER=1 with Playwright and Chrome installed.
import {createRequire} from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const keys=require('../../shared/automation-keys.js');
const root=fileURLToPath(new URL('../../',import.meta.url));
const appRoot = path.join(root,'website');
export async function storefront(base, product){
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--renderer-process-limit=2']});
 const origin = new URL(base).origin;
 assert.equal(new URL(base).hostname,'127.0.0.1');
 try {
 for(const [w,h,type] of [[1440,920,'desktop'],[390,844,'mobil']]){
 const p=await b.newPage({viewport:{width:w,height:h},hasTouch:type==='mobil',locale:'ro-RO',reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[];p.setDefaultTimeout(5000);p.on('pageerror',err=>errors.push(err.message));
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin)return r.abort();
  if(u.pathname.startsWith('/shop-api/uploads/products/'))return r.continue();
  if(u.pathname==='/shop-api/api-v2.php'){
    const act=u.searchParams.get('action');
    if(act==='publicProduct')return r.continue();
    if(act==='publicProductsPage')return r.fulfill({json:{p:[product],total:1}});
    if(act==='publicCatalogFilters')return r.fulfill({json:{categories:[],brands:[],manufacturers:[]}});
    if(act==='publicShopConfig')return r.fulfill({json:{payments:{},shipping_methods:[],company:{}}});
    return r.fulfill({json:[]});
  }
  const rel=decodeURIComponent(u.pathname.slice(1));
  const file=path.resolve(appRoot,rel);
  if(!file.startsWith(appRoot+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.abort();
  return r.fulfill({path:file,...(file.endsWith('.mjs')?{contentType:'text/javascript'}:{})});
 });
 await p.goto(origin+'/produs.html?id='+encodeURIComponent(product.id),{waitUntil:'domcontentloaded'});
 try {
 await p.locator('.cs-variant-option').first().waitFor();
 await p.locator('[data-cookie-choice=reject]').click();
 for(const i of [1,2,0,1]){
  const option=product.variants[i];
  const button=p.locator('.cs-variant-option').nth(i);
  if(type==='mobil')await button.tap();else await button.click();
  const expected=option.image_ids.map(id=>product.images.find(img=>img.id===id).url);
  await p.waitForFunction(url=>{const el=document.querySelector('[data-product-image]');return el?.src===url&&el.complete&&el.naturalWidth>0},option.image_url);
  assert.equal(await button.getAttribute('aria-pressed'),'true');
  assert.equal(await button.locator('img').getAttribute('src'),option.image_url);
  assert.deepEqual(await p.locator('[data-gallery-index] img').evaluateAll(imgs=>imgs.map(im=>im.src)),expected);
  assert.ok((await p.locator('[data-product-price]').innerText()).includes(['134,99','158,50','99,00'][i]));
  await p.locator('[data-gallery-index]').nth(2).click();
  await p.waitForFunction(url=>document.querySelector('[data-product-image]')?.src===url,expected[2]);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS storefront '+type+' real option switching across all three colors, cover, 4 thumbnails and price after cover edit');
 }catch(e){console.error(errors,await p.locator('[data-product-error]').innerText().catch(()=>''),await p.locator('[data-product-price]').innerText().catch(()=>''));throw e;}
 await p.close();
 }
 }finally{await b.close()}
}

export async function check(base,hash){
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--renderer-process-limit=2']});
 try {
 for(const [w,h,type] of [[1150,860,'desktop'],[390,844,'mobil']]){
 const p=await b.newPage({viewport:{width:w,height:h},hasTouch:type==='mobil',locale:'ro-RO'});
 const errors=[];p.setDefaultTimeout(4500);p.on('pageerror',err=>errors.push(err.message));
 assert.equal(new URL(base).hostname,'127.0.0.1');
 await p.goto(base+'automation-openapi.php');
 await p.setContent('<!doctype html><html><style>body{margin:0}#tab-shop-api-keys{height:100vh}iframe{display:block;width:100%;height:100%;border:0}</style><body><div class="tab-panel active" id="tab-shop-api-keys"></div></body></html>');
 let copied='';
 await p.exposeFunction('renderKeys',()=>keys.editorHtml());
 await p.exposeFunction('keyService',async (message)=>keys.reply(message,{automationKeys:async body=>{
   const r=await fetch(base+'api-v2.php?action=automationKeys',{method:'POST',headers:{'X-Auth-Token':hash(type==='mobil'?'mobileAdmin':'other'),'Content-Type':'application/json'},body:JSON.stringify(body)});
   const value=await r.json();if(!r.ok)throw Error(value.error);return value;
 },copy:async text=>{copied=text}}));
 await p.evaluate(async ()=>{
   window.AUTH={isAdmin:()=>true,getToken:()=>'dummy'};
   const html=await window.renderKeys();
   window.cubisKeys={editorHtml:()=>html,reply:async m=>window.keyService(m)};
 });
 await p.addScriptTag({path:path.join(root,'electron-app/renderer/js/shop-api-keys.js')});
 const f=p.frameLocator('iframe'),click=async id=>f.locator('[data-do="'+id+'"]:visible').first().click();
 const address='https://cubisshop.ro/shop-api/automation.php';
 async function checkAddress(scope){
  assert.equal(await scope.locator('.api-address code').textContent(),address);
  const button=scope.locator('[data-do="copyApi"]');
  await button.click();
  await scope.getByText('Adresă copiată',{exact:true}).waitFor();
  assert.equal(copied,address);
  copied='';
 }
 await f.getByText('Cu ce vrei să începi?').waitFor();
 async function shot(n){await f.locator('body').evaluate(async el=>{await el.ownerDocument.fonts.ready;el.ownerDocument.defaultView.scrollTo(0,0)});
  assert.equal(await f.locator('body').evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  if (process.env.CUBIS_TEST_SCREENSHOTS) await p.screenshot({path:path.join(process.env.CUBIS_TEST_SCREENSHOTS,n+'-'+type+'.png')});
 }
 await shot('initial');
 if(type==='mobil'){
  const legacy=f.locator('article.key').filter({hasText:'Cheie anterioară'});
  await legacy.locator('[data-do="copySaved"]').click();
  await f.locator('#original').fill('cubis_'+hash('wrongMobile'));
  await click('saveSecret');
  await f.getByText('Cheia nu corespunde',{exact:false}).waitFor();
  assert.ok(copied==='');
  await f.locator('#original').fill('cubis_'+hash('legacyMobile'));
  await click('saveSecret');
  await legacy.getByText('Cheie copiată').waitFor();
  assert.ok(copied==='cubis_'+hash('legacyMobile'));
  assert.equal(await f.locator('#original').count(),0);
  copied='';
  console.log('PASS mobile saves only the original key, closes dialog and copies');
 }
 await click('preset3');
 const allRights=(await f.locator('.group .tag').allTextContents()).reduce((a,v)=>a+Number(v.split('/')[1]),0);
 assert.ok(allRights>160);
 assert.equal(await f.locator('[data-grant*="nir" i],[data-grant="dataReceipts"]').count(),0);
 assert.equal(await f.locator('#name').inputValue(),'Ready for AI');
 assert.equal(await f.locator('#count strong').innerText(),allRights+' drepturi alese');
 await click('selected');
 assert.equal(await f.locator('input[data-grant]:checked').count(),allRights);
 assert.ok(await f.locator('.data-note').isVisible());
 await click('review');
 assert.equal(await f.locator('#accept').isChecked(),false);
 assert.ok(await f.locator('[data-do="save"]').isDisabled());
 await click('close');
 await f.locator('#back').click();
 await click('discard');
 assert.equal(copied,'');
 await click('preset2');
 await f.locator('#name').fill('Test complet');
 const all=f.locator('[data-do="all"]'),clear=f.locator('[data-do="clear"]');
 const total=(await f.locator('.group .tag').allTextContents()).reduce((a,v)=>a+Number(v.split('/')[1]),0);
 assert.equal(total,allRights);
 assert.ok(await clear.isDisabled());
 await f.locator('#search').fill('bannere');
 await click('all');
 assert.ok(await all.isDisabled());
 assert.equal(await f.locator('#search').inputValue(),'');
 assert.equal(await f.locator('#count strong').innerText(),total+' drepturi alese');
 await shot('selectie');
 await click('selected');
 assert.equal(await f.locator('input[data-grant]:checked').count(),total);
 await f.locator('[data-grant="publishProducts"]').click();
 assert.equal(await f.locator('input[data-grant]:checked').count(),total-1);
 await click('all');
 await click('review');
 assert.equal(await f.locator('dialog .record').count(),total);
 assert.equal(await f.locator('dialog [data-do="save"]').isDisabled(),true);
 assert.equal(await f.locator('dialog').evaluate(el=>el.clientWidth>=el.scrollWidth),true);
 await shot('confirmare');
 await click('close');
 await click('clear');
 assert.equal(await f.locator('[data-do="review"]').isDisabled(),true);
 await click('all');
 await click('review');
 assert.equal(await f.locator('#accept').isChecked(),false);
 await f.locator('#accept').check();await click('save');
 await f.locator('#token').waitFor();
 await checkAddress(f.locator('dialog'));
 await click('copyAi');
 await f.getByText('Mesaj copiat',{exact:true}).waitFor();
 const token=await f.locator('#token').inputValue();
 assert.ok(copied.includes('https://cubisshop.ro/shop-api/automation.php'));
 assert.ok(copied.includes('Authorization: Bearer '+token+'\n'));
 assert.ok(copied.includes('{"operation":"describe"}') && copied.includes('primary_image_index'));
 assert.ok(copied.split(token).length===2);
 assert.equal(await f.locator('#token').getAttribute('type'),'password');
 await shot('mesaj-ai');
 await click('close');await f.getByText('Test complet',{exact:true}).first().waitFor();
 await f.locator('#guide').click();
 await click('copyTest');
 await f.getByText('Mesaj copiat',{exact:true}).waitFor();
 assert.ok(copied.includes('cubis_permisii')&&!copied.includes(token));
 await click('close');
 await click('refresh');
 await f.locator('#view:not([aria-busy]) .key').first().waitFor();
 const cards=f.locator('article.key');
 assert.deepEqual(await cards.locator('.api-address code').allTextContents(),Array(await cards.count()).fill(address));
 if(process.env.CUBIS_TEST_SCREENSHOTS){
  await f.locator('.key').first().screenshot({path:path.join(process.env.CUBIS_TEST_SCREENSHOTS,'copiere-'+type+'.png')});
 }
 await checkAddress(cards.first());
 await click('copySaved');
 await f.getByText('Cheie copiată',{exact:true}).waitFor();
 assert.ok(copied===token);
 assert.ok(!await f.locator('body').evaluate((el,token)=>el.outerHTML.includes(token),token));
 await click('history');
 await f.getByText('Cheie preluată pentru copiere').waitFor();
 await click('close');
 await click('edit');
 assert.equal(await f.locator('#count strong').innerText(),total+' drepturi alese');
 await click('clear');
 await f.locator('#search').fill('de împachetat');
 await f.locator('[data-grant="packingList"]').check();
 await click('review');assert.equal(await f.locator('#accept').count(),0);
 await click('save');
 await f.getByText('Drepturile au fost actualizate.',{exact:true}).waitFor();
 await click('revoke');await click('confirm');await f.getByText('Revocată',{exact:true}).first().waitFor();
 console.log('PASS select all including filtered, uncheck one, clear, sensitive review, create, reduce rights, revoke '+type);

 await click('preset1');await f.locator('#name').fill('Catalog · '+(type==='desktop'?'Produse noi':'Telefon'));
 await click('group');await shot('editare');
 await f.locator('#search').fill('publica si');await f.locator('[data-grant="publishProducts"]').check();
 await click('review');
 assert.equal(await f.locator('[data-do="save"]').isDisabled(),true);
 await f.locator('#accept').check();await click('save');
 await f.locator('#token').waitFor();
 assert.equal(await f.locator('#token').getAttribute('type'),'password');
 await click('copy');await f.getByText('Copiată',{exact:true}).waitFor();
 assert.ok(copied===await f.locator('#token').inputValue());
 await click('close');
 await f.locator('.key').first().waitFor();
 assert.equal(await f.locator('#token').count(),0);
 await click('preset0');await click('review');if(await f.locator('#accept').count())await f.locator('#accept').check();await click('save');await f.locator('#token').waitFor();await click('close');
 await f.getByText('Activă',{exact:true}).first().waitFor();
 await shot('chei');
 await click('pause');await click('confirm');await f.getByText('În pauză',{exact:true}).waitFor();
 await checkAddress(cards.filter({hasText:'În pauză'}));
 assert.equal(await cards.locator('button[data-do="copyApi"]').count(),await cards.count());
 console.log('PASS public API address, isolated clipboard on creation, active and paused keys '+type);
 await click('resume');await click('confirm');await f.getByText('În pauză',{exact:true}).waitFor({state:'hidden'});
 await click('history');await f.locator('dialog .record').filter({hasText:'Reactivare'}).first().waitFor();await click('close');
 await click('edit');await f.locator('#search').fill('Despre noi');
 await f.locator('[data-grant="getAbout"]').check();await click('review');if(await f.locator('#accept').count())await f.locator('#accept').check();await click('save');
 await f.getByText('Drepturile au fost actualizate.',{exact:true}).waitFor();
 await click('revoke');await click('confirm');await f.getByText('Revocată',{exact:true}).nth(1).waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS UI actions '+type);
 await p.close();
 }
 }finally{await b.close()}
}
