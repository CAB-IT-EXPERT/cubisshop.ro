import test from "node:test";
import assert from "node:assert/strict";
import { catalogOptions, categoryOptions, compileChoice, customOptions, defaultFilters, filterPriceCeiling, filterScope, filtersForPage, limitedOptions, productFacts } from "../cubis-filter-rules.mjs";

const categories = [
  { id: "scooters", name: "Trotinete" },
  { id: "parts", name: "Piese", parent_id: "scooters" },
  { id: "levers", name: "Manete", parent_id: "parts" },
  { id: "cameras", name: "Camere" },
];
test("Compatibility uses the singular for new and existing presets, preserving custom names", () => {
  const brand = defaultFilters().global.find(row => row.id === "brand");
  assert.equal(brand.label, "Compatibilitate");
  for (const label of ["Compatibilități", "COMPATIBILITATI", "Modele acceptate"]) {
    const saved = { ...brand, label };
    const [row] = filtersForPage([saved], "parts", categories, []);
    assert.equal(row.label, label === "Modele acceptate" ? label : "Compatibilitate");
    assert.equal(saved.label, label);
  }
  const [generated] = filtersForPage([{ id:"specs", allAttributes:true, enabled:true }], "", categories,
    [{ specifications:[{ label:"Compatibilități", value:"Camera X6" }] }]);
  assert.equal(generated.label, "Compatibilitate");
  assert.equal(generated.attribute, "Compatibilități");
});

test("Only expanded custom sources need a second pass. Counts and matches always stay local", () => {
  const local = {name:"Lung", price:35, specifications:[{label:"Lungime",value:"2,0 m"}]};
  const other = {name:"Scurt", price:190, specifications:[{label:"Lungime",value:"1 m"}]};
  const similar = {name:"Lung", price:65, specifications:[{label:"Lungime",value:"2 m"},{label:"Lățime",value:"3 cm"}]};
  const group = {enabled:true,id:"custom-all",allAttributes:true,valueScope:"category"};
  const manual = {enabled:true,id:"custom-price",valueScope:"category",choices:[
    {label:"Peste 100",conditions:[{field:"price",op:"above",value:100}]},
    {label:"Sub 100",conditions:[{field:"price",op:"below",value:100}]},
  ]};
  let loads = 0;
  const read = () => { loads++; return {products:[similar,other,local]}; };
  const preview = () => {
    const filters = filtersForPage([group,manual],"parts",categories,[local]);
    assert.deepEqual(filters.map(f=>f.attribute).filter(Boolean),["Lungime"]);
    return [...customOptions(filters,[local],categories,null,read).values()];
  };
  assert.deepEqual(preview().map(rows=>rows.length),[1,1]);
  assert.equal(loads,0);
  group.valueScope = manual.valueScope = "catalog";
  const expanded = preview();
  assert.equal(loads,1);
  for (const options of expanded) {
    assert.deepEqual(options.map(row=>row.matches.size),[0,1]);
    assert.ok(options[1].matches.has(local));
  }
  assert.equal(customOptions([manual],[{price:100}],categories,null,read).get(manual.id).length,0);
  assert.equal(loads,1);
});

test("Price and stock simplification only applies on category pages with the individual switch enabled", () => {
  const filters = defaultFilters().global;
  filters.find(f=>f.id==="price").valueScope = "category";
  assert.equal(limitedOptions(filters,"price",""),false);
  assert.equal(limitedOptions(filters,"price","parts"),true);
  assert.equal(limitedOptions(filters,"availability","parts"),false);
  assert.equal(filterPriceCeiling([{price:38.7}],true),40);
  assert.equal(filterPriceCeiling([{price:38.7}]),100);
});

