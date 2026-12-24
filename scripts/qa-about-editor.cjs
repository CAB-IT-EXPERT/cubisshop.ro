// Run with Node and playwright-core on a machine with Chrome. No server, credentials or writes.
const {chromium} = require('playwright-core');
const path = require('node:path');
const assert = require('node:assert/strict');

async function run() {
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--disable-extensions','--disable-background-networking']});
  try {
    const page = await browser.newPage();
    await page.route('**/*',route => route.abort());
    await page.addScriptTag({path:path.resolve(__dirname,'../website/cubis-about-view.js')});
    const result = await page.evaluate(async () => {
      const view = window.CubisAbout;
      const host = document.createElement('main');
      const company = { phone:'0720 000 000',email:'test@example.invalid',whatsapp_number:'40720000000' };
      const totals = { buttons:0,tables:0,images:0,lists:0,dividers:0 };
      const check = (v,reason) => { if (!v) throw Error(reason + ' ' + JSON.stringify(totals)); };
      const both = [true,false];
      const values = {url:'/contact',email:'mailto:test@example.invalid',phone:'tel:0720000000',whatsapp:'https://wa.me/40720000000'};
      for (const [action,href] of Object.entries(values)) for (const icon of ['',...Object.keys(view.icons)])
        for (const variant of ['solid','plain','outline']) for (const before of both) for (const newTab of both) {
          const item = view.action('Contact','/contact',{action,icon,variant,before,newTab});
          const a = view.actionNode(item,0,false,'mobile',company);
          check(a.getAttribute('href') === href && a.classList.contains('ab-'+variant),'Action or appearance');
          check(!newTab ? !a.target : a.target === '_blank' && a.rel === 'noopener noreferrer','Target');
          check(a.querySelector('span').textContent === 'Contact' && !a.querySelector('[contenteditable]'),'Label');
          if (icon) check((before ? a.firstChild:a.lastChild).querySelector('path').getAttribute('d') === view.icons[icon],'Icon');
          else check(!a.querySelector('svg'),'Unexpected icon');
          totals.buttons++;
        }
      for (let r=1;r<=30;r++) {
        for (let c=1;c<=8;c++) for (const header of both) for (const stripes of both) for (const borders of both) {
          const rows = Array.from({length:r},() => Array.from({length:c},() => []));
          rows[r-1][c-1]=[{text:'Ultima',mobile:{size:14},link:'/contact'}];
          const grid = view.tableNode({rows,header,stripes,borders,color:'#eeeeee'},false,'mobile').querySelector('table');
          check(grid.rows.length===r && grid.rows[r-1].cells.length===c,'Cell count');
          check(grid.querySelectorAll('th').length===(header ? c:0),'Header');
          check(grid.classList.contains('ab-stripes')===stripes && grid.classList.contains('ab-borders')===borders,'Style');
          const last = grid.rows[r-1].cells[c-1].firstChild;
          check(last.textContent==='Ultima' && last.style.fontSize === '14px' && last.getAttribute('href')==='/contact','Cell contents');
          totals.tables++;
        }
        await new Promise(resolve=>setTimeout(resolve,5));
      }
      for (const kind of ['disc','circle','square','check','decimal','lower-alpha','upper-roman'])
        for (let indent=0;indent<=4;indent++) for (const device of ['mobile','desktop']) for (const linked of both) {
          const text = [{text:'Text',mobile:{size:12},desktop:{size:20},link:linked?'/magazin':undefined}];
          const block = view.section({title:view.runs('Titlu'),list:{kind,items:[{indent,text}]}});
          const node = view.render(host,{blocks:[block]},{device});
          check(node.querySelector('li').style.marginInlineStart===Number((indent*1.4).toFixed(1))+'em','List indentation');
          check(node.querySelector('.ab-item').firstChild.style.fontSize===(device==='mobile'?'12px':'20px'),'List style');
          check(!!node.querySelector('li a')===linked,'List link');
          check(node.querySelector('.ab-list').style.listStyleType===(kind==='check'?'none':kind),'List marker');
          totals.lists++;
        }
      for (const kind of ['solid','dotted','dashed','double','space']) for (let size=1;size<=12;size++)
        for (const gap of [2,35,100]) for (const width of [10,55,100]) {
          const div = view.dividerNode({kind,size,gap,width,color:'#045abd'});
          check(div.style.marginBlock===gap+'px' && div.style.width===width+'%','Spacing');
          if (kind!=='space') check(div.style.borderTopStyle===kind && div.style.borderTopWidth===size+'px','Rule style');
          else check(!div.style.borderTop,'Invisible divider');
          totals.dividers++;
        }
      const figure = view.picture(view.photo('cover'),{cover:'data:,'});
      for (const ratio of ['auto','1:1','4:3','3:2','16:9','21:9','3:4'])
        for (const position of ['left','right','bottom','top']) for (const width of [20,75,100])
          for (const zoom of [100,150,300]) for (const x of [0,50,100]) for (const y of [0,50,100]) {
            const image = {...view.photo('cover'),ratio,position,zoom,width,x,y};
            const block = view.section({title:view.runs('Titlu'),image});
            const row = view.render(host,{blocks:[block]},{cover:'data:,'}).querySelector('.ab-section');
            check(row.classList.contains('ab-'+position),'Position');
            view.applyPhoto(figure,image);
            const img = figure.querySelector('img');
            check(figure.style.width===width+'%' && img.style.transform==='scale('+zoom/100+')','Image width / zoom');
            check(img.style.objectPosition===x+'% '+y+'%' && img.style.transformOrigin===img.style.objectPosition,'Image pan');
            check(figure.firstChild.style.aspectRatio===ratio.replace(':',' / '),'Aspect ratio');
            totals.images++;
          }
      return totals;
    });
    console.log(result);
    assert.deepEqual(result,{buttons:1008,tables:1920,images:2268,lists:140,dividers:540});
    await page.close();
    await smoke(browser);
  } finally { await browser.close(); }
}

