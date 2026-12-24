// Run with electron scripts/qa-delivery-ui.cjs. Only the HTTP service is simulated.
const { app, BrowserWindow, ipcMain } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
app.commandLine.appendSwitch('force-device-scale-factor','1');
app.setPath('userData', fs.mkdtempSync(path.join(app.getPath('temp'), 'cubis-delivery-')));

async function test() {
  const keys = ['delivery', 'returns', 'payment'];
  const settings = {version:'v1',delivery:'',returns:'',payment:'',
    titles:{delivery:'Livrare',returns:'Retur',payment:'Plată'},
    icons:Object.fromEntries(keys.map(key => [key, { key:'', file:'' }]))};
  const posts = [];
  global.fetch = async (url, opts = {}) => {
    if (url !== 'https://cubisshop.ro/shop-api/delivery-api.php') return Response.json({});
    if (opts.method === 'POST') {
      assert.equal(opts.headers['X-Auth-Token'], 'qa');
      const body = JSON.parse(opts.body);
      posts.push(body);
      if (posts.length === 1) return Response.json({error:'Salvare indisponibilă.'}, {status:503});
      settings.version = 'v2';
      settings.titles = body.titles;
      for (const key of keys) settings[key] = body[key];
      for (const [key, selection] of Object.entries(body.icon_changes)) {
        settings.icons[key] = {key:selection,file:selection && selection !== 'none' ? 'a'.repeat(32)+'.svg' : ''};
      }
    }
    return Response.json(settings);
  };
  ipcMain.handle('app-update:get-state', () => ({}));
  let win;
  // Load the same main-process handlers and preload as the desktop app.
  require('../branding').registerBranding(() => win);
  win = new BrowserWindow({
    width:1560, height:1050, show:false, useContentSize:true,
    webPreferences:{ partition:'qa-delivery', preload:path.resolve(__dirname,'../preload.js'),
      nodeIntegration:true, contextIsolation:false, offscreen:true, backgroundThrottling:false, minimumFontSize:12 },
  });
  const c = win.webContents;
  c.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']}, (_, done) => done({cancel:true}));
  const run = script => c.executeJavaScript(script,true);
  const el = selector => 'document.querySelector('+JSON.stringify(selector)+')';
  const wait = async selector => {
    for(let i=0; i<60; i++) {
      if(await run('!!'+el(selector))) return;
      await sleep(60);
    }
    throw new Error('Missing '+selector+' / '+await run(el('.guide-status')+'.textContent'));
  };
  const click = async selector => {
    await wait(selector);
    await run(el(selector)+'.click()');
  };
  const snap = async name => {
    await sleep(300);
    assert.ok(await run('(()=>{const e=document.querySelector(".guide-editor");return e.clientWidth>0 && e.scrollWidth<=e.clientWidth+1;})()'));
    if(!process.env.CUBIS_QA_OUTPUT) return;
    fs.mkdirSync(process.env.CUBIS_QA_OUTPUT,{recursive:true});
    await c.capturePage();
    c.invalidate();
    await sleep(140);
    fs.writeFileSync(path.join(process.env.CUBIS_QA_OUTPUT,name+'.png'),(await c.capturePage()).toPNG());
  };
  await win.loadFile(path.resolve(__dirname,'../renderer/index.html'));
  c.setZoomFactor(1.08);
  await sleep(350);
  await run('('+function(){
    window.AUTH={...window.AUTH,isAdmin:()=>true,isLoggedIn:()=>true,getToken:()=>'qa'};
    window.SHOP_API.listShippingMethods=async()=>[{is_active:true,eta_label:'1–2 zile',cost:25}];
    window.SHOP_API.listCategoryIcons=async(q,group,page)=>({
      page, pages:1, total:1, items:[{key:'lucide:package',label:'Colet',
        svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path stroke="currentColor" fill="none" stroke-width="2" d="M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10"/></svg>'}],
    });
    for(const id of ['startup-loader','auth-overlay']) document.getElementById(id).style.display='none';
    document.querySelectorAll('[data-admin-only]').forEach(x=>{x.hidden=false;x.style.removeProperty('display');});
    window.switchTab('shop-branding');
  }.toString()+')()');
  await click('[data-shop-open=shop-delivery]');
  await wait('.guide-editor textarea:enabled');
  assert.equal(await run('document.querySelectorAll(".guide-pick").length'),3);
  assert.equal(await run(el('[name=delivery_title]')+'.value'),'Livrare');
  await snap('delivery');
  await click('[data-guide-toggle]');
  await wait('#guide-preview iframe');
  await sleep(500);
  const readPreview = script => c.mainFrame.frames.find(frame => frame.url === 'about:srcdoc').executeJavaScript(script);
  assert.match(await readPreview('document.querySelector("article p").innerText'),/25,00/);
  await snap('desktop-preview');
  await click('[data-guide-device=phone]');
  await snap('phone-preview');
  assert.equal(await readPreview('document.querySelector("main").className'),'phone');
  assert.equal(await readPreview(`[...document.querySelectorAll(".cs-product-tabs button")]
    .filter(tab => tab.offsetWidth && tab.querySelector("svg")?.clientWidth)
    .map(tab => tab.innerText).join("|")`), 'Recenzii|Livrare și retur');
  assert.equal(await readPreview('document.querySelector("article").offsetWidth'),328);
  await click('[data-guide-device=desktop]');
  const input = (selector, value) => run(`(()=>{const el=${el(selector)};el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await input('[name=returns_title]', 'Retur simplu');
  await input('.guide-editor [name=returns]', 'Completează formularul de retur.');
  await click('[data-guide=delivery] .guide-pick');
  await click('.rg-browser[open] .rg-icon-grid button');
  await wait('[data-guide=delivery] .guide-pick img');
  await click('[data-guide=returns] .guide-pick');
  await click('.rg-browser[open] .rg-no-icon');
  await sleep(220);
  assert.equal(await readPreview('document.querySelector("article:nth-child(2) h3").innerText'),'Retur simplu');
  assert.equal(await readPreview('document.querySelector("article:nth-child(2) svg").hasAttribute("hidden")'),true);
  assert.equal(await readPreview('document.querySelector("article img").hidden'),false);
  assert.equal(posts.length,0);
  await snap('preview');
  await click('.guide-editor [type=submit]:enabled');
  await wait('.guide-status[data-state=retry]');
  assert.equal(await run(el('[name=returns_title]')+'.value'),'Retur simplu');
  await click('.guide-editor [type=submit]:enabled');
  await wait('.guide-status[data-state=success]');
  assert.equal(posts.length,2);
  assert.deepEqual(posts[1].icon_changes,{delivery:'lucide:package',returns:'none'});
  assert.equal(posts[1].titles.returns,'Retur simplu');
  assert.equal(posts[1].returns,'Completează formularul de retur.');
  await click('[data-tab=shop-delivery]');
  await wait('.guide-editor textarea:enabled');
  assert.equal(await run(el('[name=returns_title]')+'.value'),'Retur simplu');
  await click('[data-guide=delivery] .guide-reset');
  await click('[data-guide=returns] .guide-reset');
  await click('.guide-editor [type=submit]:enabled');
  await wait('.guide-status[data-state=success]');
  assert.deepEqual(posts[2].icon_changes,{delivery:'',returns:''});
  await input('[name=returns_title]', 'Alt titlu');
  await click('[data-guide-undo]');
  assert.equal(await run(el('[name=returns_title]')+'.value'),'Retur simplu');
  win.setContentSize(720,650);
  await snap('compact');
  console.log('delivery: Electron IPC, category picker, preview, retry, save, reset and layout OK');
}
app.whenReady().then(test).then(()=>app.exit(0)).catch(e=>{console.error(e); app.exit(1);});
