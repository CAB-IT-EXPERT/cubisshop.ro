"use strict";
const $ = id => document.getElementById(id);
const esc = value => String(value ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const copy = obj => JSON.parse(JSON.stringify(obj));
const paths = {
  refresh:"M21 11a9 9 0 1 0-2 7M21 4v7h-7",
  tag:"M3 3h9l9 9-9 9-9-9zM8 8h.1",
  left:"m15 6-6 6 6 6", up:"m6 15 6-6 6 6", down:"m6 9 6 6 6-6", plus:"M12 5v14M5 12h14",
  check:"m4 12 5 5L20 6", close:"m6 6 12 12M6 18 18 6", undo:"M3 11a9 9 0 1 1 2 7M3 4v7h7",
  eye:"M2 12Q12 -3 22 12 12 27 2 12Zm7 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  info:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.5",
  branch:"M5 8v7a3 3 0 0 0 3 3h7M5 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm13 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  global:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2Q3 12 12 22 21 12 12 2Z",
  category:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  manufacturer:"M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM9 7h6M9 12h6M9 17h6",
  brand:"M20 3h-7L2 14l8 8L21 11V4a1 1 0 0 0-1-1ZM17 6a1 1 0 1 0 0 2 1 1 0 1 0 0-2",
  price:"M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM2 9h20M6 15h5",
  availability:"m21 8-9 5-9-5 9-5 9 5ZM3 8v9l9 5 9-5V8M12 13v9",
  filter:"M4 5h16M7 12h10M10 19h4",
  custom:"M3 6h7m4 0h7M3 18h3m4 0h11M3 12h12m4 0h2M10 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M15 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  trash:"M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7", edit:"m4 15 12-12 5 5L9 20l-6 1Zm10-9 5 5",
  tools:"M14 5a5 5 0 0 0-5 7L3 18a2 2 0 0 0 3 3l6-6a5 5 0 0 0 7-6l-4 3-3-3 3-4z",
  colors:"M12 3a9 9 0 1 0 0 18c4 0-1-6 4-6h2c5 0 4-12-6-12ZM7 11h.2M10 7.5h.2M15 8h.2M18 11h.2",
  none:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M5 5l14 14",
  picture:"M3 4h18v16H3zM3 17l5-5 4 4 4-5 5 5M8 8h.1",
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
const tile = id => `<div class="tile ${paths[id] ? "" : "custom"}">${icon(paths[id] ? id : "custom")}</div>`;
document.querySelectorAll("[data-icon]").forEach(node => { node.innerHTML = icon(node.dataset.icon); });
const action = key => document.querySelector(`[data-action="${key}"]`);
const button = (key, glyph, hint, index, disabled = false) => `<button type="button" class="icon ${key === "edit" ? "pencil" : ""}" data-action="${key}" data-index="${index}" title="${esc(hint)}" aria-label="${esc(hint)}" ${disabled ? "disabled" : ""}>${icon(glyph)}</button>`;
const countLabel = n => n === 1 ? "1 produs" : n + " produse";
let config, saved, version, busy, conflict, categories, byId, products, priceCeiling, scope = "", subset, facts, editing, original, editingIndex, current, onConfirm;
const pageCache = new Map();
const pageCounts = new Map();
let parentIds;
// Older drafts may have separate lists. Changing the preview never creates or selects a list to edit.
let listId = "";
const resolved = () => ({ filters:config.categories[listId] || config.global });
const dirty = () => !!config && JSON.stringify(config) !== saved;
const currentChoice = () => editing.choices[current];
const standardHints = {
  category:"Categorii și subcategorii", brand:"Modele compatibile", manufacturer:"Producătorii din catalog",
  price:"Interval de preț în lei", availability:"Comutatorul „Doar în stoc”",
};
let assets = new Map(), pickerTicket = 0, pickingIndex;
const uploads = new Map();
function artwork(row, editable = false) {
  const key = row.icon;
  if (key === "none" && !editable) return "";
  const uri = assets.get(key);
  let graphic = icon(key === "none" ? "none" : paths[row.id] ? row.id : "filter");
  if (uri && key.startsWith("upload-")) graphic = `<img alt="" src="${esc(uri)}">`;
  else if (uri) graphic = `<span class="ink" style="mask-image:url(&quot;${esc(uri)}&quot;)"></span>`;
  return `<span class="tile ${key === "none" ? "empty" : ""}">${graphic}</span>`;
}
function paintSymbol() {
  $("symbol").innerHTML = artwork(editing,true) + '<span>' + (editing.icon === "none" ? "Alege iconița" : editing.icon ? "Schimbă" : "Alege iconița") + '</span>' + icon("down");
  action("default-icon").hidden = !editing.icon;
}
function pickIcon(index) {
  pickingIndex = index;
  const row = index == null ? editing : resolved().filters[index];
  const key = row.icon || "";
  send("pickIcon",{ticket:++pickerTicket,key:key.includes(":") ? key : "",cleared:key === "none"});
}
function applyIcon({ticket, symbol, error}) {
  if (ticket !== pickerTicket || (pickingIndex == null && !$("edit").open)) return;
  if (error || !symbol) {
    if ($("edit").open) $("validation").textContent = error;
    else update(error,"error");
    return;
  }
  const {key, svg, uri} = symbol;
  let selected = "none";
  if (key) {
    selected = key;
    assets.set(key, svg ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg) : uri);
  } else if (uri && /^data:image\/(png|webp);base64,/.test(uri)) {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2,"0")).join("");
    selected = "upload-" + id + (uri.startsWith("data:image/png;") ? ".png" : ".webp");
    assets.set(selected,uri);
    uploads.set(selected,uri);
  }
  if (pickingIndex == null) {
    editing.icon = selected;
    paintSymbol();
  } else if (resolved().filters[pickingIndex]?.icon !== selected) {
    change(rows => { rows[pickingIndex].icon = selected; });
  }
}

