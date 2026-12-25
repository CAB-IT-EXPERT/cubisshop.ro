// The choice of *which values* a filter lists is independent of whether the filter is visible.
const simplifiedFilters = {
  category: {
    on:"Doar subcategoriile care au produse.",
    off:"Toate categoriile cu produse, inclusiv cele din alte ramuri.",
    empty:"Nu există subcategorii cu produse. Filtrul se ascunde.",
  },
  brand: {
    on:"Doar modelele compatibile cu produsele din categorie.",
    off:"Toate modelele din magazin. Cele fără produse aici apar gri.",
    empty:"Produsele de aici nu au modele compatibile. Filtrul se ascunde.",
  },
  manufacturer: {
    on:"Doar producătorii care au produse în categorie.",
    off:"Toți producătorii cu produse în magazin. Cei fără produse aici apar gri.",
    empty:"Nu există producători pentru produsele de aici. Filtrul se ascunde.",
  },
};

function standardOptions(filters, id, pageFacts) {
  const available = {};
  const count = row => pageCounts.get(row.id) || 0;
  available.category = categoryOptions(categories,id,catalogOptions(filters,"category",id),count)
    .map(c => [c.name,count(c)]);
  for (const key of ["brand","manufacturer"]) {
    const counts = new Map();
    if (catalogOptions(filters,key,id)) {
      for (const fact of pageData("").facts) for (const value of fact[key]) if (value) counts.set(value,0);
    }
    for (const fact of pageFacts) {
      for (const value of new Set(fact[key].filter(Boolean))) counts.set(value,(counts.get(value) || 0)+1);
    }
    available[key] = [...counts].sort((a,b) => a[0].localeCompare(b[0],"ro"));
  }
  return available;
}

function limitControl(row,actionName) {
  const limit = row.valueScope !== "catalog";
  const label = row.label || standardFilters[row.id];
  return `<button type="button" class="limit-switch" data-action="${actionName}" data-key="${row.id}"
    role="switch" aria-label="Simplifică filtrul ${esc(label)} în categorii" aria-checked="${limit}"><span></span></button>`;
}

function limitText(row) {
  return simplifiedFilters[row.id][row.valueScope === "catalog" ? "off" : "on"];
}

function renderSimple(pageList, evaluated, options) {
  $("simple-example").innerHTML = icon(scope ? "category" : "global") +
    `<span class="title"><small>Exemplu · ${countLabel(subset.length)}</small>${esc(byId.get(scope)?.name || "Pagina Magazin")}</span>Schimbă${icon("down")}`;
  $("simple-help").textContent = pageList.id
    ? "Această pagină folosește o listă separată de filtre. Modificările se aplică listei ei."
    : "Categoria aleasă este doar un exemplu. Când salvezi, regulile se aplică în toate categoriile și subcategoriile" +
      (Object.keys(config.categories).length ? " care folosesc lista generală." : ".");
  if (!scope) $("simple-help").textContent = "Pagina Magazin rămâne la fel. Alege o categorie de mai sus ca să vezi efectul comutatoarelor.";
  $("simple-rows").innerHTML = Object.keys(simplifiedFilters).map(key => {
    const row = pageList.filters.find(item => item.id === key);
    if (!row) return "";
    const shown = evaluated.find(item => item.id === key)?.enabled;
    const items = options[key];
    let message = simplifiedFilters[key].empty;
    if (!shown) message = row.enabled ? "Ascuns pe această pagină prin regulile de afișare." : "Filtrul este oprit din „Toate filtrele”.";
    const hint = shown && items.length ?
      `<button class="quiet sample-link" data-action="see-values" data-key="${key}">
        ${icon("eye")}<span>${esc(items.slice(0,2).map(([name])=>name).join(", "))}${items.length>2 ? "…" : ""}</span>
        <b>${items.length===1 ? "1 opțiune" : items.length+" opțiuni"}</b>${icon("left")}</button>` :
      `<small>${esc(message)}</small>`;
    return `<div class="simple-row">${artwork(row,true)}
      <div class="title"><strong>${esc(row.label)}</strong><p>${esc(limitText(row))}</p></div>${limitControl(row,"simplify")}
      <div class="value-sample">${hint}</div></div>`;
  }).join("");
}

function expandedScopes(settings) {
  const lists = [["",settings.global], ...Object.entries(settings.categories)];
  return lists.flatMap(([id,rows]) => rows.filter(row => row.valueScope === "catalog")
    .map(row => id + ":" + row.id)).sort();
}

function toggleLimit(row) {
  if (row.valueScope === "catalog") delete row.valueScope;
  else row.valueScope = "catalog";
}

function switchSimplification(key) {
  const pageList = filterScope(config,scope,categories);
  const row = pageList.filters.find(item=>item.id === key);
  if (!row || !Object.hasOwn(simplifiedFilters,key)) return;
  toggleLimit(row);
  render();
  document.querySelector('#simple [data-key="' + key + '"][role=switch]')?.focus({preventScroll:true});
  if (scope) {
    const group = $("sample").querySelector('[data-id="' + key + '"]');
    if (group) group.open = true;
  }
}

function paintEditLimit() {
  const box = $("edit-limit");
  box.hidden = !Object.hasOwn(simplifiedFilters,editing.id);
  if (box.hidden) return;
  box.innerHTML = `<div class="title"><strong>Filtre simplificate în categorii</strong><small>${esc(limitText(editing))}</small></div>${limitControl(editing,"edit-simplify")}`;
}

function revealOptions(key) {
  const target = $("sample").querySelector('[data-id="' + key + '"]');
  if (!target) return;
  target.open = true;
  const summary = target.querySelector("summary");
  summary.scrollIntoView({block:"center"});
  summary.focus({preventScroll:true});
}
