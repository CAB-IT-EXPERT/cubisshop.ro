const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const vm = require('node:vm');
const { request, editorHtml } = require('../../shared/catalog-filters');

const context = { token:'test-session', base:'https://cubisshop.ro/shop-api' };
const endpoint = context.base + '/catalog-filters-api.php';
const message = { source:'cubis-filters', type:'load' };

test('A fresh catalog supplies new attributes while filter settings keep their revision', async t => {
  let specs = [{label:'Culoare',value:'Negru'}];
  t.mock.method(global,'fetch',async (url, opts) => {
    assert.ok(!opts.headers && !opts.body);
    if (url.endsWith('publicCatalogFilters')) return Response.json({categories:[]});
    if (url.endsWith('publicProducts')) return Response.json([{id:'42'},{id:'43'}]);
    if (url.endsWith('?names=1')) return Response.json({names:[' Înălțime ','inaltime','Material']});
    return Response.json({version:'unchanged',settings:null,specifications:{42:specs,44:[{label:'Hidden',value:'unlisted'}]}});
  });
  const first = await request(context,message);
  assert.deepEqual(first.products.map(p => p.specifications),[specs,[]]);
  specs = [...specs,{label:'Montaj',value:'Magnetic'}];
  const second = await request(context,message);
  assert.equal(first.version,second.version);
  assert.deepEqual(second.products[0].specifications,specs);
  assert.equal(JSON.stringify(second).includes('unlisted'),false);
  const names = await request(context,{...message,type:'names'});
  assert.deepEqual(names.names,[' Înălțime ','Material']);
});

test('Electron and Expo package the current rule evaluator and editor', () => {
  execFileSync(process.execPath,[path.join(__dirname,'../../scripts/build-catalog-filter-editor.cjs'),'--check']);
  assert.match(editorHtml(), /function compileChoice/);
  assert.doesNotMatch(editorHtml(), /X-Auth-Token|X-Filter-Preview|Test local · Modificările apar/);
});

test('Both editors keep all 60 specifications and report temporary gaps on an older catalog', async () => {
  const specs = Array.from({length:60}, (_,i) => ({label:'Atribut '+(i+1),value:String(i)}));
  let partial = true;
  const transport = async url => {
    if (url.endsWith('publicCatalogFilters')) return Response.json({categories:[]});
    if (url.endsWith('publicProducts')) return Response.json([{id:'product'}]);
    return Response.json({version:'v',settings:null,specificationsIncomplete:partial,
      specifications:{product:partial ? specs.slice(0,16) : specs}});
  };
  const read = () => request({...context,send:transport}, message);
  const first = await read();
  assert.equal(first.attributesUnavailable,true);
  assert.equal(first.products[0].specifications.length,16);
  partial = false;
  const next = await read();
  assert.equal(next.attributesUnavailable,false);
  assert.deepEqual(next.products[0].specifications,specs);
});

test('Both editors use the configured server, authenticating only a save', async t => {
  const calls = [];
  t.mock.method(global, 'fetch', async (url, opts) => {
    calls.push({url, opts});
    if (url.endsWith('publicCatalogFilters')) return Response.json({categories:[{id:'p', name:'Piese'}]});
    if (url.endsWith('publicProducts')) return Response.json([{id:'42', name:'Produs', unrelated:'ignored'}]);
    return Response.json({version:'v1',settings:null});
  });
  assert.equal(await request({...context,token:''},message), null);
  assert.equal(await request(context,{...message,type:'unexpected'}), null);
  assert.equal(calls.length, 0);
  const loaded = await request(context,message);
  assert.equal(calls[0].url, endpoint + '?editor=1');
  assert.equal(loaded.products[0].name, 'Produs');
  assert.equal(loaded.products[0].unrelated, undefined);
  assert.equal(loaded.categories[0].name, 'Piese');
  assert.equal(calls.length, 3);
  assert.ok(calls.every(({opts})=>!opts.headers && !opts.body));
  const save = {...message, type:'save', version:loaded.version, settings:{global:[], categories:{}}};
  const result = await request(context, {...save, base:'http://localhost:4175'});
  assert.equal(result.version, loaded.version);
  assert.equal(calls.length, 4);
  const {url,opts} = calls.at(-1);
  assert.equal(url, endpoint);
  assert.equal(opts.headers['X-Auth-Token'], context.token);
  assert.equal(opts.redirect,'error');
  assert.equal(opts.method, 'POST');
  assert.deepEqual(JSON.parse(opts.body), {version:'v1',settings:save.settings});
  assert.ok(!JSON.stringify(result).includes(context.token));
});