function send(type, data = {}) {
  const message = { source:"cubis-filters", type, ...data };
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
  else window.parent.postMessage(message, "*");
}

function update(message = "", kind = "") {
  if (conflict && !busy && !message) {
    message = "Filtrele s-au schimbat pe alt dispozitiv. Reîncarcă versiunea salvată.";
    kind = "error";
  }
  $("status").textContent = message || (dirty() ? "Apasă „Salvează” pentru a păstra modificările." : "");
  $("status").parentElement.className = "feedback " + kind;
  $("save").disabled = !!busy || !dirty() || conflict;
  $("discard").hidden = !dirty() || busy || conflict;
  action("reload").hidden = !!busy || (!conflict && !!config);
  $("status").parentElement.hidden = !$("status").textContent && action("reload").hidden;
  $("workspace").inert = !!busy;
  send("dirty", {value: dirty() || $("edit").open || $("visibility").open});
}

let supportsValueScope = false;
function transact(type) {
  if (busy) return;
  if (type === "save" && !supportsValueScope && expandedScopes(config).length) {
    update("Serverul nu acceptă încă listele extinse. Modificările sunt păstrate aici. Actualizează catalogul și încearcă din nou.", "error");
    return;
  }
  busy = type;
  update(type === "save" ? "Se salvează…" : "Se încarcă filtrele și catalogul…");
  if (type === "refresh") return send("load");
  if (type !== "save") return send(type);
  const active = new Set([config.global,...Object.values(config.categories)].flat().map(row=>row.icon));
  const selectedUploads = Object.fromEntries([...uploads].filter(([key]) => active.has(key)));
  send(type, {version, settings:config, uploads:selectedUploads});
}

// Never replace a draft (including an open rule dialog) when another device saves.
let checking = false;
function checkVersion() {
  if (!version || checking || busy || conflict || document.hidden) return;
  checking = true;
  send("check", {version});
}

function receive(event) {
  let data = event.data;
  if (typeof data === "string") {
    try { data = JSON.parse(data); } catch { return; }
  }
  if (data?.source !== "cubis-filters-app") return;
  if (data.type === "sync") return checkVersion();
  if (data.type === "check") {
    checking = false;
    if (busy || data.previous !== version || !data.version || data.version === version) return;
    if (dirty() || document.querySelector("dialog[open]")) {
      conflict = true;
      update();
    } else transact("load");
    return;
  }
  if (data.type === "icon") return applyIcon(data);
  if (data.type === "back") {
    if ($("confirm").open) $("confirm").close();
    else if ($("simple-picker").open) $("simple-picker").close();
    else if ($("scope-dialog").open) $("scope-dialog").close();
    else if ($("visibility").open) cancelVisibility();
    else if ($("edit").open) cancelEdit();
    else action("back").click();
    return;
  }
  const refreshing = busy === "refresh" && data.type === "load" && dirty();
  if (!busy || (busy === "refresh" ? data.type !== "load" : busy !== data.type)) return;
  busy = null;
  if (data.error) {
    conflict = !!data.conflict || conflict;
    update(data.error, "error");
    return;
  }
  if (data.type === "save" && (!data.settings || JSON.stringify(expandedScopes(data.settings)) !== JSON.stringify(expandedScopes(config)))) {
    conflict = true;
    update("Serverul nu a păstrat toate regulile. Verifică modificările înainte de a reîncărca.", "error");
    return;
  }
  if (refreshing && data.version !== version) conflict = true;
  if (!refreshing) {
    version = data.version;
    pickerTicket++;
    uploads.clear();
    conflict = false;
  }
  if (data.type === "load") {
    supportsValueScope = data.supportsValueScope === true;
    categories = data.categories;
    if (!refreshing) assets = new Map(Object.entries(data.icons || {}));
    byId = new Map(categories.map(c => [c.id, c]));
    parentIds = new Map(categories.map(c => [c.id, c.parent_id]));
    products = data.products;
    pageCache.clear();
    const names = new Map(categories.map(c=>[c.id,c.name]));
    const catalogFacts = products.map(p=>productFacts(p,names));
    pageCache.set("", {products, facts:catalogFacts});
    pageCounts.clear();
    for (const product of products) {
      const membership = [product.category_id,...(product.category_ids || [])];
      for (const id of new Set(membership.flatMap(key => lineage(String(key))))) {
        pageCounts.set(id, (pageCounts.get(id) || 0) + 1);
      }
    }
    refreshAttributes(data);
    priceCeiling = filterPriceCeiling(catalogFacts);
    if (!config && !$("simple").hidden) {
      // Start with a useful example from this shop, never a saved category restriction.
      scope = categories.filter(c => !c.parent_id && pageCounts.has(c.id))
        .sort((a,b) => pageCounts.get(b.id) - pageCounts.get(a.id))[0]?.id || "";
    }
    if (!byId.has(scope)) scope = "";
    selectScope(scope);
  }
  if (!refreshing) {
    config = data.settings || defaultFilters();
    saved = JSON.stringify(config);
  }
  $("workspace").hidden = false;
  render();
  if (data.attributesUnavailable) update("Nu s-au încărcat toate specificațiile. Actualizează catalogul din previzualizare.", "error");
  if (data.type === "save") update("Filtrele au fost salvate.", "ok");
}
window.addEventListener("message", receive);
document.addEventListener("message", receive);
document.addEventListener("visibilitychange", checkVersion);
setInterval(checkVersion, 15000);

