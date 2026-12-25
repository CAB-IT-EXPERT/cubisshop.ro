// The display rules have their own draft, including when opened inside an unsaved filter.
let displayDraft, displayIndex, displayOriginal, testId, categoryMode, previousCriteria;
const defaultVisibility = () => ({shop:true, categories:true, rules:[]});
const displayRow = () => displayIndex == null ? editing : resolved().filters[displayIndex];

function visibilitySummary(settings = defaultVisibility()) {
  const { shop, categories:all, rules, criteria } = settings;
  const shown = rules.filter(rule => rule.show);
  let summary = all ? (shop ? "Peste tot" : "Toate categoriile") : shop ? "Magazin" : "";
  if (!all && shown.length) {
    const target = shown.length === 1 ? byId.get(shown[0].id)?.name : "";
    summary += (shop ? " + " : "") + (target || (shown.length === 1 ? "O categorie" : shown.length + " categorii"));
    if (target && shown[0].scope === "tree") summary += " și subcategorii";
    if (target && shown[0].scope === "children") summary = (shop ? "Magazin + " : "") + "Subcategorii din " + target;
  }
  if (!all && !shown.length && shop) summary = "Doar în Magazin";
  if (rules.some(r=>!r.show)) summary += " · cu excepții";
  if (criteria) summary += " · min. " + countLabel(criteria.minimum);
  return summary;
}

function openVisibility(index) {
  displayIndex = index;
  const row = displayRow();
  displayDraft = copy(row.visibility || defaultVisibility());
  categoryMode = displayDraft.categories ? "all" : displayDraft.rules.length ? "chosen" : "none";
  previousCriteria = null;
  displayOriginal = JSON.stringify(displayDraft);
  testId = scope;
  $("visibility-name").textContent = row.label || "Filtru nou";
  renderVisibility();
  renderCriteria();
  $("visibility").showModal();
  $("visibility").querySelector(".scroll").scrollTop = 0;
  send("dirty",{value:true});
}

function renderVisibility() {
  $("visibility-error").textContent = "";
  action("shop").setAttribute("aria-checked",String(displayDraft.shop));
  $("category-default").value = categoryMode;
  $("category-help").textContent = {
    all:"Include automat și categoriile noi.",
    chosen:"Adaugă categoriile în care să apară.",
    none:"Ascuns în toate categoriile.",
  }[categoryMode];
  $("page-rules").hidden = categoryMode === "none";
  const rules = displayDraft.rules;
  $("targets").innerHTML = rules.map(({id,scope,show},i) => {
    const label = byId.get(id)?.name || "Categorie indisponibilă";
    const parent = lineage(id).slice(0,-1).map(key=>byId.get(key).name).join(" › ");
    const how = select("show",{yes:"Afișează",no:"Ascunde"},show ? "yes":"no","Acțiune pentru " + esc(label));
    const where = select("scope",{page:"Doar categoria",tree:"Cu subcategorii",children:"Doar subcategoriile"},scope,"Pagini pentru " + esc(label));
    return `<div class="target" data-rule="${i}" data-show="${show}">
      <div class="title"><strong>${esc(label)}</strong>${parent ? "<small>" + esc(parent) + "</small>" : ""}</div>
      ${how}${where}${button("delete-target","trash","Elimină regula pentru " + label,i)}</div>`;
  }).join("");
  action("add-target").disabled = rules.length >= 500;
  $("priority").textContent = rules.length ? "Dacă două reguli se suprapun, are prioritate categoria cea mai apropiată de pagina vizitată." :
    categoryMode === "all" ? "Poți ascunde filtrul în anumite categorii sau subcategorii." : "Poți alege mai multe categorii deodată.";
  testVisibility();
}

function addTargets() {
  if (!selectedTargets.size) return;
  $("scope-dialog").close();
  const first = displayDraft.rules.length;
  if (first + selectedTargets.size > 500) {
    $("visibility-error").textContent = "Poți adăuga până la 500 de reguli.";
    return;
  }
  for (const id of selectedTargets) {
    displayDraft.rules.push({id,scope:"page",show:!displayDraft.categories});
  }
  testId = displayDraft.rules[first].id;
  renderVisibility();
  $("targets").children[first].scrollIntoView({block:"nearest"});
}

function toggleCriteria() {
  if (displayDraft.criteria) {
    previousCriteria = displayDraft.criteria;
    delete displayDraft.criteria;
  } else {
    displayDraft.criteria = previousCriteria || {minimum:1,mode:"all",conditions:[]};
  }
  renderCriteria();
  if (displayDraft.criteria) $("requirements").scrollIntoView({block:"nearest"});
}