test("Category lists follow API order, exclude empty children and keep the shop roots unchanged", () => {
  const rows = [...categories, {id:"empty",parent_id:"scooters"}, {id:"batteries",parent_id:"scooters"}];
  const list = (id, all) => categoryOptions(rows,id,all,row => row.id === "empty" ? 0 : 1).map(row=>row.id);
  assert.deepEqual(list("scooters",false),["parts","batteries"]);
  assert.deepEqual(list("parts",false),["levers"]);
  assert.deepEqual(list("levers",false),[]);
  assert.deepEqual(list("scooters",true),["parts","levers","batteries","cameras"]);
  assert.deepEqual(list("",true),["scooters","cameras"]);
  const filters = [{id:"category",valueScope:"catalog"}];
  assert.equal(catalogOptions(filters,"brand","scooters"),false);
  assert.equal(catalogOptions(filters,"category","scooters"),true);
  assert.equal(catalogOptions(filters,"category",""),false);
});

const item = {
  name: "Manetă de frână", category_id: "levers", category_ids: ["parts"], manufacturer_name: "KuKirin",
  brands: [{ name: "G3" }, { name: "G2 Master" }], short_description: "Fără cablu", product_model: "2026",
  sku: "CS-32", variants: [{ sku: "CS-32-A", value: "Albastru", stock_quantity: 2 }],
  price: "99.99", sale_price: "89.99", stock_quantity: 0,
};
const condition = (field, op, value) => ({ field, op, value });
const choice = (label, conditions, mode = "all") => ({ label, conditions, mode });
const facts = productFacts(item, new Map(categories.map(c => [c.id, c.name])));
const specified = (...pairs) => ({specifications:pairs.map(([label,value]) => ({label,value}))});
const automatic = {id:"custom-auto", enabled:true,label:"Specificații", allAttributes:true, excluded:[]};
const spec = (attribute,op,value="") => ({field:"attribute",attribute,op,value});

test("New specifications and values appear and disappear with products, without saving a new filter list", () => {
  const filters = [{...automatic, excluded:["Greutate"]}];
  const snapshot = JSON.stringify(filters);
  const a = specified(["Material","Aluminiu"],["GREUTATE","120 g"]);
  const b = specified(["Material","Cupru"],["Montaj","Magnetic"],["montaj","magnetic"],["Lipsă"," "]);
  function read(products) {
    const derived = filtersForPage(filters,"parts",categories,products);
    const groups = customOptions(derived,products,categories);
    return derived.map(r=>[r.label,...groups.get(r.id).map(o=>[o.label,o.matches.size])]);
  }
  assert.deepEqual(read([a]),[["Material",["Aluminiu",1]]]);
  assert.deepEqual(read([a,b]),[["Material",["Aluminiu",1],["Cupru",1]],["Montaj",["Magnetic",1]]]);
  b.specifications[0].value = "Aluminiu";
  assert.deepEqual(read([a,b])[0],["Material",["Aluminiu",2]]);
  assert.deepEqual(read([a]),[["Material",["Aluminiu",1]]]);
  assert.deepEqual(read([]),[]);
  assert.equal(JSON.stringify(filters),snapshot);
});

test("A separate attribute index follows current product ids and preserves grid product identity", () => {
  const rows = [Object.freeze({apiId:"first"}), Object.freeze({apiId:"second"})];
  const source = {second:[{label:"Compensare",value:"0"}],old:[{label:"Expirat",value:"anterior"}]};
  const page = () => {
    const data = rows.map(row=>productFacts(row, undefined, source[row.apiId]));
    const filters = filtersForPage([automatic],"",categories,rows,data);
    assert.deepEqual(filters.map(f=>f.label),["Compensare"]);
    return customOptions(filters,rows,categories,data).get(filters[0].id);
  };
  const [zero] = page();
  assert.equal(zero.label,"0");
  assert.equal(zero.matches.size,1);
  assert.ok(zero.matches.has(rows[1]));
  source.first = [{label:"Compensare",value:"2"}];
  assert.deepEqual(page().map(o=>o.label),["0","2"]);
});