function lineage(id) {
  const path = [];
  while (id && byId.has(id) && !path.includes(id)) {
    path.unshift(id);
    id = byId.get(id).parent_id;
  }
  return path;
}
function pageData(id) {
  if (pageCache.has(id)) return pageCache.get(id);
  const ids = new Set(categories.filter(c => lineage(c.id).includes(id)).map(c => c.id));
  const page = {products:[],facts:[]};
  const catalogFacts = pageCache.get("").facts;
  products.forEach((p,index) => {
    if ([p.category_id, ...(p.category_ids || [])].some(key => ids.has(String(key)))) {
      page.products.push(p);
      page.facts.push(catalogFacts[index]);
    }
  });
  pageCache.set(id,page);
  return page;
}
function selectScope(id) {
  scope = id;
  ({products:subset, facts} = pageData(id));
}
let choosing = "preview", selectedTargets;
function openPages(purpose) {
  choosing = purpose;
  selectedTargets = new Set();
  $("scope-title").textContent = ({
    targets:"Alege categoriile", rules:"Alege pagina pentru reguli", example:"Alege o categorie ca exemplu",
  })[purpose] || "Alege pagina de previzualizat";
  $("choose-footer").hidden = purpose !== "targets";
  $("find").value = "";
  chooseCategory();
  $("scope-dialog").showModal();
  $("categories").scrollTop = 0;
  $("find").focus();
}
function chooseCategory() {
  const query = folded($("find").value);
  const items = categories.map(c => {
    const path = lineage(c.id).map(id => byId.get(id).name);
    return { ...c, path:path.join(" › "), parent:path.slice(0,-1).join(" › ") };
  }).sort((a,b) => a.path.localeCompare(b.path, "ro"));
  const multi = choosing === "targets";
  const used = new Set(multi ? displayDraft.rules.map(rule=>rule.id) : []);
  if (!multi && choosing !== "example") items.unshift({id:"", name:"Pagina Magazin", path:"Magazin", parent:"Toate produsele"});
  $("categories").innerHTML = items.filter(c => folded(c.path).includes(query)).map(c => {
    const active = multi ? selectedTargets.has(c.id) : (choosing === "test" ? testId : scope) === c.id;
    return `<button data-action="choose" data-id="${esc(c.id)}" ${multi ? "aria-pressed" : "aria-current"}="${active}" ${used.has(c.id)?"disabled":""}>${tile(c.id ? "category" : "global")}
      <span class="title">${esc(c.name)}<small>${esc(c.parent || "Categorie principală")}${used.has(c.id) ? " · Regulă adăugată" : ""}</small></span>
      <small class="page-size">${countLabel(c.id ? pageCounts.get(c.id) || 0 : products.length)}</small>
      ${active || used.has(c.id) ? icon("check") : multi ? '<span class="box"></span>' : ""}</button>`;
  }).join("") || "<p>Nu am găsit categoria.</p>";
  if (multi) updateTargetCount();
}
function updateTargetCount() {
  $("include-selected").disabled = !selectedTargets.size;
  $("include-selected").textContent = selectedTargets.size ? "Adaugă (" + selectedTargets.size + ")" : "Adaugă";
}
function change(mutator) {
  mutator(resolved().filters);
  render();
}
$("list").onchange = e => { listId = e.target.value; selectScope(listId); render(); };
function render() {
  const legacy = Object.keys(config.categories);
  if (!legacy.includes(listId)) listId = "";
  $("legacy").hidden = !legacy.length;
  if (legacy.length) {
    $("list").innerHTML = '<option value="">Lista generală</option>' + legacy.map(id =>
      `<option value="${esc(id)}">${esc(byId.get(id)?.name || id)}</option>`).join("");
    $("list").value = listId;
    action("inherit").hidden = !listId;
  }
  const { filters } = resolved();
  $("pick").innerHTML = icon(scope ? "category" : "global") + "<span>" + esc(byId.get(scope)?.name || "Pagina Magazin") + "</span>" + icon("down");
  const active = filters.filter(row => row.enabled && !row.allAttributes).length;
  $("count").textContent = (active === 1 ? "1 filtru activ" : active + " filtre active") +
    (filters.some(row=>row.allAttributes && row.enabled) ? " · " + attributeCount(knownAttributes.length) + " în catalog" : "");
  $("rows").innerHTML = filters.map((row,i) => {
    return `<div class="row ${row.enabled ? "" : "off"}">
      <button class="pick-icon" title="Schimbă iconița" aria-label="Schimbă iconița pentru ${esc(row.label)}" data-action="row-icon" data-index="${i}">${artwork(row,true)}<i>${icon("edit")}</i></button>
      <div class="title"><button class="edit-name" data-action="edit-name" data-index="${i}" aria-label="Deschide filtrul ${esc(row.label)}"><strong>${esc(row.label)}</strong></button>
        <small>${esc(sourceHint(row))}</small>
        ${row.allAttributes ? `<button class="quiet" data-action="show-attributes">Vezi atributele pe categorii ${icon("left")}</button>` : ""}
        <button class="where" data-action="visibility" data-index="${i}" aria-label="Unde apare ${esc(row.label)}" aria-haspopup="dialog">
          ${icon("branch")}<span>Unde apare</span><small>${row.enabled ? esc(visibilitySummary(row.visibility)) : "Dezactivat"}</small>
        </button></div>
      <div class="moves">${button("up","up","Mută mai sus " + row.label,i,i===0)}${button("down","down","Mută mai jos " + row.label,i,i===filters.length-1)}
      ${button("edit","edit","Editează " + row.label,i)}</div>
      <button role="switch" aria-label="${esc(row.label)}" aria-checked="${row.enabled}" data-action="toggle" data-index="${i}"><span></span></button></div>`;
  }).join("");
  const pageList = filterScope(config,scope,categories);
  const evaluated = filtersForPage(pageList.filters,scope,categories,subset,facts);
  const options = standardOptions(evaluated, scope, facts);
  const visible = preview(evaluated,options);
  if (!$("simple").hidden) renderSimple(pageList, evaluated, options);
  renderPageRules(filters,pageList,visible);
  update();
}
let previewOrder;
function preview(filters,options) {
  const visible = new Map();
  $("products").textContent = countLabel(subset.length);
  const custom = customOptions(filters, subset, categories, facts, scope && (() => pageData("")));
  for (const [id,values] of custom) options[id] = values.map(c => [c.label,c.matches.size]);
  const inStock = facts.filter(p => p.stock === "yes").length;
  options.availability = !inStock && limitedOptions(filters,"availability",scope) ? [] : [["Doar în stoc", inStock]];
  const localPrice = limitedOptions(filters,"price",scope);
  options.price = localPrice && !facts.length ? [] : [["0 – " + (localPrice ? filterPriceCeiling(facts,true) : priceCeiling) + " lei", ""]];
  const rows = filters.filter(row => row.enabled && options[row.id]?.length);
  const order = JSON.stringify([scope, rows.map(row => [row.id, row.attribute])]);
  const open = order === previewOrder ? new Set([...$("sample").querySelectorAll("details[open]")].map(el => el.dataset.id)) : null;
  previewOrder = order;
  let position = 0;
  $("sample").innerHTML = rows.map(row => {
    const items = options[row.id];
    visible.set(row.origin ? "attr:" + folded(row.attribute) : row.id, items.length);
    if (row.id === "availability") {
      return `<div class="sample-stock" data-id="availability">${artwork(row)}Doar în stoc<span aria-hidden="true"></span></div>`;
    }
    const expanded = open ? open.has(row.id) : filterStartsOpen(position, row.id === "price");
    position++;
    const search = row.id === "price" ? "" : `<input type="search" placeholder="Caută în listă…" aria-label="Caută în ${esc(row.label)}">`;
    return `<details data-id="${esc(row.id)}" ${expanded ? "open" : ""}><summary>${artwork(row)}${esc(row.label)}${icon("down")}</summary>${search}<div class="sample-options">${items.map(([name,n]) =>
      `<div class="example"${n === 0 && scope && row.valueScope === "catalog" ? ' aria-disabled="true"' : ""}>${row.id === "price" ? "" : '<span class="box"></span>'}<span>${esc(name)}</span><small>${n}</small></div>`).join("")}</div><p hidden>Nicio opțiune găsită.</p></details>`;
  }).join("") || "<p>Niciun filtru vizibil aici.</p>";
  return visible;
}

