const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { editorHtml } = require('../../shared/catalog-filters');

// Run the actual packaged editor, including preview and rule actions, without a CRM session.
function editor(settings, products = [
  { id:'1', category_id:'child', category_ids:['root','child'], specifications:[{label:'Material',value:'Cupru'}] },
  { id:'2', category_id:'other', specifications:[{label:'Material',value:'Plastic'}] },
]) {
  const elements = new Map();
  const element = key => {
    if (!elements.has(key)) elements.set(key, {
      value:'', parentElement:{}, dataset:{}, addEventListener(){}, setAttribute(){}, replaceChildren(){}, scrollIntoView(){},
      querySelectorAll:()=>[], querySelector:()=>null, focus(){},
      showModal(){ this.open = true; }, close(){ this.open = false; },
    });
    return elements.get(key);
  };
  element('by-page').hidden = true;
  for (const id of ['edit','visibility']) element(id).querySelector = () => element('scroll');
  const handlers = {};
  const context = vm.createContext({
    setInterval(){}, window:{addEventListener(){},parent:{postMessage(){}}},
    document:{getElementById:element,querySelector:element,querySelectorAll:()=>[],
      addEventListener(type,fn){ handlers[type] = fn; }},
  });
  const html = editorHtml();
  const run = script => vm.runInContext(script,context);
  run(html.slice(html.indexOf('<script>')+8,html.indexOf('</script>')));
  handlers.message({data:{source:'cubis-filters-app',type:'load',settings,version:'v1',products,
    categories:[{id:'root',name:'Piese'},{id:'child',name:'Mufe',parent_id:'root'},{id:'other',name:'Accesorii'}]}});
  const action = (action,index,key) => handlers.click({target:{closest:()=>({dataset:{action,index,key},getAttribute:()=>null})}});
  const read = () => JSON.parse(run('JSON.stringify(config)'));
  const visit = id => {
    run(`selectScope(${JSON.stringify(id)});setRulesView(true)`);
    return element('sample').innerHTML;
  };
  const change = value => {
    const changed = run(`changePageRule(pageEntries.find(e=>e.item.attribute==="Material"),${JSON.stringify(value)})`);
    run('render()');
    return changed;
  };
  return {run,read,visit,action,change,element};
}

test('Simplification uses the current category as an example and changes only the chosen list', () => {
  const ui = editor(undefined, [
    {category_id:'child', brands:[{name:'G2'},{name:'G2'}], manufacturer_name:'KuKirin'},
    {category_id:'other', brands:[{name:'X5'}], manufacturer_name:'Insta360'},
  ]);
  const initial = ui.read();
  assert.equal(ui.run('scope'),'root');
  assert.equal(ui.run('dirty()'),false);
  assert.equal(ui.element('simple-rows').innerHTML.match(/aria-checked="true"/g).length,3);
  assert.match(ui.element('sample').innerHTML,/Mufe|G2|KuKirin/);
  assert.doesNotMatch(ui.element('sample').innerHTML,/Accesorii|X5|Insta360/);
  for (const [key,label] of [['category','Accesorii'],['brand','X5'],['manufacturer','Insta360']]) {
    ui.action('simplify',null,key);
    assert.deepEqual(ui.read().global.filter(row=>row.valueScope).map(row=>row.id),[key]);
    assert.ok(ui.element('sample').innerHTML.includes(label));
    const saved = ui.read();
    assert.deepEqual(editor(saved).read(),saved);
    ui.action('simplify',null,key);
    assert.deepEqual(ui.read(),initial);
    assert.equal(ui.run('dirty()'),false);
  }
  assert.doesNotMatch(ui.visit('child'),/data-id="category"/);
  assert.deepEqual(ui.read(),initial);
});

test('A legacy API cannot silently discard a changed option scope', () => {
  const ui = editor();
  ui.action('simplify',null,'brand');
  ui.action('save');
  assert.match(ui.element('status').textContent,/Serverul nu acceptă/);
  assert.equal(ui.run('busy'),null);
  assert.equal(ui.run('dirty()'),true);
  ui.run('supportsValueScope = true');
  ui.action('save');
  assert.equal(ui.run('busy'),'save');
  ui.run('receive({data:{source:"cubis-filters-app",type:"save",version:"v2",settings:defaultFilters()}})');
  assert.equal(ui.run('dirty() && conflict'),true);
  assert.match(ui.element('status').textContent,/nu a păstrat/);
});

function imported() {
  const ui = editor();
  ui.action('import');
  ui.action('apply');
  return ui;
}