test("One dynamic group shows all 60 product attributes and follows edits to the last one", () => {
  const pairs = Array.from({length:60}, (_,i) => ["Atribut " + (i+1),String(i)]);
  const p = specified(...pairs);
  const read = () => {
    const filters = filtersForPage([automatic],"parts",categories,[p]);
    return [...customOptions(filters,[p],categories).values()].map(options=>options[0].label);
  };
  assert.deepEqual(read(),pairs.map(pair=>pair[1]));
  const condition60 = compileChoice(choice("Ultimul",[spec("Atribut 60","equals","Magnetic")]));
  p.specifications[59].value = "Magnetic";
  assert.equal(read()[59],"Magnetic");
  assert.ok(condition60(productFacts(p)));
  p.specifications.pop();
  assert.equal(read().length,59);
  assert.equal(condition60(productFacts(p)),false);
});

test("Individual sources take precedence even with different label, visibility, normalized spelling or disabled state", () => {
  const p = specified(["Tensiune de ieșire","48 V"], ["Material","Silicon"]);
  const dedicated = {id:"custom-volt",enabled:true,label:"Voltaj",attribute:" TENSIUNE  DE IESIRE ",
    visibility:{shop:false,categories:true,rules:[]}};
  const group = {...automatic,visibility:{shop:true,categories:false,rules:[{id:"parts",scope:"tree",show:true}]}};
  const visible = (id, f=dedicated) => filtersForPage([group,f],id,categories,[p]).filter(r=>r.enabled).map(r=>r.label);
  assert.deepEqual(visible(""),["Material"]);
  assert.deepEqual(visible("levers"),["Material","Voltaj"]);
  assert.deepEqual(visible("cameras"),["Voltaj"]);
  assert.deepEqual(visible("parts",{...dedicated,enabled:false}),["Material"]);
});

test("A single source deduplicates per product and separates values only as configured", () => {
  const products = [specified(["Culori","negru / roșu"],["Culori","roșu"]),specified(["culori","Rosu"]),{}];
  const filter = {id:"custom-colors",enabled:true,attribute:"culori"};
  const options = (separator,items=products) => customOptions([{...filter,separator}],items,categories).get(filter.id);
  assert.deepEqual(options("slash").map(o=>[o.label,o.matches.size]),[["negru",1],["roșu",2]]);
  assert.equal(options("whole")[0].label,"negru / roșu");
  assert.equal(options("slash",[specified(["Culori","60/70-6.5"])]).length,1);
  assert.deepEqual(options("comma",[specified(["Culori","1,5 cm, 2 cm"])]).map(o=>o.label),["1,5 cm","2 cm"]);
  assert.deepEqual(options("pipe",[specified(["Culori","negru | alb"])]).map(o=>o.label),["alb","negru"]);
  assert.equal(options("semicolon",[specified(["Culori",";roșu;;alb;"])]).length,2);
  assert.deepEqual(options("whole",[{}]),[]);
});

test("Attribute conditions match arbitrary names, same units, decimals, missing values and repeated specs", () => {
  const p = productFacts(specified(["Tensiune de ieșire","54,6 V"],["Port","Micro USB"],["Port","USB-C"],["__proto__","A"]));
  const check = (name,op,value) => compileChoice(choice("Regulă",[spec(name,op,value)]))(p);
  assert.ok(check("Tensiune de iesire","min","54.6V"));
  assert.ok(check("Tensiune de iesire","equals","54.60V"));
  assert.equal(check("Tensiune de iesire","above","48 A"),false);
  assert.equal(check("Tensiune de iesire","min","50"),false);
  assert.equal(check("Tensiune de iesire","below","54,60 V"),false);
  assert.ok(check("__proto__","exists"));
  assert.ok(check("Alt atribut","missing"));
  assert.ok(check("Port","equals","usb-c"));
  assert.equal(check("Port","excludes","Micro"),false);
  assert.equal(check("Alt atribut","excludes","x"),false);
  assert.equal(check("","missing"),false);
});

