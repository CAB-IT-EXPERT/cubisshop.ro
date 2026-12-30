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
  const expanded = row.valueScope === "catalog";
  if (Object.hasOwn(simplifiedFilters,row.id)) return simplifiedFilters[row.id][expanded ? "off" : "on"];
  if (row.id === "price") return expanded ? "Aceeași scară de preț în tot magazinul." : "Limita de preț se adaptează la produsele din categorie.";
  if (row.id === "availability") return expanded ? "Arată „Doar în stoc” și când toate produsele sunt epuizate." : "Arată „Doar în stoc” dacă există produse disponibile în categorie.";
  if (expanded) return "Toate valorile din magazin. Cele indisponibile aici apar gri.";
  if (row.allAttributes) return "Toate specificațiile și valorile din categorie, inclusiv cele adăugate pe viitor.";
  if (row.attribute) return "Valorile din „" + row.attribute + "” se actualizează automat în fiecare categorie.";
  return "Doar opțiunile care au produse în categorie și respectă regulile tale.";
}

function isSimplified(row) {
  return Object.hasOwn(simplifiedFilters,row.id) || !!row.valueScope;
}

function renderSimple(pageList, evaluated, options) {
  $("simple-example").innerHTML = icon(scope ? "category" : "global") +
    `<span class="title"><small>Exemplu · ${countLabel(subset.length)}</small>${esc(byId.get(scope)?.name || "Pagina Magazin")}</span>Schimbă${icon("down")}`;
  $("simple-help").textContent = pageList.id
    ? "Această pagină folosește o listă separată de filtre. Modificările se aplică listei ei."
    : "Categoria aleasă este doar un exemplu. Când salvezi, regulile se aplică în toate categoriile și subcategoriile" +
      (Object.keys(config.categories).length ? " care folosesc lista generală." : ".");
  if (!scope) $("simple-help").textContent = "Pagina Magazin rămâne la fel. Alege o categorie de mai sus ca să vezi efectul comutatoarelor.";
  $("simple-rows").innerHTML = pageList.filters.filter(isSimplified).map(row => {
    const key = row.id;
    const children = row.allAttributes && evaluated.filter(f => f.origin === key && options[f.id]?.length);
    const shown = children ? !!children.length : evaluated.find(item => item.id === key)?.enabled;
    const items = children ? children.map(f => [f.label]) : options[key] || [];
    let message = simplifiedFilters[key]?.empty || "Fără valori aici. Filtrul apare automat când există produse potrivite.";
    if (!shown) message = row.enabled ? "Ascuns pe această pagină prin regulile de afișare." : "Filtrul este oprit din „Toate filtrele”.";
    if (children && !children.length && row.enabled) message = "Nicio specificație vizibilă aici. Verifică pagina și regulile grupului.";
    const count = children ? attributeCount(items.length) : key === "price" ? "" : items.length===1 ? "1 opțiune" : items.length+" opțiuni";
    const hint = shown && items.length ?
      `<button class="quiet sample-link" data-action="see-values" data-key="${children ? children[0].id : key}">
        ${icon("eye")}<span>${esc(items.slice(0,2).map(([name])=>name).join(", "))}${items.length>2 ? "…" : ""}</span>
        <b>${count}</b>${icon("left")}</button>` :
      `<small>${esc(message)}</small>`;
    return `<div class="simple-row">${artwork(row,true)}
      <div class="title"><button class="edit-name" data-action="simple-edit" data-key="${key}" aria-label="Editează ${esc(row.label)}"><strong>${esc(row.label)}</strong>${icon("edit")}</button><p>${esc(limitText(row))}</p></div>${limitControl(row,"simplify")}
      <div class="value-sample">${hint}${!Object.hasOwn(simplifiedFilters,key) ?
        `<button class="quiet unpin" data-action="simple-remove" data-key="${key}" aria-label="Scoate ${esc(row.label)} din Simplificare">${icon("close")}Scoate</button>` : ""}</div></div>`;
  }).join("");
}

function expandedScopes(settings) {
  const lists = [["",settings.global], ...Object.entries(settings.categories)];
  return lists.flatMap(([id,rows]) => rows.filter(row => row.valueScope && (row.valueScope === "catalog" || !Object.hasOwn(simplifiedFilters,row.id)))
    .map(row => id + ":" + row.id + ":" + row.valueScope)).sort();
}

function toggleLimit(row) {
  if (row.valueScope !== "catalog") row.valueScope = "catalog";
  else if (Object.hasOwn(simplifiedFilters,row.id)) delete row.valueScope;
  else row.valueScope = "category";
}

