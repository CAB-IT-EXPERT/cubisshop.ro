const { app, BrowserWindow, ipcMain } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
const output = process.env.CUBIS_QA_OUTPUT;
app.commandLine.appendSwitch('force-device-scale-factor','1');
app.setPath('userData',fs.mkdtempSync(path.join(app.getPath('temp'),'cubis-payments-')));

async function test() {
  ipcMain.handle('app-update:get-state',()=>({}));
  ipcMain.handle('branding:read',()=>({}));
  const win = new BrowserWindow({
    width:1440,height:940,show:false,useContentSize:true,
    webPreferences:{partition:'qa-payments',preload:path.resolve(__dirname,'../preload.js'),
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
  const snap = async name => {
    await sleep(200);
    const spills = await run(`Array.from(document.querySelectorAll('#shop-payments-content,dialog[open],.pay-panel'))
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
  await run('('+function(){
    window.fx = {settings:{
      card_enabled:true, cash_on_delivery_enabled:true, card_label:'Card online', cash_on_delivery_label:'Ramburs la curier',
      google_pay_configured:true, google_pay_enabled:false, apple_pay_configured:true, apple_pay_enabled:false,
      method_order:['card','cash_on_delivery','google_pay','apple_pay'], first_order_method:'card',
      stripe_configured:true, stripe_test_mode:false, stripe_mode:'live', stripe_synced_products:25, stripe_sync_errors:0,
    }};
    window.AUTH={...window.AUTH,isAdmin:()=>true,isLoggedIn:()=>true,getToken:()=>'qa'};
    window.SHOP_API=new Proxy({
      getPaymentSettings:async()=>({...fx.settings}),
      updatePaymentSettings:async data=>{
        fx.payload=data;
        if(fx.fail) throw new Error('Nu am putut salva. Încearcă din nou.');
        Object.assign(fx.settings,data);
        return {...fx.settings};
      },
      syncStripeCatalog:async cb=>{
        if(fx.fail) throw new Error('Stripe indisponibil');
        cb({percent:60,total:25,processed:15});
        await new Promise(resolve=>{fx.done=resolve;});
        return {synced:23,archived:1,skipped:0,errors:[{product_id:'CS-02',error:'Lipsește prețul'}]};
      },
      getDashboardStats:async()=>({recent_orders:[]}),
    },{get:(target,key)=>target[key]||(async()=>[])});
    for(const id of ['startup-loader','auth-overlay']) document.getElementById(id).style.display='none';
    document.querySelectorAll('[data-admin-only]').forEach(x=>{x.hidden=false;x.style.removeProperty('display');});
    window.switchTab('shop-payments');
  }.toString()+')()');
  const save = '.pay-workspace [type=submit]';
  const refresh = '[data-commerce-refresh="shop-payments-content"]';
  await waitFor('.pay-preview');
  assert.equal(await count('.pay-choice'),2);
  assert.equal(await count(save+':disabled'),1);
  await snap('lista');
  await click('#shop-payment-apple_pay');
  assert.equal(await count('.pay-choice'),3);
  await click('#shop-payment-google_pay');
  assert.equal(await count('.pay-choice'),4);
  await click('[data-method=apple_pay] [data-default]');
  await click('[data-method=apple_pay] [data-move="-1"]');
  assert.equal(await run(el('.pay-choice.is-selected strong')+'.textContent'),'Apple Pay');
  assert.equal(await count('.pay-list .pay-method:nth-child(3)[data-method=apple_pay]'),1);
  await snap('wallets');
  await click(save);
  await waitFor('.pay-notice.saved');
  await click(refresh);
  await waitFor('#shop-payment-apple_pay:checked');
  assert.equal(await count('#shop-payment-google_pay:checked'),1);
  assert.equal(await run('fx.payload.first_order_method'),'apple_pay');
  assert.deepEqual(await run('fx.payload.method_order'),['card','cash_on_delivery','apple_pay','google_pay']);
  await click('[data-method=apple_pay] [data-move="1"]');
  await click('#shop-payment-apple_pay');
  await click('#shop-payment-google_pay');
  await click(save);
  await waitFor('.pay-notice.saved');
  await click('#shop-payment-card');
  await click('#shop-payment-cod');
  assert.equal(await count(save+':disabled'),1);
  assert.equal(await count('.pay-notice.warning'),1);
  await snap('validare');
  await click('[data-undo]');
  assert.equal(await count('.pay-choice'),2);
  await input('#shop-payment-card-label','<img src=qa>');
  assert.equal(await count('.pay-preview img:not(.pay-symbol img)'),0);
  await input('#shop-payment-card-label','Plată online cu cardul');
  await click('#shop-payment-cod');
  assert.equal(await count('.pay-choice'),1);
  assert.equal(await count('[data-stripe-sync]:disabled'),1);
  assert.equal(await count(refresh+':disabled'),1);
  await run('fx.fail=true');
  await click(save);
  await waitFor('.pay-notice.warning');
  await run('fx.fail=false');
  await click(save);
  await waitFor('.pay-notice.saved');
  assert.deepEqual(await run('fx.payload'), {card_enabled:true,cash_on_delivery_enabled:false,google_pay_enabled:false,apple_pay_enabled:false,
    method_order:['card','cash_on_delivery','google_pay','apple_pay'],first_order_method:'card',card_label:'Plată online cu cardul',cash_on_delivery_label:'Ramburs la curier'});
  await click('[data-stripe-sync]');
  await snap('confirmare');
  await click('.pay-dialog [data-close]');
  await click('[data-stripe-sync]');
  await run('fx.fail=true');
  await click('.pay-dialog [data-start]');
  await waitFor('.pay-feedback [role=alert]');
  await run('fx.fail=false');
  await click('.pay-dialog [data-start]');
  await waitFor('.pay-feedback progress');
  assert.equal(await run(el('.pay-feedback progress')+'.value'),60);
  await snap('sincronizare');
  await run('fx.done()');
  await waitFor('.pay-feedback .has-issues');
  await snap('rezultat');
  await click('.pay-dialog [data-close]');
  await run('Object.assign(fx.settings,{stripe_mode:"test",stripe_test_mode:true,stripe_sync_errors:2});true');
  await click(refresh);
  await waitFor('.pay-state[data-mode="Test"]');
  await snap('stripe-test');
  await run('fx.settings.stripe_configured=false');
  await click(refresh);
  await waitFor('.pay-state[data-mode=Neconfigurat]');
  assert.equal(await count('.pay-choice'),0);
  await click('#shop-payment-cod');
  await click('#shop-payment-card');
  assert.equal(await count('#shop-payment-card:disabled'),1);
  assert.equal(await count('.pay-choice'),1);
  await click(save);
  assert.equal(await count('[data-stripe-sync]:disabled'),1);
  await snap('fara-stripe');
  await input('#shop-payment-cod-label','p'.repeat(120));
  for (const width of [1280,1080,900]){
    win.setContentSize(width,760);
    await sleep(220);
    await snap('laptop-'+width);
  }
  assert.deepEqual(errors,[]);
  console.log('Payments UI OK');
}
app.whenReady().then(test).then(()=>app.exit(0)).catch(e=>{console.error(e); app.exit(1);});