test("Dynamic attributes can independently control a standard filter or combine with ordinary choice rules", () => {
  const products = [specified(["Lungime","2 m"]), specified(["Lungime","3 m"]), {name:"Lungime"}];
  const conditions = [spec("Lungime","min","2m"),spec("Lungime","below","3m")];
  const test = mode => filtersForPage([{id:"availability",enabled:true,visibility:{shop:true,categories:true,
    rules:[],criteria:{minimum:2,mode,conditions}}}],"",categories,products)[0].enabled;
  assert.equal(test("all"),false);
  assert.equal(test("any"),true);
  const manual = {id:"custom-size",enabled:true,choices:[choice("Medii",conditions)]};
  assert.deepEqual([...customOptions([manual],products,categories).get(manual.id)[0].matches],[products[0]]);
});

const visible = (visibility, page, products = [item]) => filtersForPage(
  [{id:"price", enabled:true, visibility}], page, categories, products
)[0].enabled;
const onlyPages = {shop:false,categories:false,rules:[]};
const rule = (id, scope, show = true) => ({id,scope,show});
test("Shop and category pages are independent for each filter, including future categories", () => {
  const rows = defaultFilters().global;
  rows[0].visibility = {...onlyPages,shop:true};
  rows[1].visibility = {...onlyPages,categories:true};
  rows[2].enabled = false;
  const snapshot = JSON.stringify(rows);
  const enabled = id => filtersForPage(rows,id,categories,[item]).map(f=>f.enabled);
  assert.deepEqual(enabled(""), [true,false,false,true,true]);
  for (const id of ["parts","levers","new"]) assert.deepEqual(enabled(id),[false,true,false,true,true]);
  assert.equal(JSON.stringify(rows),snapshot);
});

test("Exact pages, whole branches and descendants only support multiple selections", () => {
  const visibility = {...onlyPages,rules:[rule("scooters","children"),rule("cameras","page")]};
  assert.equal(visible(visibility,""),false);
  assert.equal(visible(visibility,"scooters"),false);
  assert.equal(visible(visibility,"parts"),true);
  assert.equal(visible(visibility,"levers"),true);
  assert.equal(visible(visibility,"cameras"),true);
  visibility.rules[0].scope = "page";
  assert.equal(visible(visibility,"scooters"),true);
  assert.equal(visible(visibility,"parts"),false);
  visibility.rules[0].scope = "tree";
  assert.equal(visible(visibility,"levers"),true);
});

test("Nearest exception wins regardless of rule order, including a re-enabled grandchild", () => {
  const rules = [rule("scooters","tree"),rule("parts","tree",false),rule("levers","page")];
  for (const ordered of [rules,[...rules].reverse()]) {
    const data = {...onlyPages,rules:ordered};
    assert.equal(visible(data,"scooters"),true);
    assert.equal(visible(data,"parts"),false);
    assert.equal(visible(data,"levers"),true);
    assert.equal(visible(data,"cameras"),false);
  }
  const except = {...onlyPages,categories:true,rules:[rule("parts","page",false)]};
  assert.equal(visible(except,"levers"),true);
  assert.equal(visible(except,"parts"),false);
  assert.equal(visible(except,"cameras"),true);
});

test("Minimum applies to matching products on this page, not individual conditions or options", () => {
  const criteria = {minimum:2,mode:"all",conditions:[condition("name","contains","maneta"),condition("price","below","100")]};
  const data = {...onlyPages,categories:true,criteria};
  const products = [item, {name:"Cablu",price:50}];
  assert.equal(visible(data,"parts",products),false);
  criteria.mode = "any";
  assert.equal(visible(data,"parts",[item]),false);
  assert.equal(visible(data,"parts",products),true);
  assert.equal(visible(data,"",products),false);
  criteria.conditions = [];
  assert.equal(visible(data,"parts",products),true);
  assert.equal(visible(data,"parts",[]),false);
});

