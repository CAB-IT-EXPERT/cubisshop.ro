const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { request, editorHtml, loadPreviewIcons } = require('../../shared/catalog-filters');

const context = { token:'test-session', base:'https://shop.example/shop-api', preview:{ host:'127.0.0.1', key:'local-test' } };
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
  const preview = {...context.preview, fetch:transport};
  const read = () => request({...context,preview}, message);
  const first = await read();
  assert.equal(first.attributesUnavailable,true);
  assert.equal(first.products[0].specifications.length,16);
  partial = false;
  const next = await read();
  assert.equal(next.attributesUnavailable,false);
  assert.deepEqual(next.products[0].specifications,specs);
});

test('Preview only reads from the public catalog, with no CRM token sent to the local draft server', async t => {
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
  assert.equal(loaded.local, true);
  assert.equal(loaded.products[0].name, 'Produs');
  assert.equal(loaded.products[0].unrelated, undefined);
  assert.equal(loaded.categories[0].name, 'Piese');
  assert.equal(calls.length, 3);
  assert.ok(calls.every(({opts})=>!opts.headers && !opts.body));
  const save = {...message, type:'save', version:loaded.version, settings:{global:[], categories:{}}};
  const result = await request(context, save);
  assert.equal(result.local, true);
  assert.equal(calls.length, 4);
  const {url,opts} = calls.at(-1);
  assert.equal(url, 'http://127.0.0.1:4175/catalog-filters-api.php');
  assert.equal(opts.headers['X-Filter-Preview'], context.preview.key);
  assert.equal(opts.method, 'POST');
  assert.deepEqual(JSON.parse(opts.body), {version:'v1',settings:save.settings});
  assert.ok(!JSON.stringify(calls).includes(context.token));
});

test('Missing preview key and stale drafts do not fall back to a live save', async t => {
  const send = t.mock.method(global, 'fetch', async () => Response.json({error:'Conflict'},{status:409}));
  const save = { ...message,type:'save',version:'older',settings:{} };
  const error = await request({...context, preview:{host:'127.0.0.1'}},save);
  assert.ok(error.error);
  assert.equal(send.mock.callCount(),0);
  const result = await request(context,save);
  assert.ok(result.conflict);
  assert.equal(result.error, 'Conflict');
  assert.equal(send.mock.callCount(),1);
});

test('Desktop preview can retry, open the icon library and save without renderer fetch or a new main process', async t => {
  const renderer = t.mock.method(global, 'fetch', () => { throw new Error('Unexpected renderer request'); });
  const calls = [];
  let online = false;
  const transport = async (url, opts) => {
    calls.push({url, opts});
    if (url.endsWith('publicCatalogFilters')) return Response.json({categories:[]});
    if (url.endsWith('publicProducts')) return Response.json([{id:'42'}]);
    if (!online) throw Object.assign(new Error('offline'), {name:'FetchError'});
    if (url.includes('?library=')) return Response.json({items:[{key:'lucide:camera'}]});
    return Response.json({version:opts.method === 'POST' ? 'v2' : 'v1',settings:null});
  };
  const preview = {...context.preview, fetch:transport};
  const desktop = {...context, preview};
  assert.match((await request(desktop,message)).error, /serverul local/);
  online = true;
  const loaded = await request(desktop,message);
  assert.equal(loaded.products[0].id, '42');
  const page = await loadPreviewIcons(preview.host, 'foto', '', 1, transport);
  assert.equal(page.items[0].key, 'lucide:camera');
  const saved = await request(desktop,{...message,type:'save',version:loaded.version,settings:{}});
  assert.equal(saved.version,'v2');
  assert.deepEqual(calls.filter(c=>c.opts.method==='POST').map(c=>c.url), ['http://127.0.0.1:4175/catalog-filters-api.php']);
  assert.equal(renderer.mock.callCount(),0);
  assert.ok(!JSON.stringify(calls).includes(context.token));
});

test('Picker searches the local library and transfers icons separately from settings', async t => {
  const calls = [];
  const icons = {'lucide:camera':'data:image/svg+xml;base64,cGlj'};
  const uploads = {['upload-' + 'b'.repeat(32) + '.png']:'data:image/png;base64,cG5n'};
  t.mock.method(global, 'fetch', async (url, opts) => {
    calls.push({url, opts});
    if (url.includes('?library=')) return Response.json({items:[{key:'lucide:camera'}]});
    if (url.endsWith('publicCatalogFilters')) return Response.json({categories:[]});
    if (url.endsWith('publicProducts')) return Response.json([]);
    return Response.json({version:'v2',settings:null,icons});
  });
  const library = await loadPreviewIcons(context.preview.host, 'cameră & foto', 'photo', 2);
  assert.equal(library.items[0].key,'lucide:camera');
  const url = new URL(calls[0].url);
  assert.equal(url.origin,'http://127.0.0.1:4175');
  assert.equal(url.searchParams.get('q'),'cameră & foto');
  assert.equal(url.searchParams.get('page'),'2');
  assert.deepEqual((await request(context, message)).icons, icons);
  const settings = {global:[{id:'brand', icon:Object.keys(uploads)[0]}],categories:{}};
  await request(context, {...message,type:'save',version:'v2',settings,uploads});
  assert.deepEqual(JSON.parse(calls.at(-1).opts.body), {version:'v2',settings,uploads});
  assert.ok(!JSON.stringify(calls).includes(context.token));
});