function renderCriteria() {
  const criteria = displayDraft.criteria;
  action("criteria").setAttribute("aria-checked",String(!!criteria));
  $("requirements").hidden = !criteria;
  if (criteria) {
    $("minimum").value = criteria.minimum || "";
    $("visibility-mode").value = criteria.mode;
    $("visibility-mode").hidden = criteria.conditions.length < 2;
    $("visibility-conditions").innerHTML = conditionRows(criteria.conditions, "visibility");
    action("add-visibility-condition").disabled = criteria.conditions.length >= 12;
  }
  testVisibility();
}

function visibilitySettings() {
  return categoryMode === "none" ? {...displayDraft, rules:[]} : displayDraft;
}

function visibilityError() {
  const data = visibilitySettings();
  if (categoryMode === "chosen" && !data.rules.some(r=>r.show)) return "Adaugă o categorie cu „Afișează” sau alege „Niciuna”.";
  if (!data.shop && categoryMode === "none") return "Alege cel puțin o pagină. Pentru a opri filtrul, folosește comutatorul din listă.";
  const criteria = data.criteria;
  if (!criteria) return "";
  if (!Number.isInteger(criteria.minimum) || criteria.minimum < 1 || criteria.minimum > 999999) return "Introdu un prag între 1 și 999999 de produse.";
  return criteria.conditions.map(conditionError).find(Boolean) || "";
}

function testVisibility() {
  $("visibility-error").textContent = "";
  $("test-name").textContent = byId.get(testId)?.name || "Pagina Magazin";
  const settings = visibilitySettings();
  $("minimum-unit").textContent = settings.criteria?.minimum === 1 ? "produs" : "produse";
  const result = $("test-result");
  const error = visibilityError();
  result.dataset.state = "off";
  if (error) { result.textContent = error; return; }
  const row = displayRow();
  if (!row.enabled) { result.textContent = "Filtrul este oprit din listă."; return; }
  if (!pageAllowsFilter(settings,testId,parentIds)) { result.textContent = "Ascuns pe această pagină."; return; }
  const page = pageData(testId);
  const count = countQualifyingProducts(settings.criteria, page.facts);
  if (settings.criteria && count < settings.criteria.minimum) {
    result.textContent = "Ascuns · " + countLabel(count) + " din minimum " + settings.criteria.minimum + ".";
    return;
  }
  if (!hasFilterOptions({...row,visibility:settings}, testId, page)) { result.textContent = "Pagina este inclusă, dar filtrul nu are opțiuni cu rezultate."; return; }
  result.dataset.state = "on";
  result.textContent = "Vizibil · " + countLabel(count) + (settings.criteria?.conditions.length ? " conform condițiilor." : " pe pagină.");
}

function hasFilterOptions(row,id,page) {
  if (row.allAttributes) return dynamicRows(row,id,page).length > 0;
  if (row.choices || row.attribute != null) return !!customOptions([row],page.products,categories,page.facts).get(row.id)?.length;
  if (row.id === "category") return categories.some(c => (c.parent_id || "") === id && (!id || pageData(c.id).products.length));
  if (row.id === "manufacturer" || row.id === "brand") return page.facts.some(f=>f[row.id].some(Boolean));
  return true;
}

function cancelVisibility() {
  const close = () => $("visibility").close();
  if (JSON.stringify(visibilitySettings()) === displayOriginal) close();
  else confirmAction("Renunți la reguli?", "Modificările din această fereastră se vor pierde.", "Renunță", close);
}

function applyVisibility() {
  const problem = visibilityError();
  if (problem) {
    $("visibility-error").textContent = problem;
    $("visibility-error").scrollIntoView({block:"nearest"});
    return;
  }
  const data = visibilitySettings();
  for (const condition of data.criteria?.conditions || []) condition.value = condition.value.trim();
  const row = displayRow();
  if (data.shop && data.categories && !data.rules.length && !data.criteria) delete row.visibility;
  else row.visibility = data;
  $("visibility").close();
  if (displayIndex == null) {
    $("edit-summary").textContent = visibilitySummary(row.visibility);
    if (row.allAttributes) showDynamicMatches();
  } else render();
}

$("category-default").onchange = e => {
  categoryMode = e.target.value;
  displayDraft.categories = categoryMode === "all";
  renderVisibility();
};
$("targets").onchange = e => {
  const rule = displayDraft.rules[e.target.closest(".target").dataset.rule];
  if (e.target.dataset.key === "show") rule.show = e.target.value === "yes";
  else rule.scope = e.target.value;
  e.target.closest(".target").dataset.show = String(rule.show);
  testVisibility();
};
$("minimum").oninput = e => { displayDraft.criteria.minimum = Number(e.target.value); testVisibility(); };
$("visibility-mode").onchange = e => { displayDraft.criteria.mode = e.target.value; testVisibility(); };
$("visibility-conditions").oninput = e => updateCondition(e,displayDraft.criteria.conditions,renderCriteria,testVisibility);
$("visibility").addEventListener("cancel", e => { e.preventDefault(); cancelVisibility(); });
$("visibility").addEventListener("close", () => send("dirty", {value:$("edit").open || dirty()}));
