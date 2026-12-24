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
      source.postMessage({ source:'cubis-about-app',type:data.type,company:{legal_name:'Test'},page:documentData,version:'test' },'*');
    });
    frame.srcdoc=html;
  },require('../shared/about').html());
  const editor=page.frameLocator('iframe');
  const get=selector=>editor.locator(selector).first();
  const cmd=name=>get('[data-cmd="'+name+'"]:visible').click();
  const pick=name=>get('#content [aria-label="'+name+'"]').click();
  const apply=()=>get('#accept').click();
  const checkSelected = async kind => {
    assert.equal(await editor.locator('#canvas .chosen').count(),1);
    assert.equal(await get('#canvas .chosen').evaluate(n=>n.dataset.field || n.dataset.pick),kind);
    assert.equal(await get('#focus-label').getAttribute('data-kind'),kind);
    const showSectionTools = kind === 'section' || kind === 'merchant';
    assert.equal(await get('#element-actions').evaluate(n=>n.hidden),showSectionTools,kind);
    assert.equal(await editor.locator('#canvas .ab-actions:visible').count(),showSectionTools ? 1 : 0,kind);
    if (showSectionTools) assert.ok(await get('#canvas .chosen > .ab-actions').isVisible());
    assert.equal(await get('#modal').isVisible(),false);
  };
  const order=()=>editor.locator('#canvas .ab-page > section').evaluateAll(nodes=>nodes.map(el=>el.dataset.index||'merchant'));
  const checkPreview=async () => {
    assert.equal(await get('#element-actions').isVisible(),false);
    assert.equal(await editor.locator('#canvas .chosen,#canvas [data-pick],#canvas [data-field]').count(),0);
    const icons = await editor.locator('#newsletter-preview [data-icon]').evaluateAll(nodes=>nodes.map(n=>n.querySelectorAll('svg').length));
    assert.deepEqual(icons,[1,1,1,1,1]);
  };
  await get('.ab-hero').waitFor();
  await checkSelected('title');
  assert.equal(await get('#editing-field').textContent(),'Titlu H1');
  await get('.ab-hero .ab-picture').click();
  await checkSelected('image');
  await get('#context-action').click();
  await get('#crop-zoom').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await get('#crop-zoom').evaluate(n=>n.style.getPropertyValue('--progress')),'0.5%');
  await get('#cancel').click();
  await get('.ab-hero .ab-button').click();
  await checkSelected('button');
  await page.keyboard.press('Escape');
  await checkSelected('cta');
  await get('#selection-path [data-kind=section]').click();
  await checkSelected('section');
  await get('[data-index="2"] .ab-title').click();
  assert.equal(await get('#editing-field').textContent(),'Titlu H2');
  await get('[data-index="2"]').click({position:{x:10,y:50}});
  await checkSelected('section');
  await get('.active .ab-title').click();
  await checkSelected('title');
  await page.keyboard.press('Escape');
  await checkSelected('section');
  await get('#selection-children [data-kind=icon]').click();
  await checkSelected('icon');
  await get('.active .ab-tag').click();
  await checkSelected('section');
  await get('.active .ab-link').click();
  await checkSelected('body');
  assert.equal(await get('#editing-field').textContent(),'Link în text');
  await get('#context-action').click();
  assert.equal(await get('#content input').inputValue(),'/urmarire-comanda');
  await get('#cancel').click();
  await get('.ab-merchantTitle').click();
  await checkSelected('merchantTitle');
  await page.keyboard.press('Escape');
  await checkSelected('merchant');
  assert.ok(await get('[data-cmd=save]').isDisabled());
  const tool=name=>get('#element-actions [data-element-action="'+name+'"]').click();
  const parts=()=>editor.locator('[data-index="1"] [data-part]').evaluateAll(nodes=>nodes.map(n=>n.dataset.part));
  const heading='[data-index="1"] .ab-title';
  const paragraph='[data-index="1"] .ab-body';
  const words=await get(paragraph).textContent();
  await get(heading).click();
  await tool('lower');
  assert.deepEqual(await parts(),['icon','body','title']);
  await tool('remove');
  await apply();
  assert.equal(await editor.locator(heading).count(),0);
  assert.equal(await get(paragraph).textContent(),words);
  await cmd('undo');
  await checkSelected('title');
  await tool('duplicate');
  assert.equal(await editor.locator(heading).count(),2);
  await tool('hide');
  await cmd('preview');
  assert.equal(await editor.locator(heading).count(),1);
  await cmd('edit');
  await tool('hide');
  await tool('move');
  await get('#content .choices button:last-child').click();
  await pick('La început');
  assert.equal(await editor.locator('[data-index="2"] .ab-title').count(),2);
  await cmd('undo');
  await cmd('undo');
  await cmd('undo');
  await cmd('undo');
  await cmd('undo');
  assert.deepEqual(await parts(),['icon','title','body']);
  assert.ok(await get('[data-cmd=save]').isDisabled());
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
  await get('.ab-item').click();
  await checkSelected('item');
  await page.keyboard.press('Escape');
  await checkSelected('list');
  await cmd('add');
  await pick('Tabel');
  await pick('Adaugă coloană');
  await apply();
  await get('td').fill('Un test');
  await checkSelected('cell');
  await get('#selection-path [data-kind=table]').click();
  await checkSelected('table');
  await cmd('add');
  await pick('Despărțitor');
  await get('#rule-kind').selectOption('dotted');
  for (const [key,value] of [['size',10],['width',64],['gap',2]]) {
    await get('#rule-'+key).evaluate((n,v)=>{n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));},value);
  }
  const gaps=()=>get('.ab-divider').evaluate(n=>{
    const r = n.getBoundingClientRect(), row = n.closest('section');
    const a = row.previousElementSibling.getBoundingClientRect(), b = row.nextElementSibling.querySelector('.ab-copy').getBoundingClientRect();
    return [r.top-a.bottom,b.top-r.bottom,r.height,Math.round(r.width*100/row.getBoundingClientRect().width)];
  });
  assert.equal(await get('#rule-demo').evaluate(n=>n.offsetHeight),14);
  await apply();
  for (let i=0;i<3;i++) await get('.active [data-cmd=up]').click();
  assert.deepEqual(await gaps(),[2,2,10,64]);
  for (let i=0;i<3;i++) await get('.active [data-cmd=lower]').click();
  await get('.ab-divider').click();
  await checkSelected('divider');
  await page.keyboard.press('Escape');
  await checkSelected('section');
  await get('.active [data-cmd=lower]').click();
  assert.deepEqual(await order(),['0','1','2','3','merchant','4']);
  await cmd('undo');
  assert.deepEqual(await order(),['0','1','2','3','4','merchant']);
  await cmd('redo');
  await checkSelected('section');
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
  await checkPreview();
  assert.equal(await get('.ab-hero .ab-body').textContent(),'Un subtitlu nou');
  assert.equal(await get('.ab-hero .ab-body span').evaluate(n=>n.style.fontSize),'18px');
  assert.equal(await get('.ab-hero .ab-title').evaluate(n=>getComputedStyle(n).color),'rgb(19, 87, 154)');
  assert.equal(await editor.locator('.ab-hero a.ab-cta').count(),2);
  assert.equal(await editor.locator('th').count(),3);
  assert.equal(await get('td').textContent(),'Un test');
  assert.equal(await editor.locator('.ab-merchant').count(),0);
  assert.equal(await get('.ab-divider').evaluate(n=>n.style.borderTopStyle),'dotted');
  await cmd('desktop');
  await checkPreview();
  assert.equal(await get('.ab-hero .ab-body span').evaluate(n=>n.style.fontSize),'');
  await cmd('edit');
  await cmd('merchant');
  assert.deepEqual(await order(),['0','1','2','3','merchant','4']);
  await cmd('preview');
  for (const device of ['phone','desktop']) {
    await cmd(device);
    assert.deepEqual(await order(),['0','1','2','3','merchant','4']);
    await checkPreview();
  }
  assert.deepEqual(failures,[]);
  console.log('Editor: responsive styling, actions, lists, tables, divider, CSS isolation and reload OK');
}
run().catch(error=>{console.error(error);process.exitCode=1;});
