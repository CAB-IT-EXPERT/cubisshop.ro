// Only source definitions are saved. Suggestions, counts and values come from the current catalog.
let knownAttributes = [], unavailable = false, sources;
const sourceType = row => row.allAttributes ? "all" : row.attribute != null ? "single" : row.choices ? "manual" : "standard";

function refreshAttributes(data) {
  unavailable = !!data.attributesUnavailable;
  knownAttributes = attributeCatalog(pageData("").facts);
  $("attribute-names").innerHTML = knownAttributes.map(({label}) => `<option value="${esc(label)}"></option>`).join("");
}

function initSource() {
  sources = {
    all:{allAttributes:true, excluded:[],label:"Specificații automate"},
    single:{attribute:"",separator:"whole",label:""},
    manual:{choices:[newChoice()],label:""},
  };
  $("find-attribute").value = "";
  renderSource();
}

function changeSource(next) {
  const type = sourceType(editing);
  if (type === next || !Object.hasOwn(sources,next)) return;
  // Switching back before Apply restores unsaved conditions and names.
  for (const key of Object.keys(sources[type])) {
    sources[type][key] = editing[key] ?? sources[type][key];
    delete editing[key];
  }
  Object.assign(editing,sources[next]);
  current = 0;
  renderSource();
}

function renderSource() {
  const type = sourceType(editing);
  const standard = type === "standard";
  $("sources").hidden = standard;
  $("attribute-warning").hidden = !unavailable;
  $("single-source").hidden = type !== "single";
  $("all-source").hidden = type !== "all";
  $("label-title").textContent = type === "all" ? "Numele grupului în aplicație" : "Numele filtrului în magazin";
  $("label").value = editing.label;
  $("edit-scope").textContent = standard ? "Filtru standard" : type === "manual" ? "Filtru personalizat" : "Actualizare automată din produse";
  paintEditLimit();
  $("standard-note").hidden = !standard || !$("edit-limit").hidden;
  $("standard-note").textContent = standard ? standardHints[editing.id] + ". Opțiunile se actualizează automat din catalog." : "";
  $("examples").hidden = type !== "manual" || editingIndex !== -1;
  $("builder").hidden = type !== "manual";
  $("matches").hidden = standard;
  $("matches").replaceChildren();
  $("validation").textContent = "";
  action("remove").hidden = standard || editingIndex === -1;
  if (standard) return;
  document.querySelectorAll("[data-source]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.source === type)));
  $("source-explainer").textContent = {
    all:"O singură regulă pentru toate specificațiile. Dacă adaugi mâine un produs cu „Tensiune”, filtrul apare automat pe paginile potrivite.",
    single:"Alege o specificație sau scrie una nouă. Valorile se preiau automat din Produse → Specificații. Numărul de lângă fiecare nume indică produsele găsite.",
    manual:"Tu denumești opțiunile și alegi produsele prin condiții. Încearcă „Buget” pentru a crea două intervale de preț pe care le poți modifica.",
  }[type];
  if (type === "manual") return renderChoice();
  if (type === "single") {
    $("attribute").value = editing.attribute;
    $("separator").value = editing.separator || "whole";
    separatorExample();
    suggestAttributes();
  } else renderExclusions();
  showDynamicMatches();
}

function suggestAttributes() {
  const query = folded(editing.attribute);
  const list = knownAttributes.filter(({key}) => key.includes(query));
  $("attribute-list").innerHTML = list.map(({label,key,count}) =>
    `<button type="button" data-action="use-attribute" data-name="${esc(label)}" aria-pressed="${key === query}">${esc(label)}<small>${count}</small></button>`
  ).join("") || (query ? "<p>Îl poți salva acum. Va apărea după completarea primei valori la produse.</p>" : "");
}

function chooseAttribute(value) {
  if (!editing.label || editing.label === editing.attribute.slice(0,60)) {
    editing.label = value.slice(0,60);
    $("label").value = editing.label;
  }
  editing.attribute = value;
  $("attribute").value = value;
  suggestAttributes();
  showDynamicMatches();
}

function renderExclusions() {
  const excluded = new Set(editing.excluded.map(folded));
  const rows = new Map(knownAttributes.map(a => [a.key,a]));
  for (const label of editing.excluded) {
    const key = folded(label);
    if (!rows.has(key)) rows.set(key,{label,key,count:0});
  }
  const query = folded($("find-attribute").value);
  const separate = new Set(resolved().filters.filter(r=>!r.allAttributes && r.id!==editing.id).flatMap(r=>[r.attribute,r.label]).filter(Boolean).map(folded));
  const available = knownAttributes.filter(a=>!separate.has(a.key));
  const included = available.filter(a=>!excluded.has(a.key)).length;
  $("inclusion-summary").textContent = included + " din " + available.length + " incluse automat. Numerele indică produsele găsite.";
  const html = [...rows.values()].filter(a => a.key.includes(query)).map(({key,label,count}) =>
    `<label><input type="checkbox" value="${esc(label)}" ${separate.has(key) ? "disabled" : excluded.has(key) ? "" : "checked"}><span>${esc(label)}</span><small>${separate.has(key) ? "Separat" : count}</small></label>`
  ).join("");
  const future = query && !rows.has(query) ? `<button type="button" class="quiet" data-action="exclude-future">${icon("none")}Exclude „${esc($("find-attribute").value.trim())}”</button>` : "";
  $("all-attributes").innerHTML = html + future || "<p>Atributele vor apărea aici când completezi specificațiile produselor.</p>";
  action("allow-all").disabled = !excluded.size;
}

function showDynamicMatches() {
  const box = $("matches");
  if (editing.allAttributes) {
    const count = dynamicRows(editing,scope, pageData(scope)).length;
    const excluded = editing.excluded.length;
    const note = excluded === 0 ? "Atributele noi se includ automat" :
      excluded === 1 ? "Un atribut exclus manual" : excluded + " atribute excluse manual";
    const categoriesOnly = !scope && editing.visibility?.shop === false;
    const headline = categoriesOnly ? "Doar în categoriile cu valori" :
      (count === 1 ? "1 filtru" : count + " filtre") + " în previzualizare";
    box.innerHTML = `<strong>${icon("eye")}${headline}</strong>` +
      `<small>${categoriesOnly ? "Ascuns pe pagina Magazin" : esc(byId.get(scope)?.name || "Pagina Magazin")} · ${note}</small>`;
    return;
  }
  const options = attributeOptions(editing,subset,facts);
  if (!options.length) {
    box.textContent = folded(editing.attribute) ? "Nu există încă valori pe pagina din previzualizare. Filtrul rămâne ascuns aici." : "Alege denumirea pentru a vedea valorile găsite.";
    return;
  }
  const takeover = resolved().filters.some(row=>row.allAttributes && row.id !== editing.id &&
    !row.excluded.some(label=>folded(label)===folded(editing.attribute)));
  box.innerHTML = `<details><summary><strong>${icon("eye")}${options.length === 1 ? "O valoare" : options.length + " valori"} · ${esc(options.slice(0,3).map(o=>o.label.slice(0,24)).join(", "))}${options.length>3 ? "…" : ""}</strong>${icon("down")}</summary><div class="results">${options.map(o=>`<p>${esc(o.label)} <small> · ${countLabel(o.matches.size)}</small></p>`).join("")}</div></details>` +
    (takeover ? '<p class="source-owner">Acest filtru înlocuiește regula automată pentru atribut pe toate paginile. Verifică „Unde apare”.</p>' : "");
}

function dynamicRows(row, id, page) {
  const rows = resolved().filters.map(r=>r.id === row.id ? row : r);
  if (!rows.includes(row)) rows.push(row);
  return filtersForPage(rows,id,categories,page.products,page.facts).filter(f => f.origin === row.id);
}

function excludeAttribute(label, exclude) {
  editing.excluded = editing.excluded.filter(x=>folded(x)!==folded(label));
  if (exclude) editing.excluded.push(label);
  action("allow-all").disabled = !editing.excluded.length;
  showDynamicMatches();
}

function separatorExample() {
  const delimiter = {comma:", ",semicolon:"; ",slash:" / ",pipe:" | "}[$("separator").value];
  $("separator-example").textContent = delimiter
    ? "Exemplu „USB" + delimiter + "HDMI” devine două opțiuni, „USB” și „HDMI”."
    : "„USB, HDMI” rămâne o singură opțiune. Alege virgulă dacă vrei două opțiuni.";
}
$("all-attributes").onchange = e => {
  const box = $("all-attributes");
  const top = box.scrollTop;
  const index = [...box.querySelectorAll("input")].indexOf(e.target);
  excludeAttribute(e.target.value,!e.target.checked);
  renderExclusions();
  box.scrollTop = top;
  box.querySelectorAll("input")[index]?.focus({preventScroll:true});
};
$("find-attribute").oninput = renderExclusions;
$("attribute").oninput = e => chooseAttribute(e.target.value);
$("separator").onchange = e => { editing.separator = e.target.value; separatorExample(); showDynamicMatches(); };
action("allow-all").onclick = () => { editing.excluded = []; renderExclusions(); showDynamicMatches(); };
