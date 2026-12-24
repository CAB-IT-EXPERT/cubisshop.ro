const { app, BrowserWindow, ipcMain } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
const output = process.env.CUBIS_QA_OUTPUT;
app.commandLine.appendSwitch('force-device-scale-factor','1');
app.setPath('userData',fs.mkdtempSync(path.join(app.getPath('temp'),'cubis-automations-')));

async function test() {
  ipcMain.handle('app-update:get-state',()=>({}));
  ipcMain.handle('branding:read',()=>({}));
  const win = new BrowserWindow({
    width:1440,height:940,show:false,useContentSize:true,
    webPreferences:{partition:'qa-automations',preload:path.resolve(__dirname,'../preload.js'),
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
  const snap = async name => {
    await sleep(200);
    const spills = await run(`Array.from(document.querySelectorAll('#shop-automations-content,dialog[open],.auto-panel,.auto-method,.auto-rule'))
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
    window.fx = { saves: [], settings: {
      card_issue_enabled:true, card_email_enabled:true, cod_issue_enabled:true, cod_email_enabled:false,
      updated_at:'2026-12-24 13:15:00', updated_by:'Demo',
    }};
    window.AUTH={...window.AUTH,isAdmin:()=>true,isLoggedIn:()=>true,getToken:()=>'qa'};
    window.SHOP_API=new Proxy({
      getInvoiceAutomationSettings:async()=>{
        if (fx.offline) throw new Error('Conexiunea cu magazinul s-a întrerupt.');
        return {...fx.settings};
      },
      updateInvoiceAutomationSettings:async data=>{
        fx.saves.push(data);
        if(fx.delay) await new Promise(resolve=>{fx.release=resolve;});
        if(fx.fail) throw new Error('Conexiunea cu magazinul s-a întrerupt.');
        Object.assign(fx.settings,data);
        return {...fx.settings};
      },
      getDashboardStats:async()=>({recent_orders:[]}),
    },{get:(target,key)=>target[key]||(async()=>[])});
    for(const id of ['startup-loader','auth-overlay']) document.getElementById(id).style.display='none';
    document.querySelectorAll('[data-admin-only]').forEach(x=>{x.hidden=false;x.style.removeProperty('display');});
    window.switchTab('shop-automations');
  }.toString()+')()');
  const rule = key => `[data-automation-setting="${key}_enabled"]`;
  const refresh = '[data-commerce-refresh="shop-automations-content"]';
  const status = '[data-automation-save-status]';
  const checked = key => run(el(rule(key))+'.checked');
  await waitFor(status);
  assert.equal(await count('[data-automation-setting]'),4);
  assert.equal(await count('[data-automation-steps] li.on'),3);
  assert.equal(await run(el('[data-rule-count]')+'.textContent'),'3 din 4 reguli active');
  await snap('lista');
  await click('[data-preview-flow=cod]');
  assert.equal(await count('[data-automation-steps] li.on'),2);
  assert.equal(await run('fx.saves.length'),0,'Preview must be read only');
  await snap('ramburs');

  await click(rule('card_issue'));
  assert.equal(await count(rule('card_email')+':disabled'),1);
  assert.equal(await checked('card_email'),false);
  assert.equal(await checked('cod_issue'),true);
  assert.equal(await count('[data-preview-flow=card][aria-pressed=true]'),1);
  assert.equal(await count('[data-automation-steps] li.on'),1);
  assert.deepEqual(await run('fx.saves[0]'),{card_issue_enabled:false,card_email_enabled:false,cod_issue_enabled:true,cod_email_enabled:false});
  await snap('manual');
  await click(rule('card_email'));
  assert.equal(await run('fx.saves.length'),1);

  await run('fx.delay=true');
  await click(rule('card_issue'));
  assert.equal(await checked('card_email'),false,'Re-enabling issuance must not enable e-mail');
  await waitFor(status+'[data-state=saving]');
  assert.equal(await count(refresh+':disabled'),1);
  await click(rule('card_email'));
  assert.equal(await run('fx.saves.length'),2,'Concurrent writes must be serialized');
  await snap('salvare');
  await run('fx.delay=false;fx.release()');
  await waitFor(status+'[data-state=saved]');
  assert.equal(await run('fx.saves.length'),3);
  assert.equal(await checked('card_email'),true);
  assert.equal(await run('fx.settings.card_email_enabled'),true);

  await run('fx.fail=true');
  await click(rule('cod_email'));
  await waitFor(status+'[data-state=error]');
  assert.equal(await checked('cod_email'),false);
  assert.equal(await count('[data-automation-steps] li.on'),2);
  await snap('eroare-salvare');
  await run('fx.fail=false');
  await click(rule('cod_email'));
  await waitFor(status+'[data-state=saved]');
  assert.equal(await checked('cod_email'),true);
  await click(rule('cod_issue'));
  assert.equal(await checked('cod_email'),false);
  assert.equal(await checked('card_email'),true);
  await run('fx.offline=true');
  await click(refresh);
  await waitFor('.auto-error');
  assert.equal(await count('[data-automation-setting]'),0);
  await snap('eroare-incarcare');
  await run('fx.offline=false');
  await click('.auto-error button');
  await waitFor(status);
  assert.equal(await count(rule('cod_email')+':disabled'),1);
  assert.equal(await run('fx.saves.length'),6);
  for (const width of [1280,1080,900,720]) {
    win.setContentSize(width,760);
    await sleep(220);
    await snap('laptop-'+width);
  }
  assert.deepEqual(errors,[]);
  console.log('Automations UI OK');
}
app.whenReady().then(test).then(()=>app.exit(0)).catch(e=>{console.error(e); app.exit(1);});
