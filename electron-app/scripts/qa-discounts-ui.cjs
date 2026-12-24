const { app, BrowserWindow, ipcMain } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
const output = process.env.CUBIS_QA_OUTPUT;
app.commandLine.appendSwitch('force-device-scale-factor','1');
app.setPath('userData',fs.mkdtempSync(path.join(app.getPath('temp'),'cubis-discounts-')));

async function test() {
  ipcMain.handle('app-update:get-state',()=>({}));
  ipcMain.handle('branding:read',()=>({}));
  const win = new BrowserWindow({
    width:1440,height:940,show:false,useContentSize:true,
    webPreferences:{partition:'qa-discounts',preload:path.resolve(__dirname,'../preload.js'),
      nodeIntegration:true,contextIsolation:false,offscreen:true,backgroundThrottling:false,minimumFontSize:12},
  });
  const c = win.webContents;
  const errors = [];
  c.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_,cb)=>cb({cancel:true}));
  c.on('console-message',({level,message})=>{
    if (level==='error' && !/ERR_BLOCKED_BY_CLIENT|Failed to fetch/.test(message)) errors.push(message);
  });
  const run = script => c.executeJavaScript(script,true);
  const el = selector => 'document.querySelector('+JSON.stringify(selector)+')';
  const count = selector => run('document.querySelectorAll('+JSON.stringify(selector)+').length');
  const waitFor = async selector => {
    for(let i=0;i<60;i++){
      if(await count(selector)) return;
      await sleep(80);
    }
    throw new Error('Missing '+selector+' '+errors.join(' '));
  };
  const click = async selector => {
    await waitFor(selector);
    await run(el(selector)+'.click()');
    await sleep(80);
  };
  const input = (selector,value) => run(`{
    const field = ${el(selector)};
    field.value = ${JSON.stringify(value)};
    for(const type of ['input','change']) field.dispatchEvent(new Event(type,{bubbles:true}));
  }`);
  const field = (name,value) => input('#shop-promotion-'+name,value);
  const snap = async name => {
    await sleep(200);
    const spills = await run(`Array.from(document.querySelectorAll('#shop-discounts-content,dialog[open],dialog[open] .campaign-body'))
    .filter(x=>x.scrollWidth>x.clientWidth+1 || x.getBoundingClientRect().right>innerWidth+1 ||
      (!!x.open && (x.getBoundingClientRect().top<0 || x.getBoundingClientRect().bottom>innerHeight+1)))
    .map(x=>[x.id,x.clientWidth,x.scrollWidth])`);
    assert.deepEqual(spills,[],name+' '+JSON.stringify(spills));
    if(!output) return;
    fs.mkdirSync(output,{recursive:true});
    await c.capturePage();
    c.invalidate();
    await sleep(160);
    fs.writeFileSync(path.join(output,'desktop-'+name+'.png'),(await c.capturePage()).toPNG());
  };
  await win.loadFile(path.resolve(__dirname,'../renderer/index.html'));
  c.setZoomFactor(1.08);
  await sleep(450);
  await run('window.fx='+JSON.stringify(require('./fixtures-discounts.cjs')())+';true');
  await run('('+function(){
    window.AUTH={...window.AUTH,isAdmin:()=>true,isLoggedIn:()=>true,getToken:()=>'qa'};
    window.SHOP_API=new Proxy({
      listPromotions:async()=>fx.items,
      getPromotionStats:async id=>{
        if(fx.delay) await new Promise(resolve=>{ fx.resolve=resolve; });
        if(fx.fail) throw new Error('Nu am putut încărca rezultatele.');
        const promotion = fx.items.find(x=>x.id===id);
        return promotion.application_count
          ? {promotion, applications:fx.applications, summary:fx.summary}
          : {promotion, applications:[], summary:{application_count:0,total_discount_given:0,average_discount:0,orders_total:0}};
      },
      listCustomers:async()=>fx.customers,
      listProductOptions:async({q,ids})=>fx.products.filter(p=>ids?ids.includes(p.id):p.name.toLowerCase().includes(q.toLowerCase())),
      listProductOptionIds:async()=>fx.products.map(p=>p.id),
      createPromotion:async data=>{fx.added=data;},
      updatePromotion:async(id,data)=>{fx.updated={id,data};},
      deletePromotion:async id=>{fx.deleted=id;},
      getDashboardStats:async()=>({recent_orders:[]}),
    },{get:(target,key)=>target[key]||(async()=>[])});
    for(const id of ['startup-loader','auth-overlay']) document.getElementById(id).style.display='none';
    document.querySelectorAll('[data-admin-only]').forEach(x=>{x.hidden=false;x.style.removeProperty('display');});
    window.switchTab('shop-discounts');
  }.toString()+')()');
  const rows = '#campaign-results tbody tr';
  await waitFor(rows);
  assert.equal(await count('[data-campaign-total]'),4);
  assert.equal(await count(rows),10);
  await snap('lista');
  await click('[data-page-key="discounts"][data-page="2"]');
  await waitFor('[data-promotion-open="d10"]');
  await click('[data-campaign-filter="scheduled"]');
  assert.equal(await count(rows),5);
  await input('#campaign-search','gresit');
  await snap('cautare');
  await click('#campaign-results button');
  await input('#campaign-search','trotineta');
  assert.equal(await count(rows),3);
  await click('#campaign-clear');
  // A late response from a closed report must not overwrite the next campaign.
  await run('fx.delay=true');
  await click('[data-promotion-stats="d0"]');
  await waitFor('.report-placeholder');
  await click('#shop-promotion-stats-modal [data-promo-close]');
  await run('fx.delay=false');
  await click('[data-promotion-stats="d1"]');
  await waitFor('.report-message strong');
  await run('fx.resolve()');
  await sleep(140);
  assert.equal(await run(el('#shop-promotion-stats-title')+'.textContent===fx.items[1].title'),true);
  assert.equal(await count('[data-promotion-order]'),0);
  await snap('fara-comenzi');
  await click('#shop-promotion-stats-modal [data-promo-close]');
  await run('fx.fail=true');
  await click('[data-promotion-stats="d0"]');
  await waitFor('[data-retry-stats]');
  assert.equal(await count('.report-placeholder'),0);
  await run('fx.fail=false;fx.delay=true');
  await click('[data-retry-stats]');
  await waitFor('.report-placeholder');
  assert.equal(await count('#shop-promotion-stats-content .shop-commerce-loading'),0);
  assert.equal(await run('getComputedStyle('+el('#shop-promotion-stats-modal')+').backgroundColor'),'rgb(255, 255, 255)');
  const top = () => run(el('#shop-promotion-stats-modal')+'.getBoundingClientRect().top');
  const loadingTop = await top();
  await snap('incarcare');
  await run('fx.delay=false;fx.resolve()');
  await waitFor('[data-promotion-order]');
  assert.equal(await count('.campaign-metrics div'),4);
  assert.equal(await count('.campaign-facts div'),4);
  assert.equal(await count('[data-promotion-order]'),4);
  assert.ok(Math.abs((await top())-loadingTop)<5,'Campaign moved after receiving results');
  await snap('rezultate');
  await click('#shop-promotion-stats-edit');
  await waitFor('#shop-promotion-modal[open]');
  assert.equal(await count('[data-campaign-panel]'),3);
  assert.equal(await count('.campaign-switch'),3);
  await snap('oferta');
  await field('value','101');
  await click('#shop-promotion-save');
  await waitFor('#campaign-error:not([hidden])');
  await field('value','15');
  await click('#campaign-next');
  await field('audience','selected');
  await field('customer-search','Maria');
  await click('[data-choose="c0"]');
  await field('customer-search','');
  await field('scope','product');
  await field('product-search','acum');
  await click('[data-choose="p0"]');
  await field('product-search','Camer');
  await click('[data-choose="p2"]');
  await field('product-search','');
  await snap('eligibilitate');
  await click('#campaign-next');
  await field('from','2099-01-03T10:00');
  await field('until','2099-01-02T10:00');
  await click('#shop-promotion-save');
  await waitFor('#campaign-error:not([hidden])');
  await field('until','2099-02-01T10:00');
  await click('#shop-promotion-show-banner');
  assert.equal(await run(el('#shop-promotion-banner')+'.parentElement.hidden'),true);
  await click('#shop-promotion-show-banner');
  await field('banner','Ai 15% reducere la produsele selectate pentru comenzi de la 150 lei.');
  await snap('publicare');
  await click('#shop-promotion-save');
  assert.deepEqual(await run('fx.updated.data.product_ids'),['p0','p2']);
  assert.deepEqual(await run('fx.updated.data.customer_ids'),['c0']);
  assert.equal(await run('fx.updated.data.discount_value'),15);
  await click('.campaign-add');
  await snap('adaugare');
  await field('name','Reducere la seturi');
  await field('code','serie');
  await field('type','fixed');
  await field('value','110');
  await click('[data-campaign-step="2"]');
  await click('#shop-promotion-save');
  assert.equal(await run('fx.added.code'),'SERIE');
  assert.equal(await run('fx.added.discount_value'),110);
  await click('[data-promotion-delete="d2"]');
  await snap('stergere');
  await click('#campaign-delete [data-promo-close]');
  assert.equal(await run('!!fx.deleted'),false);
  await click('[data-promotion-delete="d2"]');
  await click('#campaign-delete-confirm');
  assert.equal(await run('fx.deleted'),'d2');
  win.setContentSize(1100,740);
  if (output) await sleep(4200);
  await snap('laptop');
  await click('[data-promotion-edit="d1"]');
  await click('#campaign-next');
  await waitFor('[data-remove="p0"]');
  await snap('laptop-selectie');
  await click('#shop-promotion-modal [data-promo-close]');
  for (const width of [960,840,720]) {
    win.setContentSize(width,760);
    await sleep(180);
    const overflow = await run("Array.from(document.querySelectorAll('#shop-discounts-content,.records-tools,.records-filters,.campaigns,.campaigns tr')).filter(node=>node.closest('#shop-discounts-content')&&node.scrollWidth>node.clientWidth+1).map(node=>[node.className,node.clientWidth,node.scrollWidth])");
    assert.deepEqual(overflow,[],width+'px '+JSON.stringify(overflow));
  }
  win.setContentSize(1440,940);
  await run("fx.items=[{...fx.items[0],...{title:'10% reducere pentru prima comandă plasată pe site!', code:'CUBIS10', description:'Reducere 10% pentru prima comandă plasată pe Cubis Shop, prin introducerea codului CUBIS10!',valid_from:'2026-11-18 19:20:00', valid_until:'2026-12-31 19:20:00',min_order_value:null,application_count:0,average_discount:0,total_discount_given:0,auto_apply:false,show_banner:false}}];fx.delay=true");
  await click('[data-commerce-refresh="shop-discounts-content"]');
  await click('[data-promotion-stats="d0"]');
  await waitFor('.report-placeholder');
  const emptyTop = await top();
  await snap('cubis10-incarcare');
  await run('fx.delay=false;fx.resolve()');
  await waitFor('.report-message strong');
  assert.ok(Math.abs((await top())-emptyTop)<3, 'Empty report changed height');
  await snap('cubis10');
  await click('#shop-promotion-stats-modal [data-promo-close]');
  await run('fx.items=[];true');
  await click('[data-commerce-refresh="shop-discounts-content"]');
  await waitFor('#campaign-results .records-empty');
  await snap('fara-reduceri');
  assert.deepEqual(errors,[]);
  console.log('Discounts UI OK');
}
app.whenReady().then(test).then(()=>app.exit(0)).catch(e=>{console.error(e); app.exit(1);});
