// The page view reads the same live catalog and evaluated options as the customer preview.
// Never persist the expanded attributes or their values. Only explicit exceptions become filters.
let pageEntries = [];
const attributeCount = n => n === 1 ? "1 atribut" : n + " atribute";

function sourceHint(row) {
  if (row.allAttributes) return "Include automat și specificațiile noi";
  if (row.attribute != null) return "Valori din produse · " + (row.attribute || "Alege o specificație");
  if (row.choices) return row.choices.length === 1 ? "O opțiune cu reguli proprii" : row.choices.length + " opțiuni cu reguli proprii";
  return {
    category:"Categoriile din Magazin sau subcategoriile cu produse",
    brand:"Modelele compatibile cu produsele de pe pagină",
    manufacturer:"Producătorii produselor de pe pagină",
    price:"Intervalul de preț din catalog",
    availability:"Produsele în stoc sau epuizate",
  }[row.id] || "Din catalog";
}

function setRulesView(active) {
  $("by-page").hidden = !active;
  $("rows").hidden = active;
  action("general").setAttribute("aria-pressed", String(!active));
  action("by-page").setAttribute("aria-pressed", String(active));
  $("find-rule").value = "";
  render();
}

function renderPageRules(filters, pageList, visible) {
  const hasGroup = filters.some(f => f.allAttributes);
  $("guide-title").textContent = $("by-page").hidden ? "Cum aleg ce vede clientul?" : "Cum modific o singură categorie?";
  $("page-note").textContent = scope ?
    "„Automat” urmează regulile existente. Pentru o excepție alege „Ascunde aici”. Pentru mai multe pagini, deschide „Reguli”." :
    "Aici alegi filtrele din Magazin. Selectează o categorie de mai sus pentru a vedea ce apare doar acolo.";
  $("import-attributes").hidden = hasGroup || filters.length >= 40 || !$("by-page").hidden;
  $("import-help").textContent = attributeCount(knownAttributes.length) + " în catalog. Include și atributele viitoare în categoriile cu valori.";
  action("add").disabled = !$("by-page").hidden && pageList.id !== listId;
  if ($("by-page").hidden) return;
  const path = lineage(scope).map(id => byId.get(id).name);
  $("rule-page").innerHTML = icon(scope ? "category" : "global") +
    `<span class="title"><small>${esc(path.slice(0,-1).join(" › ") || "Alege pagina")}</small>${esc(path.at(-1) || "Pagina Magazin")}</span>${icon("down")}`;
  $("page-count").textContent = countLabel(subset.length) + " · " + (visible.size === 1 ? "1 filtru vizibil" : visible.size + " filtre vizibile");
  $("find-rule").hidden = pageList.id !== listId;
  if (pageList.id !== listId) {
    pageEntries = [];
    $("page-results").innerHTML = '<button class="secondary" data-action="page-list">Deschide lista folosită de această pagină</button>';
    return;
  }
  // Also list sources outside their normal scope, so a hidden filter can be enabled here.
  const catalog = pageData("");
  const sources = filters.map(row => row.allAttributes ? {...row, enabled:true, visibility:undefined} : row);
  const expanded = filtersForPage(sources,"",categories,catalog.products,catalog.facts);
  const local = new Map(attributeCatalog(facts).map(a => [a.key,a.count]));
  pageEntries = expanded.map(item => {
    const index = filters.findIndex(f => f.id === (item.origin || item.id));
    const owner = filters[index];
    const key = item.attribute ? folded(item.attribute) : "";
    const count = visible.get(item.origin ? "attr:" + key : item.id);
    const matches = local.get(key) || 0;
    const allowed = pageAllowsFilter(owner.visibility,scope,parentIds);
    const criteria = owner.visibility?.criteria;
    let reason = "Fără opțiuni pe pagină";
    if (!owner.enabled) reason = "Oprit în toate paginile";
    else if (count) reason = "Vizibil";
    else if (key && !matches) reason = "Fără valori aici";
    else if (!allowed) reason = scope ? "Ascuns prin regulă" : "Ascuns în Magazin";
    else if (criteria && countQualifyingProducts(criteria,facts) < criteria.minimum) reason = "Sub pragul de produse";
    else if (item.id === "category") reason = "Fără subcategorii cu produse";
    return {item, owner, index, matches, count, reason};
  });
  paintPageEntries();
}