$("sample").addEventListener("input", event => {
  if (event.target.type !== "search") return;
  const section = event.target.closest("details");
  const query = folded(event.target.value).replaceAll(" ", "");
  let matches = 0;
  section.querySelectorAll(".example").forEach(option => {
    const text = option.querySelector("span:last-of-type").textContent;
    option.hidden = !folded(text).replaceAll(" ", "").includes(query);
    if (!option.hidden) matches++;
  });
  section.querySelector("p").hidden = matches > 0;
});

const newCondition = () => ({ field:"name", op:"contains", value:"" });
const newChoice = () => ({ label:"", mode:"all", conditions:[newCondition()] });
function example(index) {
  const choice = (label,field,op,value) => ({label,mode:"all",conditions:[{field,op,value}]});
  const presets = [
    {label:"Tip piesă",choices:[choice("Manete","name","contains","manet"),choice("Încărcătoare","name","contains","încărcător")]},
    {label:"Buget",choices:[choice("Până la 100 lei","price","max","100"),choice("Peste 100 lei","price","above","100")]},
    {label:"Culoare",choices:[choice("Negru","option","equals","Negru"),choice("Albastru","option","equals","Albastru")]},
  ];
  const insert = () => {
    Object.assign(editing,presets[index]);
    $("label").value = editing.label;
    $("validation").textContent = "";
    $("examples").hidden = true;
    current = 0;
    renderChoice();
  };
  if (editing.label || JSON.stringify(editing.choices) !== JSON.stringify([newChoice()])) {
    confirmAction("Folosești exemplul?", "Numele și opțiunile din acest formular vor fi înlocuite. Iconița aleasă se păstrează.", "Folosește exemplul", insert);
  } else insert();
}
function openFilter(index, simplified = false) {
  editingIndex = index;
  editing = index === -1
    ? { id:"custom-" + Date.now().toString(36), enabled:true, label:"", attribute:"", separator:"whole" }
    : copy(resolved().filters[index]);
  if (index === -1 && simplified) {
    editing.valueScope = "category";
    editing.visibility = {shop:false, categories:true, rules:[]};
  } else if (index === -1 && !$("by-page").hidden) {
    editing.visibility = {shop:!scope, categories:false, rules:scope ? [{id:scope,scope:"page",show:true}] : []};
  }
  current = 0;
  original = JSON.stringify(editing);
  $("edit-title").textContent = index === -1 ? "Filtru nou" : "Editează filtrul";
  $("edit-summary").textContent = visibilitySummary(editing.visibility);
  paintSymbol();
  initSource();
  $("edit").showModal();
  // Keep the entire open form when the user visits another Electron tab.
  send("dirty", {value:true});
  $("edit").querySelector(".scroll").scrollTop = 0;
}
function renderChoice() {
  const choice = currentChoice();
  $("options").innerHTML = editing.choices.map((item,i) => `<button type="button" aria-pressed="${i === current}" class="${i === current ? "active" : ""}" data-action="option" data-index="${i}"><span>${esc(item.label || "Opțiunea " + (i+1))}</span></button>`).join("");
  const active = $("options").children[current];
  $("options").scrollLeft = active.offsetLeft - $("options").offsetLeft - 7;
  $("option").value = choice.label;
  $("mode").value = choice.mode;
  action("delete-option").hidden = editing.choices.length === 1;
  action("add-option").disabled = editing.choices.length >= 60;
  renderConditions();
}
function select(key, fields, value, name) {
  return `<select data-key="${key}" aria-label="${name}">${Object.entries(fields).map(([k,v])=>`<option value="${k}" ${k === value ? "selected" : ""}>${v}</option>`).join("")}</select>`;
}
function renderConditions() {
  const rows = currentChoice().conditions;
  $("mode").hidden = rows.length < 2;
  $("rule-title").textContent = rows.length < 2 ? "Include produsele pentru care" : "Produsul trebuie să respecte";
  $("conditions").innerHTML = conditionRows(rows, "option");
  action("add-condition").disabled = rows.length >= 12;
  showMatches();
}
function conditionRows(rows, kind) {
  return rows.map(({field, op, value, attribute},i) => {
    const isNumber = field === "price" || field === "rating";
    const choices = operatorsFor(field);
    const matches = Object.fromEntries(choices.map(k => [k, operators[k]]));
    const binary = field === "stock" || field === "sale";
    const hints = { sku:"CS-1657", model:"G3", name:"încărcător", price:"199,99", rating:"4", brand:"Insta360 X5", manufacturer:"KuKirin", option:"Negru", description:"USB-C", category:"Manete" };
    const id = "suggest-" + kind + "-" + i;
    const source = kind === "visibility" ? pageData("").facts : facts;
    const spec = field === "attribute";
    const suggestions = !binary && !isNumber ? [...new Set(source.flatMap(row => spec ? row.attributes.get(folded(attribute))?.values || [] : row[field]))].filter(s => s && s.length <= (spec ? 1000 : 120)).slice(0,100) : [];
    const noValue = op === "exists" || op === "missing";
    const numericSpec = spec && ["min","max","above","below"].includes(op);
    const specInput = spec ? `<input data-key="attribute" aria-label="Denumire specificație ${i+1}" list="attribute-names" maxlength="160" placeholder="Numele specificației" value="${esc(attribute)}">` : "";
    const el = binary ? select("value", field === "sale" ? {yes:"Redus", no:"Neredus"} : {yes:"În stoc",no:"Stoc epuizat"},value,"Valoare")
      : `<input ${noValue?"hidden":""} data-key="value" aria-label="Valoarea condiției ${i+1}" list="${id}" autocomplete="off" maxlength="${spec ? 1000 : 120}" inputmode="${isNumber?"decimal":"text"}" value="${esc(value)}" placeholder="${numericSpec ? "Ex. 48 V" : hints[field] ? "Ex. " + hints[field] : "Scrie valoarea"}">
        <datalist id="${id}">${suggestions.map(v => `<option value="${esc(v)}"></option>`).join("")}</datalist>`;
    return `<div class="condition${spec ? " spec-condition" : ""}" data-row="${i}">${select("field",ruleFields,field,"Câmp produs")}${specInput}${select("op",matches,op,"Comparație")}${el}${button(kind === "visibility" ? "delete-visibility-condition" : "delete-condition","close","Elimină condiția " + (i+1),i,kind === "option" && rows.length === 1)}${numericSpec ? "<small>Folosește aceeași unitate ca în fișa produsului.</small>" : ""}</div>`;
  }).join("");
}
function conditionError({field,value,attribute,op}) {
  const n = value.trim();
  if (field === "attribute") {
    if (!folded(attribute)) return "Alege sau scrie numele specificației.";
    if (op === "exists" || op === "missing") return "";
    if (["min","max","above","below"].includes(op) && !measurement(n)) return "Introdu o valoare numerică, de exemplu 48 V.";
  }
  if (!n) return "Completează valoarea condiției.";
  if (["price","rating"].includes(field) && !/^\d{1,10}([.,]\d{1,2})?$/.test(n)) return "Introdu un număr pozitiv cu maximum două zecimale.";
  if (field === "rating" && Number(n.replace(",",".")) > 5) return "Ratingul trebuie să fie între 0 și 5.";
  return "";
}
function showMatches() {
  const choice = currentChoice();
  const invalid = choice.conditions.map(conditionError).find(Boolean);
  if (invalid) {
    $("matches").textContent = invalid + " Vei vedea aici produsele care se potrivesc.";
    return;
  }
  const test = compileChoice(choice);
  const hits = subset.filter((_,i) => test(facts[i]));
  const expanded = $("matches").querySelector("details")?.open;
  const count = subset.length === 1 ? countLabel(hits.length) : hits.length + " din " + countLabel(subset.length);
  const headline = `<strong>${icon("eye")}${count} ${hits.length === 1 ? "se potrivește" : "se potrivesc"}</strong>`;
  $("matches").innerHTML = hits.length
    ? `<details ${expanded ? "open" : ""}><summary>${headline}<span>Vezi produse</span>${icon("down")}</summary><div class="results">${hits.map(p=>`<p>${esc(p.name)} <small>${esc(p.sku)}</small></p>`).join("")}</div></details>`
    : headline + "<p>Poți salva această opțiune. Clienții o vor vedea când există produse care îndeplinesc condițiile.</p>";
}
function apply() {
  const invalid = (message, field) => {
    $("validation").textContent = message;
    field?.focus();
    $("validation").scrollIntoView({block:"nearest"});
  };
  editing.label = editing.label.trim();
  if (editing.attribute != null) {
    editing.attribute = editing.attribute.trim();
    if (!editing.attribute) return invalid("Alege o specificație sau scrie una nouă.", $("attribute"));
  }
  if (!editing.label) return invalid("Scrie numele filtrului.", $("label"));
  if (resolved().filters.some(row => row.id !== editing.id && folded(row.label) === folded(editing.label))) return invalid("Există deja un filtru cu acest nume.", $("label"));
  const names = new Set();
  for (const [i,choice] of (editing.choices || []).entries()) {
    choice.label = choice.label.trim();
    const key = folded(choice.label);
    if (!key || names.has(key)) {
      current = i;
      renderChoice();
      return invalid(key ? "Folosește nume diferite pentru opțiuni." : "Scrie numele opțiunii.", $("option"));
    }
    names.add(key);
    for (const [j,rule] of choice.conditions.entries()) {
      rule.value = rule.value.trim();
      const error = conditionError(rule);
      if (error) {
        current = i;
        renderChoice();
        return invalid(error, $("conditions").children[j].querySelector(rule.field === "attribute" && !folded(rule.attribute) ? "[data-key=attribute]" : "[data-key=value]"));
      }
    }
  }
  $("edit").close();
  if (JSON.stringify(editing) === original) return;
  change(rows => editingIndex < 0 ? rows.push(editing) : rows.splice(editingIndex,1,editing));
  if (!$("simple").hidden) focusSimple(editing.id);
  if (editing.choices || editing.attribute) {
    const details = $("sample").querySelector(`[data-id="${editing.id}"]`);
    if (details) details.open = true;
  }
}