test("Defaults, nearest overrides, reset and sibling isolation", () => {
  const config = defaultFilters();
  assert.deepEqual(config.global.map(f => f.id), ["category", "brand", "manufacturer", "price", "availability"]);
  assert.ok(config.global.every(f => f.enabled));
  const resolve = id => filterScope(config, id, categories);
  config.categories.scooters = config.global.map(f => ({ ...f, enabled: f.id !== "brand" }));
  assert.equal(resolve("levers").id, "scooters");
  assert.equal(resolve("cameras").filters, config.global);
  config.categories.parts = config.global.map(f => ({ ...f, enabled: false }));
  assert.ok(resolve("levers").filters.every(f => !f.enabled));
  delete config.categories.parts;
  assert.equal(resolve("levers").filters, config.categories.scooters);
  assert.equal(filterScope(config, "loop", [{id:"loop", parent_id:"loop"}]).filters, config.global);
});

test("Conditions match Romanian text, linked categories, option SKUs and compatibility values", () => {
  const conditions = [
    condition("name", "contains", "MANETA"), condition("name", "starts", "Manetă DE"),
    condition("description", "equals", "Fara   cablu"), condition("manufacturer", "equals", "kukirin"),
    condition("model", "starts", "20"), condition("brand", "contains", "g2"),
    condition("option", "equals", "albastru"), condition("category", "equals", "Piese"),
    condition("sku", "equals", "CS-32-A"), condition("sku", "equals", "cs-32"),
  ];
  assert.ok(compileChoice(choice("Toate", conditions))(facts));
  assert.equal(compileChoice(choice("Exclude", [condition("brand", "excludes", "master")]))(facts), false);
  assert.equal(compileChoice(choice("Lipsă", [condition("name","excludes","usb")]))(productFacts({})), false);
});

test("Displayed price, promotion, rating and availability use the storefront values", () => {
  const check = (field, op, value, row = facts) => compileChoice(choice("Test", [condition(field, op, value)]))(row);
  assert.ok(check("price", "equals", "89,99"));
  assert.ok(check("price", "min", "89.99"));
  assert.ok(check("price", "below", "90"));
  assert.equal(check("price", "above", "89,99"), false);
  assert.equal(check("price", "max", "89"), false);
  assert.equal(check("rating", "below", "3"), false);
  assert.ok(check("sale", "equals", "yes"));
  assert.ok(check("stock", "equals", "yes"));
  assert.ok(check("stock", "equals", "no", productFacts({ ...item, variants: [] })));
  assert.ok(check("stock", "equals", "yes", productFacts({ stock_mode:"unlimited", variants:[{sku:""}] })));
  assert.ok(check("price", "equals", "70", productFacts({ ...item, promotion_price:70 })));
  assert.equal(check("price", "contains", "89"), false);
  assert.equal(check("unknown", "equals", "x"), false);
});

test("Any vs all, no duplication, hidden filters and empty choices are omitted", () => {
  const other = { name:"Încărcător USB", price:49 };
  const tests = [condition("name", "contains", "maneta"), condition("price", "below", "50")];
  const filter = { id:"custom-type", enabled:true, choices:[
    choice("Ambele", tests), choice("Oricare", tests, "any"), choice("USB", [condition("name", "contains", "USB")]),
  ] };
  const result = customOptions([filter,{...filter,id:"custom-hide",enabled:false}], [item,other], categories);
  assert.equal(result.size, 1);
  const visible = result.get(filter.id);
  assert.deepEqual(visible.map(o=>o.label), ["Oricare","USB"]);
  assert.deepEqual([...visible[0].matches], [item,other]);
  assert.deepEqual([...visible[1].matches], [other]);
  assert.equal(compileChoice(choice("Nimic",[]))(facts), false);
});
