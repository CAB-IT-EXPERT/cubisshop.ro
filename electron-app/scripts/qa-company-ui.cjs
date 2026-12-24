const { app, BrowserWindow, ipcMain } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
const output = process.env.CUBIS_QA_OUTPUT;
app.commandLine.appendSwitch('force-device-scale-factor','1');
app.setPath('userData',fs.mkdtempSync(path.join(app.getPath('temp'),'cubis-company-')));

async function test() {
  ipcMain.handle('app-update:get-state',()=>({}));
  ipcMain.handle('branding:read',()=>({}));
  ipcMain.handle('phone:request',()=>({
    version:'a'.repeat(64),desktop:true,menu:true,floating:true,floatingDevice:'mobile',floatingPages:'home',
    week:Array.from({length:7},(_,i)=>({open:i<5,from:'09:00',to:'18:00'})),
  }));
  const win = new BrowserWindow({
    width:1440,height:940,show:false,useContentSize:true,
    webPreferences:{partition:'qa-company',preload:path.resolve(__dirname,'../preload.js'),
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
    const spills = await run(`Array.from(document.querySelectorAll('#shop-company-content,dialog[open],.firm-profile,.firm-groups,dialog[open] .firm-scroll'))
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
    window.fx = { saves: [], list: [{
      id:1, legal_name:'Cubis Demo SRL', trade_name:'Cubis Shop', cui:'RO12345678', registration_number:'J40/1234/2026',
      address:'Strada Exemplu 10', city:'București', county:'București', postal_code:'010101', country:'România',
      physical_address:'București și Ilfov', email:'contact@example.com', phone:'0720 000 000', website:'https://cubisshop.ro',
      bank_name:'Banca Transilvania', iban:'RO00BTRL0000000000000000', share_capital:'200 lei', stamp_url:null,
      is_default:true, vat_payer:true, vat_rate:21, whatsapp_enabled:true,
    }] };
    window.AUTH={...window.AUTH,isAdmin:()=>true,isLoggedIn:()=>true,getToken:()=>'qa'};
    window.SHOP_API=new Proxy({
      getCompanySettings: async()=>fx.list[0],
      listCompanySettings: async()=> {
        if(fx.offline) throw new Error('Conexiunea cu magazinul s-a întrerupt.');
        return fx.list.map(item=>({...item}));
      },
      updateCompanySettings: async(id,payload)=>{
        if(fx.fail) throw new Error('Nu am putut salva modificările. Încearcă din nou.');
        fx.saves.push(payload);
        return Object.assign(fx.list.find(item=>item.id===id),payload);
      },
      createCompanySettings: async payload=>{
        if(fx.list.length) throw new Error('O singură firmă permisă');
        fx.list.push({...payload,id:1});
        return fx.list[0];
      },
      deleteCompanySettings:async id=>{fx.list=fx.list.filter(item=>item.id!==id);},
      getDashboardStats:async()=>({recent_orders:[]}),
    },{get:(target,key)=>target[key]||(async()=>[])});
    for(const id of ['startup-loader','auth-overlay']) document.getElementById(id).style.display='none';
    document.querySelectorAll('[data-admin-only]').forEach(x=>{x.hidden=false;x.style.removeProperty('display');});
    window.switchTab('shop-company');
  }.toString()+')()');
  const refresh = '[data-commerce-refresh="shop-company-content"]';
  const edit = '.firm-actions [data-company-open]';
  const set = (selector,value) => run(`(()=>{ const elem=${el(selector)}; elem.value=${JSON.stringify(value)}; elem.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  const close = '#shop-company-modal header [data-firm-close]';
  const save = '#shop-company-save';
  await waitFor(edit);
  assert.equal(await count('[data-company-delete],.shop-receipt-locations,#shop-receipt-location-modal'),0);
  assert.equal(await count('.firm-profile'),1);
  await snap('lista');
  const original=await run('fx.list[0]');
  for(const [tab,button,highlight] of [['phone','phone','phone-highlight'],['whatsapp','wa','wa-highlight']]){
    await run("window.switchTab('shop-"+tab+"')");
    await sleep(220);
    await click('#'+button+'-configure:enabled');
    await waitFor('#shop-company-phone.'+highlight);
    assert.deepEqual(await run('[document.activeElement.id,document.activeElement.selectionStart,document.activeElement.selectionEnd]'),['shop-company-phone',0,12]);
    await snap(tab);
    await click(close);
  }
  await click(edit);
  await waitFor('#shop-company-modal[open]');
  await snap('firma');
  await click('[data-firm-tab=contact]');
  await snap('contact');
  await set('#shop-company-physical-address','Cluj-Napoca și Florești');
  await set('#shop-company-phone','');
  assert.equal(await run(el('#company-wa-switch')+'.disabled'),true);
  assert.equal(await count('#company-wa-switch[aria-checked=false]'),1);
  await set('#shop-company-phone','0720 000 001');
  await click('#company-wa-switch');
  assert.equal(await count('#company-wa-switch[aria-checked=true]'),1);
  await click('[data-firm-tab=documents]');
  await snap('documente');
  await click('#shop-company-vat');
  assert.equal(await count('#shop-company-vat-rate-wrap[hidden]'),1);
  await click('#shop-company-vat');
  await set('#shop-company-vat-rate','105');
  await click('[data-firm-tab=identity]');
  await click(save);
  assert.equal(await count('#firm-documents:not([hidden])'),1);
  await set('#shop-company-vat-rate','21');
  await set('#shop-company-iban','ro00 test');
  await run(`(() => {
    const input=document.querySelector('#shop-company-stamp-input');
    const data=new DataTransfer();
    data.items.add(new File(['test'],'test.txt',{type:'text/plain'}));
    input.files=data.files;input.dispatchEvent(new Event('change'));
  })()`);
  assert.equal(await count('#shop-company-error:not([hidden])'),1);
  await run(`new Promise(resolve=>document.createElement('canvas').toBlob(blob=>{
    const input=document.querySelector('#shop-company-stamp-input');
    const data=new DataTransfer();data.items.add(new File([blob],'test.png',{type:'image/png'}));
    input.files=data.files;input.dispatchEvent(new Event('change'));resolve();
  }))`);
  await waitFor('#shop-company-stamp-preview img');
  await click('#shop-company-stamp-remove');
  await run('fx.fail=true');
  await click(save);
  assert.equal(await count('#shop-company-error:not([hidden])'),1);
  await run('fx.fail=false');
  await click(save);
  await waitFor(edit);
  const [data]=await run('fx.saves');
  assert.equal(data.iban,'RO00TEST');
  assert.equal(data.physical_address,'Cluj-Napoca și Florești');
  assert.equal(data.remove_stamp,true);
  assert.equal(data.phone,'0720 000 001');
  assert.equal('whatsapp_enabled' in data,false);
  await click('[data-section=contact]');
  assert.equal(await count('#firm-contact:not([hidden])'),1);
  await click('#company-wa-switch');
  await click(save);
  await waitFor(edit);
  assert.equal(await run('fx.saves[1].whatsapp_enabled'),false);
  await run('fx.list.push({...fx.list[0],id:2,is_default:false,legal_name:"Firma secundară SRL",trade_name:"Exemplu",cui:"",iban:""})');
  await click(refresh);
  const remove='[data-company-delete="2"]';
  await click(remove);
  await snap('confirmare');
  await click('#shop-company-confirm [data-firm-close]');
  assert.equal(await count('.firm-profile'),2);
  await click(remove);
  await click('#firm-delete-confirm');
  await waitFor(edit);
  assert.equal(await run('fx.list.length'),1);
  await run('fx.list=[]');
  await click(refresh);
  await waitFor('.firm-empty');
  await snap('configurare');
  await click('.firm-empty button');
  await click('[data-firm-tab=contact]');
  await click(save);
  assert.equal(await count('#firm-identity:not([hidden])'),1);
  await set('#shop-company-legal-name','Cubis Demo SRL');
  await click(save);
  await waitFor(edit);
  assert.equal(await run('fx.list.length'),1);
  await run('fx.offline=true');
  await click(refresh);
  await waitFor('#shop-company-content .shop-commerce-error');
  await run('fx.offline=false');
  await click(refresh);
  await waitFor(edit);
  await click(edit);
  await click(close);
  assert.equal(await count('dialog[open]'),0);
  await run('fx.list=['+JSON.stringify(original)+']');
  await click(refresh);
  await waitFor(edit);
  if(output) await sleep(3500);
  for (const width of [1280,1080,900,720]) {
    win.setContentSize(width,760);
    await sleep(220);
    await snap('laptop-'+width);
    await click('[data-section=documents]');
    await run("document.querySelector('.firm-scroll').scrollTop=9999");
    assert.ok(await run(el('.firm-stamp')+'.getBoundingClientRect().bottom<='+el('#shop-company-form footer')+'.getBoundingClientRect().top'));
    await snap('laptop-'+width+'-documente');
    await click(close);
  }
  assert.deepEqual(errors,[]);
  console.log('Company UI OK');
}
app.whenReady().then(test).then(()=>app.exit(0)).catch(e=>{console.error(e); app.exit(1);});