function confirmAction(title, text, label, callback) {
  $("confirm-title").textContent = title;
  $("confirm-text").textContent = text;
  $("proceed").textContent = label;
  onConfirm = callback;
  $("confirm").showModal();
}
function cancelEdit() {
  if (original === JSON.stringify(editing)) return $("edit").close();
  confirmAction("Renunți la editare?", "Modificările din acest formular se vor pierde.", "Renunță", () => $("edit").close());
}
$("edit").addEventListener("cancel", e => { e.preventDefault(); cancelEdit(); });
$("edit").addEventListener("close", () => { pickerTicket++; send("dirty", {value:dirty()}); });
$("find").oninput = chooseCategory;
$("label").oninput = event => { editing.label = event.target.value; };
$("option").oninput = event => {
  currentChoice().label = event.target.value;
  $("options").children[current].firstElementChild.textContent = event.target.value || "Opțiunea " + (current+1);
};
$("mode").onchange = e => { currentChoice().mode = e.target.value; showMatches(); };
$("edit").addEventListener("input", () => { $("validation").textContent = ""; });
function updateCondition(e, rows, repaint, evaluate) {
  const key = e.target.dataset.key;
  if (!key) return;
  const row = rows[e.target.closest(".condition").dataset.row];
  row[key] = e.target.value;
  if (key === "field") {
    row.op = operatorsFor(row.field)[0];
    row.value = ["stock","sale"].includes(row.field) ? "yes" : "";
    if (row.field === "attribute") row.attribute = "";
    else delete row.attribute;
    repaint();
  } else if (key === "op" && row.field === "attribute") {
    if (["exists","missing"].includes(row.op)) row.value = "";
    repaint();
  } else {
    if (key === "attribute") {
      const suggestions = new Set(pageData("").facts.flatMap(f=>f.attributes.get(folded(row.attribute))?.values || []));
      e.target.closest(".condition").querySelector("datalist").innerHTML = [...suggestions].slice(0,100).map(v=>`<option value="${esc(v)}"></option>`).join("");
    }
    evaluate();
  }
}
$("conditions").addEventListener("input", e => updateCondition(e, currentChoice().conditions, renderConditions, showMatches));
document.addEventListener("click", event => {
  const b = event.target.closest("button[data-action]");
  if (!b || b.disabled || (busy && b.dataset.action !== "back")) return;
  const i = Number(b.dataset.index);
  switch (b.dataset.action) {
    case "back":
      if (dirty()) confirmAction("Pleci fără să salvezi?", "Modificările nu vor apărea în magazin.", "Pleacă", () => send("back"));
      else send("back");
      break;
    case "reload":
      if (dirty()) confirmAction("Reîncarci filtrele?", "Versiunea salvată va înlocui modificările tale.", "Reîncarcă", () => transact("load"));
      else transact("load");
      break;
    case "save": transact("save"); break;
    case "simple": setRulesView(false,true); break;
    case "general": case "by-page": setRulesView(b.dataset.action === "by-page"); break;
    case "manage-pages": case "manage-filters":
      setRulesView(b.dataset.action === "manage-pages");
      document.querySelector(".view-switch").scrollIntoView({block:"start"});
      break;
    case "simplify": switchSimplification(b.dataset.key); break;
    case "simple-add": openSimplePicker(); break;
    case "simple-choose": chooseSimple(i); break;
    case "simple-new": createSimple(); break;
    case "simple-remove": removeSimple(b.dataset.key); break;
    case "simple-edit": editSimple(b.dataset.key); break;
    case "edit-simplify": toggleLimit(editing); paintEditLimit(); break;
    case "see-values": revealOptions(b.dataset.key); break;
    case "show-attributes": case "inspect-page":
      setRulesView(true);
      $("rule-page").scrollIntoView({block:"center"});
      $("rule-page").focus({preventScroll:true});
      break;
    case "simple-page": openPages("example"); break;
    case "rule-page": openPages("rules"); break;
    case "page-list": listId = filterScope(config,scope,categories).id; render(); break;
    case "rule-details": editPageRule(i); break;
    case "set-page-mode":
      if (b.getAttribute("aria-pressed") !== "true") setPageMode(i,b.dataset.key);
      break;
    case "reset-attribute": restoreAutomatic(i); break;
    case "refresh-catalog": transact("refresh"); break;
    case "source": changeSource(b.dataset.source); break;
    case "use-attribute": chooseAttribute(b.dataset.name); break;
    case "exclude-future": excludeAttribute($("find-attribute").value.trim(),true); renderExclusions(); break;
    case "visibility": openVisibility(i); break;
    case "edit-visibility": openVisibility(null); break;
    case "apply-visibility": applyVisibility(); break;
    case "cancel-visibility": cancelVisibility(); break;
    case "test-page": openPages("test"); break;
    case "shop": displayDraft.shop = !displayDraft.shop; renderVisibility(); break;
    case "add-target": openPages("targets"); break;
    case "include-selected": addTargets(); break;
    case "delete-target": displayDraft.rules.splice(i,1); renderVisibility(); break;
    case "criteria": toggleCriteria(); break;
    case "add-visibility-condition": displayDraft.criteria.conditions.push(newCondition()); renderCriteria(); break;
    case "delete-visibility-condition": displayDraft.criteria.conditions.splice(i,1); renderCriteria(); break;
    case "example": example(i); break;
    case "symbol": pickIcon(null); break;
    case "row-icon": pickIcon(i); break;
    case "default-icon": delete editing.icon; paintSymbol(); break;
    case "discard": confirmAction("Renunți la modificări?", "Vei reveni la ultima configurație salvată.", "Renunță", () => { config = JSON.parse(saved); render(); }); break;
    case "inherit": confirmAction("Revii la filtrele moștenite?", "Setările proprii acestei categorii vor fi eliminate după salvare.", "Continuă", () => { delete config.categories[listId]; render(); }); break;
    case "simple-preview": case "preview":
      $("preview").scrollIntoView({block:"start"});
      $("pick").focus({preventScroll:true});
      break;
    case "return-editor": {
      const target = !$("simple").hidden ? action("simple") : $("by-page").hidden ? action("general") : $("rule-page");
      target.scrollIntoView({block:"center"});
      target.focus({preventScroll:true});
      break;
    }
    case "pick": openPages("preview"); break;
    case "choose": {
      const id = b.dataset.id;
      if (choosing === "targets") {
        const checked = !selectedTargets.has(id);
        if (checked) selectedTargets.add(id); else selectedTargets.delete(id);
        b.setAttribute("aria-pressed", String(checked));
        b.lastElementChild.outerHTML = checked ? icon("check") : '<span class="box"></span>';
        updateTargetCount();
      } else {
        $("scope-dialog").close();
        if (choosing === "test") { testId = id; testVisibility(); }
        else { selectScope(id); render(); }
      }
      break;
    }
    case "toggle": change(rows => { rows[i].enabled = !rows[i].enabled; }); break;
    case "down": case "up": {
      const next = i + (b.dataset.action === "down" ? 1 : -1);
      change(rows => rows.splice(next,0,rows.splice(i,1)[0]));
      break;
    }
    case "import": case "add":
      if (b.dataset.action === "add" && !$("simple").hidden) return openSimplePicker();
      if (resolved().filters.length >= 40) return update("Ai atins limita de 40 de filtre.", "error");
      openFilter(-1);
      if (b.dataset.action === "import") {
        editing.visibility = {shop:false, categories:true, rules:[]};
        $("edit-summary").textContent = visibilitySummary(editing.visibility);
        changeSource("all");
        $("edit-title").textContent = "Importă specificațiile";
      }
      break;
    case "edit-name": case "edit": openFilter(i); break;
    case "cancel": cancelEdit(); break;
    case "option": current = i; renderChoice(); break;
    case "add-option":
      current = editing.choices.push(newChoice()) - 1; renderChoice(); $("option").focus(); break;
    case "delete-option":
      confirmAction("Elimini opțiunea?", "Vor fi eliminate și condițiile ei.", "Elimină", () => {
        editing.choices.splice(current,1); current = Math.max(0,current-1); renderChoice();
      }); break;
    case "add-condition": currentChoice().conditions.push(newCondition()); renderConditions(); break;
    case "delete-condition": currentChoice().conditions.splice(i,1); renderConditions(); break;
    case "apply": apply(); break;
    case "remove": confirmAction("Ștergi filtrul?", "Opțiunile și regulile sale vor fi eliminate după salvare.", "Șterge", () => {
      $("edit").close(); change(rows => rows.splice(editingIndex,1));
    }); break;
    case "close": b.closest("dialog").close(); break;
    case "proceed": $("confirm").close(); onConfirm(); break;
  }
});
transact("load");