// The real sandbox sends document data to a test-only in-memory parent.
async function smoke(browser) {
  const page = await browser.newPage({viewport:{width:1180,height:840}});
  const failures = [];
  page.on('pageerror', e => failures.push(e.message));
  page.setDefaultTimeout(5000);
  await page.route('**/*',route => route.abort());
  // A routed origin gives Chromium an isolated parent for the sandboxed srcdoc.
  const wrapper = 'http://localhost:4173/qa-editor';
  await page.route(wrapper,route=>route.fulfill({
    contentType:'text/html',
    body:'<style>*{margin:0}iframe{display:block;width:100vw;height:100vh;border:0}</style><iframe sandbox="allow-scripts"></iframe>',
  }));
  await page.goto(wrapper);
  await page.evaluate(html => {
    const frame = document.querySelector('iframe');
    let documentData = null;
    window.addEventListener('message',({source,data}) => {
      if (source !== frame.contentWindow || !['load','save'].includes(data.type)) return;
      if (data.type === 'save') documentData = data.page;
      source.postMessage({ source:'cubis-about-app',type:data.type,company:{},page:documentData,version:'test' },'*');
    });
    frame.srcdoc=html;
  },require('../shared/about').html());
  const editor=page.frameLocator('iframe');
  const get=selector=>editor.locator(selector).first();
  const cmd=name=>get('[data-cmd="'+name+'"]:visible').click();
  const pick=name=>get('#content [aria-label="'+name+'"]').click();
  const apply=()=>get('#accept').click();
  await get('.ab-hero').waitFor();
  await cmd('navigate');
  await pick('Subtitlu');
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText('Un subtitlu nou');
  await cmd('scope');
  await pick('Mobil');
  await cmd('size');
  await pick('18');
  await cmd('buttons');
  await get('#new-button').click();
  await get('#label').fill('Contact');
  await apply();
  await get('[data-index="1"] .ab-body').fill('Zona de livrare\nAsistență');
  await cmd('list');
  await pick('✓  Bife');
  await cmd('sort');
  await pick('A la Z');
  assert.equal(await get('.ab-item').textContent(),'Asistență');
  await cmd('add');
  await pick('Tabel');
  await pick('Adaugă coloană');
  await apply();
  await get('td').fill('Un test');
  await cmd('add');
  await pick('Despărțitor');
  await get('#rule-kind').selectOption('dotted');
  await apply();
  await cmd('css');
  await get('#code').fill('body {color:red}');
  await apply();
  assert.ok(await get('#invalid').isVisible());
  await get('#code').fill('.titlu {color:#13579a}');
  await apply();
  await cmd('merchant');
  await cmd('save');
  await get('#state.done').waitFor();
  await cmd('more');
  await pick('Reîncarcă');
  await get('.ab-section').waitFor();
  await page.setViewportSize({width:350,height:775});
  await cmd('preview');
  await cmd('phone');
  assert.equal(await get('.ab-hero .ab-body').textContent(),'Un subtitlu nou');
  assert.equal(await get('.ab-hero .ab-body span').evaluate(n=>n.style.fontSize),'18px');
  assert.equal(await get('.ab-hero .ab-title').evaluate(n=>getComputedStyle(n).color),'rgb(19, 87, 154)');
  assert.equal(await editor.locator('.ab-hero a.ab-cta').count(),2);
  assert.equal(await editor.locator('th').count(),3);
  assert.equal(await get('td').textContent(),'Un test');
  assert.equal(await editor.locator('.ab-merchant').count(),0);
  assert.equal(await get('.ab-divider').evaluate(n=>n.style.borderTopStyle),'dotted');
  await cmd('desktop');
  assert.equal(await get('.ab-hero .ab-body span').evaluate(n=>n.style.fontSize),'');
  assert.deepEqual(failures,[]);
  console.log('Editor: responsive styling, actions, lists, tables, divider, CSS isolation and reload OK');
}
run().catch(error=>{console.error(error);process.exitCode=1;});
