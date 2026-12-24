const { app, BrowserWindow, ipcMain } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
const output = process.env.CUBIS_QA_OUTPUT;
app.commandLine.appendSwitch('force-device-scale-factor','1');
app.setPath('userData',fs.mkdtempSync(path.join(app.getPath('temp'),'cubis-settings-')));

async function test() {
  ipcMain.handle('app-update:get-state',()=>({currentVersion:'1.2.69',status:'current',message:'Ai cea mai recentă versiune.'}));
  ipcMain.handle('app-update:check',async()=>{
    await sleep(600);
    return {currentVersion:'1.2.69',status:'current',message:'Ai cea mai recentă versiune.'};
  });
  ipcMain.handle('branding:read',()=>({}));
  ipcMain.handle('phone:request',()=>({
    version:'a'.repeat(64),desktop:true,menu:true,floating:true,floatingDevice:'mobile',floatingPages:'home',
    week:Array.from({length:7},(_,i)=>({open:i<5,from:'09:00',to:'18:00'})),
  }));
  const win = new BrowserWindow({
    width:1440,height:940,show:false,useContentSize:true,
    webPreferences:{partition:'qa-settings',preload:path.resolve(__dirname,'../preload.js'),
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
    const spills = await run(`Array.from(document.querySelectorAll('.accounts-workspace,.accounts-panel,#users-list,dialog[open],dialog[open] .account-body'))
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
    window.fx = { saves: [], list: [
      ['Andrei Ionescu','admin','admin','both',true],
      ['Irina Șerban','irina.s','manager','both',true],
      ['Vlad Marinescu','vlad.m','user','desktop',true],
      ['Mara Popescu','mara.p','user','mobile',false],
      ['Tudor Dumitru','tudor.d','manager','desktop',true],
    ].map(([display_name,username,role,platform_access,is_active],index)=>({id:String(index+1),display_name,username,role,platform_access,is_active})) };
    window.AUTH={...window.AUTH,isAdmin:()=>true,isLoggedIn:()=>true,getToken:()=>'qa',getUser:()=>fx.list.find(row=>row.id==='1')};
    window.SHOP_API=new Proxy({},{get:()=>async()=>[]});
    window.API = {
      getUsers: async()=> {
        if(fx.offline) throw new Error('Conexiunea cu magazinul s-a întrerupt.');
        return fx.list.map(item=>({...item}));
      },
      updateUser: async(token,id,payload)=>{
        if(fx.fail) throw new Error('Utilizatorul există deja.');
        fx.saves.push({id,...payload});
        return Object.assign(fx.list.find(item=>item.id===id),payload,{is_active:Boolean(payload.is_active)});
      },
      createUser: async(token,payload)=>{
        fx.list.unshift({...payload,id:'6',is_active:Boolean(payload.is_active)});
        return fx.list[0];
      },
      deleteUser:async(token,id)=>{fx.list=fx.list.filter(item=>item.id!==id);},
    };
    for(const id of ['startup-loader','auth-overlay']) document.getElementById(id).style.display='none';
    document.querySelectorAll('[data-admin-only]').forEach(x=>{x.hidden=false;x.style.removeProperty('display');});
    window.dispatchEvent(new CustomEvent('auth-change', { detail: { user: fx.list[0], loggedIn: true } }));
    window.switchTab('settings');
  }.toString()+')()');
  const set = (selector,value) => run(`(()=>{ const elem=${el(selector)}; elem.value=${JSON.stringify(value)}; elem.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  const edit = '[data-row="1"] [data-row-action=edit]';
  const save = '#user-save-btn';
  const close = '#user-dialog header [data-user-close]';
  await waitFor(edit);
  await snap('lista');
  assert.equal(await count('tbody tr'),5);
  assert.equal(await count('[data-row-action=remove]:disabled'),1);
  await click('[data-row="0"] [data-row-action=edit]');
  assert.equal(await count('#user-username:disabled,#user-active:disabled,#user-platform input:disabled,#user-role input:disabled'),8);
  await click(close);
  await set('#users-search','serban');
  assert.equal(await count('tbody tr'),1);
  await click('[data-status-filter=inactive]');
  await snap('cautare');
  await click('[data-state=clear]');
  await click('[data-status-filter=inactive]');
  assert.equal(await count('tbody tr'),1);
  await click('[data-status-filter=all]');
  await click('#users-sort');
  assert.equal(await run(el('[data-row="2"] strong')+'.textContent'),'Mara Popescu');
  await click('#users-sort');
  await click(edit);
  await snap('editare');
  await click('input[value=mobile]');
  await click('input[value=admin]');
  assert.equal(await count('input[value=mobile]:disabled,input[value=both]:checked'),2);
  await click('input[value=manager]');
  await click('input[value=desktop]');
  await click('#user-active');
  await run('fx.fail=true');
  await click(save);
  await waitFor('#user-error:not([hidden])');
  await run('fx.fail=false');
  await click(save);
  assert.deepEqual(await run('fx.saves.map(x=>[x.id,x.is_active,x.platform_access,x.password])'),[['2',0,'desktop','']]);
  await click('#user-add');
  await set('#user-display-name','Diana Pop');
  await set('#user-username','diana.p');
  await click('input[value=mobile]');
  await snap('adaugare');
  await click(save);
  await waitFor('#user-error:not([hidden])');
  await set('#user-password','test-1234');
  await click('#user-show-password');
  assert.equal(await count('#user-password[type=text]'),1);
  await click(save);
  assert.equal(await run(el('#user-password')+'.value'),'');
  assert.equal(await count('tbody tr'),6);
  await run(el('#users-limit')+'.value=5;'+el('#users-limit')+'.dispatchEvent(new Event("change"))');
  await click('[data-page="2"]');
  assert.equal(await count('tbody tr'),1);
  await click('[data-page="1"]');
  const del='[data-row="0"] [data-row-action=remove]';
  await click(del);
  await snap('stergere');
  await click(close);
  assert.equal(await run('fx.list.length'),6);
  await click(del);
  await click(save);
  assert.equal(await run('fx.list.length'),5);
  await run('fx.offline=true');
  await click('#users-refresh');
  await waitFor('[data-state=retry]');
  await run('fx.offline=false');
  await click('[data-state=retry]');
  await waitFor(edit);
  await run('document.querySelectorAll(".business-toast-stack > *").forEach(node=>node.remove())');
  c.send('app-update-state',{status:'downloading',currentVersion:'1.2.69',percent:42,message:'Se descarcă actualizarea…'});
  await waitFor('#app-update-progress:not([hidden])');
  assert.equal(await run(el('#app-update-progress-label')+'.textContent'),'42%');
  await snap('actualizare');
  for(const width of [1152,960,840]){
    win.setContentSize(width,760);
    await sleep(230);
    await snap('laptop-'+width);
    await click(edit);
    await snap('laptop-'+width+'-editare');
    await click(close);
  }
  win.setContentSize(1280,790);
  c.send('app-update-state',{status:'current',currentVersion:'1.2.69',message:'Ai cea mai recentă versiune.'});
  await sleep(260);
  await click('#app-update-check-btn');
  await waitFor('#app-update-loading-view:not([hidden])');
  assert.equal(await count('.app-update-modal-progress:not([hidden])'),0);
  await waitFor('#app-update-confirm-view:not([hidden])');
  assert.equal(await count('.app-update-version-flow:not([hidden])'),0);
  assert.equal(await count('#app-update-modal-hint:not([hidden])'),0);
  await snap('la-zi');
  for (const status of ['development', 'error', 'available', 'downloading']) {
    c.send('app-update-state', {status,currentVersion:'1.2.69',availableVersion:'1.2.70',percent:25,message:'Test'});
    await waitFor('#app-update-card[data-status='+status+']');
    const flow = await count('#app-update-confirm-view:not([hidden]) .app-update-version-flow:not([hidden])');
    assert.equal(flow, status === 'available' ? 1 : 0);
  }
  c.send('app-update-state', {status:'current',currentVersion:'1.2.69',availableVersion:'',message:'Test'});
  await waitFor('#app-update-card[data-status=current]');
  await click('#app-update-modal-cancel');
  await sleep(250);
  c.send('app-update-state',{status:'downloaded',currentVersion:'1.2.69',availableVersion:'1.2.70',message:'Actualizarea este gata.'});
  await waitFor('#app-update-modal.visible .app-update-version-flow:not([hidden])');
  await snap('versiune-noua');
  await click('#app-update-modal-cancel');
  await sleep(250);
  await click(edit);
  await set('#user-password','test-1234');
  await run("window.AUTH.isAdmin=()=>false; window.AUTH.getToken=()=>''; window.dispatchEvent(new CustomEvent('auth-change', {detail:{user:null,token:''}}))");
  assert.equal(await count('#user-dialog[open], #users-list tr'),0);
  assert.equal(await run(el('#user-password')+'.value'),'');
  assert.deepEqual(errors,[]);
  console.log('Settings UI OK');
}
app.whenReady().then(test).then(()=>app.exit(0)).catch(e=>{console.error(e); app.exit(1);});