function switchSimplification(key) {
  const pageList = filterScope(config,scope,categories);
  const row = pageList.filters.find(item=>item.id === key);
  if (!row || !isSimplified(row)) return;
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
  box.hidden = !isSimplified(editing);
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

// Keep a reference to the source, never a copy of the current list of values.
let simpleChoices = [];
function openSimplePicker() {
  const {filters} = filterScope(config,scope,categories);
  const owned = new Set(filters.flatMap(row => [row.attribute,row.label]).filter(Boolean).map(folded));
  const group = filters.find(row => row.allAttributes);
  const local = new Map(attributeCatalog(facts).map(a => [a.key,a.count]));
  simpleChoices = filters.filter(row => !isSimplified(row)).map(row => ({
    row, title:row.label, section:"Filtre existente", description:row.enabled ? limitText(row) : "Filtru oprit în „Toate filtrele”",
  }));
  if (!group) simpleChoices.push({all:true,title:"Toate specificațiile", section:"Din fișele produselor",
    description:"Include automat și atributele noi. Poți alege excepții."});
  const attributes = [...knownAttributes].sort((a,b) => (local.get(b.key) || 0) - (local.get(a.key) || 0));
  for (const attr of attributes) {
    if (owned.has(attr.key)) continue;
    const count = local.get(attr.key);
    simpleChoices.push({attr,group,title:attr.label,section:count ? "Atribute din această pagină" : "Alte atribute din magazin",
      description:count ? countLabel(count)+" aici" : "Apare doar unde există valori"});
  }
  $("simple-context").textContent = "Exemplu · " + (byId.get(scope)?.name || "Pagina Magazin") + ". Alege ce vrei să se adapteze în fiecare categorie.";
  $("simple-search").value = "";
  $("simple-choices").scrollTop = 0;
  paintSimpleChoices();
  $("simple-picker").showModal();
}

function paintSimpleChoices() {
  const query = folded($("simple-search").value);
  let section = "";
  $("simple-choices").innerHTML = simpleChoices.map(({row,title,section:heading,description},i) => {
    if (query && !folded([title,row?.attribute,row?.allAttributes ? "toate specificațiile atribute" : "",standardFilters[row?.id]].join(" ")).includes(query)) return "";
    const intro = heading === section ? "" : `<h3>${heading}</h3>`;
    section = heading;
    return `${intro}<button data-action="simple-choose" data-index="${i}" aria-label="Adaugă ${esc(title)}">
      ${artwork(row || {id:"tag"},true)}<span class="title"><strong>${esc(title)}</strong><small>${esc(description)}</small></span>${icon("plus")}</button>`;
  }).join("") || "<p>Niciun rezultat disponibil. Verifică filtrele deja adăugate sau creează unul nou.</p>";
}
$("simple-search").oninput = paintSimpleChoices;

function focusSimple(key) {
  const control = document.querySelector('#simple [data-key="' + key + '"][role=switch]');
  control?.closest?.(".simple-row")?.scrollIntoView({block:"nearest"});
  control?.focus({preventScroll:true});
}

function createSimple(all = false) {
  $("simple-picker").close();
  listId = filterScope(config,scope,categories).id;
  if (resolved().filters.length >= 40) return update("Ai atins limita de 40 de filtre. Poți adăuga în Simplificare un filtru deja creat.", "error");
  openFilter(-1,true);
  if (all) changeSource("all");
}

function chooseSimple(index) {
  const choice = simpleChoices[index];
  if (!choice) return;
  if (choice.all) return createSimple(true);
  $("simple-picker").close();
  const list = filterScope(config,scope,categories);
  let row = choice.row;
  if (choice.attr) {
    listId = list.id;
    const label = choice.attr.label;
    row = individualRule({item:{origin:true,label,attribute:label},
      owner:choice.group || {enabled:true,visibility:{shop:false,categories:true,rules:[]}}});
    if (!row) return;
    list.filters.push(row);
  }
  row.valueScope = "category";
  render();
  focusSimple(row.id);
}

function editSimple(key) {
  const list = filterScope(config,scope,categories);
  const index = list.filters.findIndex(row => row.id === key);
  if (index < 0) return;
  listId = list.id;
  openFilter(index);
}

function removeSimple(key) {
  const row = filterScope(config,scope,categories).filters.find(item => item.id === key);
  if (!row || Object.hasOwn(simplifiedFilters,key)) return;
  confirmAction("Scoți „" + row.label + "” din Simplificare?", "Filtrul rămâne în „Toate filtrele” și revine la afișarea implicită. Regulile de vizibilitate se păstrează.", "Scoate", () => {
    delete row.valueScope;
    render();
  });
}