test('Missing authentication prevents writes and stale drafts never retry automatically', async t => {
  const send = t.mock.method(global, 'fetch', async () => Response.json({error:'Conflict'},{status:409}));
  const save = { ...message,type:'save',version:'older',settings:{} };
  assert.equal(await request({...context,token:''},save), null);
  assert.equal(send.mock.callCount(),0);
  const result = await request(context,save);
  assert.ok(result.conflict);
  assert.equal(result.error, 'Conflict');
  assert.equal(send.mock.callCount(),1);
});

test('Desktop transport can retry a read and save to the same API as Expo', async t => {
  const renderer = t.mock.method(global, 'fetch', () => { throw new Error('Unexpected renderer request'); });
  const calls = [];
  let online = false;
  const transport = async (url, opts) => {
    calls.push({url, opts});
    if (url.endsWith('publicCatalogFilters')) return Response.json({categories:[]});
    if (url.endsWith('publicProducts')) return Response.json([{id:'42'}]);
    if (!online) throw Object.assign(new Error('offline'), {name:'FetchError'});
    return Response.json({version:opts.method === 'POST' ? 'v2' : 'v1',settings:null});
  };
  const desktop = {...context, send:transport};
  assert.match((await request(desktop,message)).error, /conexiunea la magazin/);
  online = true;
  const loaded = await request(desktop,message);
  assert.equal(loaded.products[0].id, '42');
  const saved = await request(desktop,{...message,type:'save',version:loaded.version,settings:{}});
  assert.equal(saved.version,'v2');
  assert.deepEqual(calls.filter(c=>c.opts.method==='POST').map(c=>c.url), [endpoint]);
  assert.equal(renderer.mock.callCount(),0);
  assert.ok(calls.every(c => c.url.startsWith(context.base+'/')));
});

test('Editors receive icons on load and transfer uploads separately from settings', async t => {
  const calls = [];
  const icons = {'lucide:camera':'data:image/svg+xml;base64,cGlj'};
  const uploads = {['upload-' + 'b'.repeat(32) + '.png']:'data:image/png;base64,cG5n'};
  t.mock.method(global, 'fetch', async (url, opts) => {
    calls.push({url, opts});
    if (url.endsWith('publicCatalogFilters')) return Response.json({categories:[]});
    if (url.endsWith('publicProducts')) return Response.json([]);
    return Response.json({version:'v2',settings:null,icons});
  });
  assert.deepEqual((await request(context, message)).icons, icons);
  const settings = {global:[{id:'brand', icon:Object.keys(uploads)[0]}],categories:{}};
  await request(context, {...message,type:'save',version:'v2',settings,uploads});
  assert.deepEqual(JSON.parse(calls.at(-1).opts.body), {version:'v2',settings,uploads});
  assert.equal(calls.at(-1).url,endpoint);
  assert.equal(calls.at(-1).opts.headers['X-Auth-Token'],context.token);
});

test('Revision checks never send drafts or load the full product catalog', async t => {
  const spy = t.mock.method(global,'fetch',async () => Response.json({version:'next',settings:{global:[]}}));
  const reply = await request(context,{...message,type:'check',version:'older',settings:{private:'draft'}});
  assert.equal(spy.mock.callCount(),1);
  const [url,opts] = spy.mock.calls[0].arguments;
  assert.equal(url,endpoint);
  assert.equal(opts.cache,'no-store');
  assert.equal(opts.headers,undefined);
  assert.equal(opts.body,undefined);
  assert.deepEqual(reply,{source:'cubis-filters-app',type:'check',version:'next',previous:'older'});
});

test('An open editor refreshes clean copies and keeps unfinished forms or stale drafts intact', () => {
  const html = editorHtml();
  const code = html.slice(html.indexOf('let checking = false;'), html.indexOf('window.addEventListener("message", receive)'));
  const calls = [];
  const ctx = {
    document: { hidden:false, querySelector:() => ctx.dialog },
    version:'r1', busy:null, conflict:false, dirty:()=>ctx.draft,
    transact:type => calls.push(type), send:type => calls.push(type), update:()=>calls.push('warning'),
  };
  const receive = vm.runInNewContext(code + '\nreceive',ctx);
  const reply = (type,extra={}) => receive({data:JSON.stringify({source:'cubis-filters-app',type,...extra})});
  const check = () => reply('check',{previous:'r1',version:'r2'});
  reply('sync');
  reply('sync');
  check();
  assert.deepEqual(calls.splice(0),['check','load']);
  ctx.version = 'r3';
  check();
  assert.equal(calls.length,0,'ignore the reply to a check made before the last save');
  ctx.version = 'r1';
  for (const draft of [true,false]) {
    ctx.conflict = false;
    ctx.draft = draft;
    ctx.dialog = !draft;
    reply('sync');
    check();
    assert.equal(ctx.conflict,true);
    assert.deepEqual(calls.splice(0),['check','warning']);
  }
});