function paintPageEntries() {
  const query = folded($("find-rule").value);
  const normal = [], automatic = [], missing = [];
  pageEntries.forEach((entry,i) => {
    const {item,owner,index,count,matches,reason} = entry;
    if (query && !folded([item.label,item.attribute,owner.label].join(" ")).includes(query)) return;
    const current = owner.visibility?.rules.find(r => r.id === scope);
    const mode = !scope ? (owner.visibility?.shop === false ? "hide" : "show")
      : current ? (current.show ? "show-" : "hide-") + current.scope : "default";
    const choices = scope ? {
      default:"Automat", "show-page":"Arată aici", "hide-page":"Ascunde aici",
      "show-tree":"Arată și în subcategorii", "hide-tree":"Ascunde și în subcategorii",
      "show-children":"Arată doar în subcategorii", "hide-children":"Ascunde doar în subcategorii",
    } : {show:"Arată în Magazin", hide:"Ascunde în Magazin"};
    const hint = item.attribute ? countLabel(matches) : sourceHint(item);
    const reset = item.attribute && item.id.startsWith("custom-attr-") && resolved().filters.some(f=>f.allAttributes);
    const line = `<div class="page-row" data-entry="${i}">
      ${artwork(item,true)}
      <div class="title"><strong>${esc(item.label)}</strong>
        <small><span class="outcome" data-visible="${!!count}">${esc(reason)}</span> · ${esc(hint)}</small>
        ${reset ? `<button class="quiet reset-source" data-action="reset-attribute" data-index="${index}">${icon("undo")}Revino la automat</button>` : ""}
      </div>
      <div class="rule-actions">
        ${owner.enabled ? `<select aria-label="Afișare ${esc(item.label)}">${Object.entries(choices).map(([v,label])=>`<option value="${v}" ${v===mode?"selected":""}>${label}</option>`).join("")}</select>`
          : `<button class="secondary" data-action="toggle" data-index="${index}">${item.origin?"Activează grupul":"Activează filtrul"}</button>`}
        <button class="quiet" data-action="rule-details" data-index="${i}" aria-label="Reguli pentru ${esc(item.label)}" aria-haspopup="dialog">${icon("custom")}Reguli</button>
      </div></div>`;
    if (!item.origin) normal.push(line);
    else if (matches || query) automatic.push(line);
    else missing.push(line);
  });
  const result = $("page-results");
  const expanded = result.querySelector("details")?.open;
  const section = (title,rows) => rows.length ? `<h3>${title}<span>${rows.length}</span></h3>${rows.join("")}` : "";
  result.innerHTML = section("Filtre configurate",normal) + section("Atribute automate",automatic) +
    (missing.length ? `<details ${expanded?"open":""}><summary>Fără valori pe această pagină (${missing.length})${icon("down")}</summary>${missing.join("")}</details>` : "")
    || "<p>Niciun filtru găsit. Încearcă altă denumire.</p>";
}

function individualRule({item,owner}) {
  if (!item.origin) return owner;
  const rows = resolved().filters;
  if (rows.length >= 40) {
    update("Ai atins limita de 40 de filtre configurate. Atributele automate rămân active.", "error");
    return null;
  }
  const label = Array.from(item.label).slice(0,60).join("");
  if (rows.some(row => folded(row.label) === folded(label))) {
    update("Există deja un filtru cu acest nume. Folosește „Un atribut” și alege o denumire diferită.", "error");
    return null;
  }
  return {id:"custom-attr-" + Date.now().toString(36), enabled:owner.enabled, label, attribute:item.attribute, separator:"whole",
    ...(owner.visibility && {visibility:copy(owner.visibility)}), ...(owner.icon && {icon:owner.icon})};
}

function editPageRule(i) {
  const entry = pageEntries[i];
  const row = individualRule(entry);
  if (row) openVisibility(entry.index,entry.item.origin ? row : null);
}

function restoreAutomatic(index) {
  const row = resolved().filters[index];
  confirmAction("Revii la regulile grupului?", "Filtrul „" + row.label + "” pierde setările individuale. Specificațiile produselor rămân neschimbate.",
    "Revino la automat", () => change(rows => rows.splice(index,1)));
}

function changePageRule(entry, value) {
  const row = individualRule(entry);
  if (!row) return false;
  const data = copy(row.visibility || defaultVisibility());
  if (!scope) data.shop = value === "show";
  else {
    data.rules = data.rules.filter(r => r.id !== scope);
    if (value !== "default") {
      const [action, type] = value.split("-");
      data.rules.push({id:scope, scope:type, show:action === "show"});
    }
  }
  if (data.rules.length > 500 || (!data.shop && !data.categories && !data.rules.some(rule => rule.show))) {
    openVisibility(entry.index,entry.item.origin ? row : null);
    $("visibility-error").textContent = data.rules.length > 500 ? "Poți avea cel mult 500 de reguli." : "Aceasta este ultima pagină. Alege alta sau oprește filtrul din „Toate filtrele”.";
    return false;
  }
  setVisibility(row, data);
  if (entry.item.origin) resolved().filters.push(row);
  return true;
}

$("find-rule").oninput = paintPageEntries;
$("page-results").onchange = e => {
  const line = e.target.closest("[data-entry]");
  if (!line || busy) return;
  const entry = pageEntries[line.dataset.entry];
  if (!changePageRule(entry,e.target.value)) return paintPageEntries();
  render();
  const next = pageEntries.findIndex(({item}) => entry.item.origin ? folded(item.attribute || "") === folded(entry.item.attribute) : item.id === entry.item.id);
  const target = $("page-results").querySelector('[data-entry="' + next + '"]');
  target?.scrollIntoView({block:"nearest"});
  target?.querySelector("select")?.focus({preventScroll:true});
};