test('Import preserves existing rules and persists only one source, including for future products', () => {
  const ui = editor();
  ui.action('visibility',1);
  ui.action('shop');
  ui.action('apply-visibility');
  const before = ui.read();
  ui.action('import');
  ui.action('apply');
  const saved = ui.read();
  assert.deepEqual(saved.global.slice(0,5),before.global);
  assert.equal(saved.global.length,6);
  assert.deepEqual(saved.global[5].visibility,{shop:false,categories:true,rules:[]});
  assert.equal(saved.global[5].allAttributes,true);
  assert.deepEqual(saved.global[5].excluded,[]);
  assert.doesNotMatch(JSON.stringify(saved),/Material|Cupru/);
  assert.doesNotMatch(ui.visit(''),/Material/);
  assert.match(ui.visit('root'),/Cupru/);
  assert.equal(ui.run('pageCounts.get("root")'),1,'secondary and primary membership count once');
  const later = editor(saved,[{id:'3',category_id:'child',specifications:[{label:'Montaj',value:'Magnetic'}]}]);
  assert.match(later.visit('child'),/Magnetic/);
  assert.doesNotMatch(later.visit('other'),/Montaj|Material/);
  assert.deepEqual(later.read(),saved);
});

test('A per-page exception changes only one source, supports descendants and can return to automatic', () => {
  const ui = imported();
  const initial = ui.read();
  ui.visit('root');
  assert.equal(ui.change('hide-page'),true);
  assert.doesNotMatch(ui.visit('root'),/Material/);
  assert.match(ui.visit('child'),/Cupru/);
  assert.match(ui.visit('other'),/Plastic/);
  assert.doesNotMatch(ui.visit(''),/Plastic|Cupru/);
  ui.visit('root');
  ui.change('hide-tree');
  assert.doesNotMatch(ui.visit('child'),/Cupru/);
  ui.change('show-page');
  assert.match(ui.visit('child'),/Cupru/);
  assert.equal(ui.read().global.length,7);
  const reopened = editor(ui.read());
  assert.doesNotMatch(reopened.visit('root'),/Cupru/);
  assert.match(reopened.visit('child'),/Cupru/);
  reopened.action('reset-attribute',6);
  reopened.action('proceed');
  assert.deepEqual(reopened.read(),initial);
});

test('Page buttons hide a single branch and undo the override without leaving a detached attribute', () => {
  const ui = imported();
  const initial = ui.read();
  ui.visit('root');
  const material = () => ui.run('pageEntries.findIndex(e=>e.item.attribute==="Material")');
  ui.action('set-page-mode',material(),'hide-page');
  assert.match(ui.element('page-results').innerHTML,/Doar aici/);
  assert.match(ui.visit('child'),/Cupru/);
  ui.visit('root');
  ui.run('setPageMode(pageEntries.findIndex(e=>e.item.attribute==="Material"),"hide-tree",true)');
  assert.doesNotMatch(ui.visit('child'),/Cupru/);
  assert.match(ui.visit('other'),/Plastic/);
  ui.visit('root');
  ui.action('set-page-mode',material(),'default');
  assert.deepEqual(ui.read(),initial);
  assert.match(ui.visit('child'),/Cupru/);
});

test('Inspecting an automatic rule leaves it intact. A product threshold detaches only that attribute', () => {
  const ui = imported();
  ui.visit('root');
  const initial = ui.read();
  const index = ui.run('pageEntries.findIndex(e=>e.item.attribute==="Material")');
  ui.action('rule-details',index);
  ui.action('apply-visibility');
  assert.deepEqual(ui.read(),initial);
  ui.action('rule-details',index);
  ui.action('criteria');
  ui.element('minimum').oninput({target:{value:'2'}});
  ui.action('apply-visibility');
  assert.equal(ui.read().global.at(-1).visibility.criteria.minimum,2);
  assert.deepEqual(ui.read().global[5],initial.global[5]);
  assert.doesNotMatch(ui.visit('root'),/Cupru/);
  assert.match(ui.element('page-results').innerHTML,/Sub pragul/);
});

test('A filter created from a selected page starts on that page only, without modifying the list', () => {
  const ui = imported();
  ui.visit('child');
  const before = ui.read();
  ui.action('add');
  assert.deepEqual(JSON.parse(ui.run('JSON.stringify(editing.visibility)')),
    {shop:false,categories:false,rules:[{id:'child',scope:'page',show:true}]});
  ui.action('cancel');
  assert.deepEqual(ui.read(),before);
  ui.visit('');
  ui.action('add');
  assert.equal(ui.run('editing.visibility.shop && !editing.visibility.categories'),true);
});
