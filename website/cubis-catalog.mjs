import { measure } from "./cubis-analytics.mjs";
import { breadcrumbMarkup, productTrail } from "./cubis-product-breadcrumbs.mjs";
import { categoryIcon, commerce, data, escapeHtml, icon, initShell, manufacturerLogo, money, previewUrl, productCard } from "./cubis-storefront.mjs?v=20261225-8";
import { searchProducts } from "./cubis-product-search.mjs?v=20261225-8";
import { normalize } from "./cubis-search-normalize.mjs";
import { catalogOptions, categoryOptions, customOptions, defaultFilters, filterPriceCeiling, filterScope, filtersForPage, limitedOptions, productFacts, standardFilters } from "./cubis-filter-rules.mjs?v=20261229-1";
import { bindGuarantees } from "./cubis-guarantees.mjs?v=20261225-8";

const state = {
  products: [],
  filters: { categories: [], brands: [], manufacturers: [] },
  query: "",
  categories: new Set(),
  brands: new Set(),
  manufacturers: new Set(),
  availability: new Set(),
  filterConfig: defaultFilters(),
  custom: new Map(),
  selections: new Map(),
  min: 0,
  max: Infinity,
  priceCeiling: 1000,
  sort: "recommended",
  page: 1,
  pageSize: 25,
};

const shellPromise = initShell({ active: "catalog" });

const filterEndpoint = "/shop-api/catalog-filters-api.php";

async function loadFilterConfig() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(filterEndpoint, { signal: controller.signal, cache: "no-store", credentials: "omit" });
    if (!response.ok) return null;
    const { version, settings, specifications } = await response.json();
    if (!version || (settings !== null && !Array.isArray(settings?.global))) return null;
    return { ...(settings || defaultFilters()), specifications, version };
  } catch {
    return null;
  } finally { clearTimeout(timeout); }
}

function watchFilters() {
  let loading = false;
  async function refresh() {
    if (document.hidden || loading) return;
    loading = true;
    try {
      const next = await loadFilterConfig();
      if (!next || next.version === state.filterConfig.version) return;
      state.filterConfig = next;
      renderFilterGroups(true);
      renderCatalog();
    } finally { loading = false; }
  }
  window.addEventListener("focus", refresh);
  window.addEventListener("pageshow", event => { if (event.persisted) refresh(); });
  document.addEventListener("visibilitychange", refresh);
  // Keep the local storefront in sync while testing on a second device.
  if (location.protocol === "http:" && location.port === "4173") setInterval(refresh, 15000);
}

function identity(row) {
  return String(row?.id || row?.slug || row?.name || "");
}

function filterSet(name) {
  return state.selections.get(name) || { category: state.categories, brand: state.brands, manufacturer: state.manufacturers, availability: state.availability }[name];
}

function countBy(rows, getter) {
  const counts = new Map();
  rows.forEach(row => {
    const values = Array.isArray(getter(row)) ? getter(row) : [getter(row)];
    values.filter(Boolean).forEach(value => counts.set(String(value), (counts.get(String(value)) || 0) + 1));
  });
  return counts;
}

function filterOption(name, value, label, count, checked = false, depth = 0, category = null, disabled = false) {
  const safeDepth = Math.max(0, Number(depth || 0));
  const unavailable = disabled ? ' title="Niciun produs în această categorie" aria-disabled="true"' : "";
  return `<label class="${safeDepth ? "is-child" : "is-root"}"${unavailable} style="--filter-depth:${safeDepth}"><input type="checkbox" name="${name}" value="${escapeHtml(value)}" ${checked ? "checked" : ""}${disabled ? " disabled" : ""}><span>${name === "manufacturer" ? manufacturerLogo(value) : name === "category" ? categoryIcon(category) : ""}${escapeHtml(label)}</span><b>${Number(count || 0)}</b></label>`;
}

function categoryDepth(category) {
  const byId = new Map(state.filters.categories.map(row => [identity(row), row]));
  let depth = 0;
  let current = category;
  const visited = new Set();
  while (current?.parent_id && !visited.has(String(current.parent_id)) && depth < 5) {
    visited.add(String(current.parent_id));
    current = byId.get(String(current.parent_id));
    depth += 1;
  }
  return depth;
}

function quickCategoryRows() {
  return state.filters.categories.filter(category => !category.parent_id);
}

function categoryProductCount(category) {
  return productsForCategories(new Set([identity(category)])).length;
}

function matchesCategory(product, values) {
  return !values.size || values.has(String(product.category_id || "")) ||
    values.has(String(product.categorySlug || "")) ||
    Boolean(product.category_ids?.some(id => values.has(String(id))));
}

function productsForCategories(selection) {
  const values = expandedCategorySelection(selection);
  return state.products.filter(product => matchesCategory(product, values));
}

function paintFilterIcon(fieldset, key) {
  if ((fieldset.dataset?.symbol || "") === (key || "")) return;
  fieldset.dataset.symbol = key || "";
  const control = fieldset.querySelector("legend button");
  const slot = control.firstElementChild;
  const hide = key === "none";
  control.classList.toggle("no-symbol", hide);
  slot.hidden = hide;
  if (hide) { slot.replaceChildren(); return; }
  const fallback = () => { slot.innerHTML = icon(slot.dataset.filterGroupIcon || "filter"); };
  if (!key || !/^[a-z0-9._:-]+$/i.test(key)) { fallback(); return; }
  const image = new Image();
  image.alt = "";
  image.className = "cs-filter-art";
  image.crossOrigin = "anonymous";
  image.onerror = () => {
    if (!slot.contains(image)) return;
    delete fieldset.dataset.symbol;
    fallback();
  };
  if (!key.startsWith("upload-")) {
    image.onload = () => {
      if (!slot.contains(image)) return;
      const ink = document.createElement("i");
      ink.className = "cs-filter-art";
      ink.style.maskImage = `url("${image.src}")`;
      slot.replaceChildren(ink);
    };
  }
  slot.replaceChildren(image);
  image.src = filterEndpoint + "?icon=" + encodeURIComponent(key);
}

function adaptRangeAndStock(groups, filters, categoryId, products) {
  const localPrice = limitedOptions(filters, "price", categoryId);
  if (localPrice || state.localPrice) {
    const ceiling = filterPriceCeiling(localPrice ? products : state.products, localPrice);
    if (ceiling !== state.priceCeiling || String(categoryId || "") !== lastCategory) {
      state.priceCeiling = ceiling;
      groups.price.querySelectorAll("input[type=range]").forEach(input => { input.max = String(ceiling); });
      resetPrice();
    }
    groups.price.querySelectorAll("[data-price-preset]").forEach(button => {
      const [min, max] = button.dataset.pricePreset.split(":");
      button.hidden = localPrice && !products.some(p => p.price >= Number(min) && (!max || p.price <= Number(max)));
    });
    groups.price.hidden = localPrice && !products.length;
  }
  state.localPrice = localPrice;
  const localStock = limitedOptions(filters, "availability", categoryId);
  groups.availability.querySelectorAll("input[name=availability]").forEach(input => {
    const unavailable = localStock && !products.some(p => Boolean(p.inStock) === (input.value === "in_stock"));
    input.closest("label").hidden = unavailable;
    if (unavailable) {
      input.checked = false;
      state.availability.delete(input.value);
    }
  });
  groups.availability.hidden = localStock && !products.length;
}

function arrangeFilters(selected, products, preserve = false) {
  const panel = document.querySelector("[data-filter-panel]");
  const help = panel.querySelector(".cs-filter-help");
  // Generated IDs and option values are positional and can shift after an edit.
  const previous = new Map();
  panel.querySelectorAll("[data-custom-filter]").forEach(node => {
    if (preserve) {
      const id = node.dataset.customFilter;
      const selectedOptions = state.custom.get(id).filter(option => state.selections.get(id).has(option.value));
      previous.set(node.dataset.source, {
        expanded: !node.classList.contains("is-collapsed"),
        labels: new Set(selectedOptions.map(option => option.label)),
      });
    }
    node.remove();
  });
  const groups = {
    category: panel.querySelector("[data-filter-categories]").closest("fieldset"),
    brand: panel.querySelector("[data-filter-brands]").closest("fieldset"),
    manufacturer: panel.querySelector("[data-filter-manufacturers]").closest("fieldset"),
    price: panel.querySelector("[name=price_min]").closest("fieldset"),
    availability: panel.querySelector("[name=availability]").closest("fieldset"),
  };
  groups.price.hidden = false;
  const list = filterScope(state.filterConfig, selected?.id, state.filters.categories);
  const readFacts = p => productFacts(p, state.categoryNames, state.filterConfig.specifications?.[p.apiId]);
  const facts = list.filters.some(f => f.enabled && (f.attribute || f.allAttributes || f.choices || f.visibility?.criteria))
    ? products.map(readFacts) : undefined;
  const filters = filtersForPage(list.filters, selected?.id, state.filters.categories, products, facts);
  adaptRangeAndStock(groups, filters, selected?.id, products);
  state.custom = customOptions(filters, products, state.filters.categories, facts,
    selected && (() => ({products:state.products, facts:state.products.map(readFacts)})));
  state.selections.clear();
  for (const { id, label, enabled, icon: symbol, origin, attribute } of filters) {
    if (Object.hasOwn(standardFilters, id)) {
      const fieldset = groups[id];
      fieldset.hidden ||= !enabled;
      fieldset.querySelector("legend button > span:nth-child(2)").textContent = label;
      if (!fieldset.hidden) paintFilterIcon(fieldset, symbol);
      panel.insertBefore(fieldset, help);
      // Keep direct category and manufacturer links working, even when their controls are hidden.
      if (!enabled && lastCategory !== undefined && id !== "category") {
        if (id === "price") resetPrice();
        else filterSet(id).clear();
        fieldset.querySelectorAll("input[type=checkbox]").forEach(input => { input.checked = false; });
      }
      continue;
    }
    const options = state.custom.get(id);
    if (!options?.length) continue;
    const source = JSON.stringify([origin || id, attribute]);
    const prior = previous.get(source);
    const checked = new Set(options.filter(option => option.matches.size && prior?.labels.has(option.label)).map(option => option.value));
    state.selections.set(id, checked);
    const fieldset = document.createElement("fieldset");
    fieldset.className = prior?.expanded ? "cs-filter-group" : "cs-filter-group is-collapsed";
    fieldset.dataset.source = source;
    fieldset.dataset.customFilter = id;
    fieldset.innerHTML = `<legend><button type="button" data-filter-group-toggle aria-expanded="${!!prior?.expanded}">
      <span>${icon("filter")}</span><span>${escapeHtml(label)}</span><span class="cs-filter-group__chevron" aria-hidden="true">${icon("chevron")}</span>
      </button></legend><div class="cs-filter-group__body"><div class="cs-filter-options">
      ${options.map(option => filterOption(id, option.value, option.label, option.matches.size, checked.has(option.value), 0, null, !option.matches.size)).join("")}
      </div></div>`;
    paintFilterIcon(fieldset, symbol);
    panel.insertBefore(fieldset, help);
  }
  const empty = !panel.querySelector("fieldset:not([hidden])");
  if (empty && document.body.classList.contains("cs-filter-open")) panel.querySelector("[data-filter-close]").click();
  panel.hidden = empty;
  document.querySelector("[data-filter-open]").hidden = empty;
  document.querySelector(".cs-catalog-layout").classList.toggle("no-filters", empty);
}

function renderFilterGroups(preserve = false) {
  const selected = state.filters.categories.find(row => state.categories.has(identity(row)));
  document.getElementById("catalog-page-title").textContent = selected?.name || "Magazin";
  const nav = document.querySelector(".cs-catalog-main .cs-breadcrumb");
  if (nav) {
    nav.innerHTML = breadcrumbMarkup(productTrail({ category_id: selected?.id }, state.filters.categories), escapeHtml, previewUrl);
    nav.lastElementChild?.setAttribute("aria-current", "page");
  }
  const list = filterScope(state.filterConfig,selected?.id,state.filters.categories);
  const entireCatalog = key => catalogOptions(list.filters,key,selected?.id);
  const categories = selected
    ? [selected, ...categoryOptions(state.filters.categories, identity(selected), entireCatalog("category"), categoryProductCount)]
    : quickCategoryRows();
  const products = productsForCategories(state.categories);
  const brandCounts = countBy(products, product => (product.brands || []).map(identity));
  const manufacturerCounts = countBy(products, product => [product.manufacturer_id, product.manufacturer_slug]);
  const categoryHost = document.querySelector("[data-filter-categories]");
  const brandHost = document.querySelector("[data-filter-brands]");
  const manufacturerHost = document.querySelector("[data-filter-manufacturers]");
  categoryHost.innerHTML = categories.map(row => filterOption("category", identity(row), row.name, categoryProductCount(row), row === selected, row === selected ? 0 : categoryDepth(row), row)).join("");
  categoryHost.closest("fieldset").hidden = !categories.length || Boolean(selected && categories.length === 1);

  function renderOptions(host, name, rows, counts, getValues) {
    const checked = filterSet(name);
    const available = entireCatalog(name) ? countBy(state.products,getValues) : counts;
    // A homepage logo can lead to a manufacturer with no products yet.
    const options = rows.filter(row => available.has(identity(row)) ||
      (name === "manufacturer" && !state.categories.size && checked.has(identity(row))));
    for (const value of checked) {
      if (!options.some(row => identity(row) === value) || (selected && !counts.has(value))) checked.delete(value);
    }
    host.closest("fieldset").hidden = !options.length;
    host.innerHTML = options.map(row => filterOption(name, identity(row), row.name, counts.get(identity(row)), checked.has(identity(row)), 0, null,
      selected && !counts.has(identity(row)))).join("");
  }
  renderOptions(brandHost, "brand", state.filters.brands, brandCounts, product => (product.brands || []).map(identity));
  renderOptions(manufacturerHost, "manufacturer", state.filters.manufacturers, manufacturerCounts, product => [product.manufacturer_id, product.manufacturer_slug]);
  document.querySelector("[data-brand-filter-search]").value = "";
  filterBrandOptions("");
  const inStock = products.filter(product => product.inStock).length;
  document.querySelector("[data-count-in-stock]").textContent = String(inStock);
  document.querySelector("[data-count-out-stock]").textContent = String(products.length - inStock);
  arrangeFilters(selected, products, preserve);
}

function matchesSet(set, values) {
  if (!set.size) return true;
  return values.some(value => set.has(String(value || "")));
}

function expandedCategorySelection(selection = state.categories) {
  if (!selection.size) return selection;
  const rows = state.filters.categories || [];
  const selectedIds = new Set();
  rows.forEach(row => {
    if (selection.has(identity(row)) || selection.has(String(row.slug || ""))) selectedIds.add(identity(row));
  });
  let changed = true;
  while (changed) {
    changed = false;
    rows.forEach(row => {
      if (selectedIds.has(String(row.parent_id || "")) && !selectedIds.has(identity(row))) {
        selectedIds.add(identity(row));
        changed = true;
      }
    });
  }
  const values = new Set(selection);
  rows.forEach(row => {
    if (!selectedIds.has(identity(row))) return;
    values.add(identity(row));
    if (row.slug) values.add(String(row.slug));
  });
  return values;
}

function filteredRows() {
  const categorySelection = expandedCategorySelection();
  const candidates = state.query ? searchProducts(state.products, state.query) : state.products;
  const rows = candidates.map(product => ({ product })).filter(({ product }) => {
    if (!matchesCategory(product, categorySelection)) return false;
    if (!matchesSet(state.brands, (product.brands || []).flatMap(brand => [brand.id, brand.slug, brand.name]))) return false;
    if (!matchesSet(state.manufacturers, [product.manufacturer_id, product.manufacturer_slug, product.manufacturerName])) return false;
    if (state.availability.size && !state.availability.has(product.inStock ? "in_stock" : "out_of_stock")) return false;
    if (product.price < state.min || product.price > state.max) return false;
    for (const [key, values] of state.selections) {
      if (values.size && !state.custom.get(key).some(option => values.has(option.value) && option.matches.has(product))) return false;
    }
    return true;
  });
  rows.sort((first, second) => {
    if (state.sort === "price_asc") return first.product.price - second.product.price;
    if (state.sort === "price_desc") return second.product.price - first.product.price;
    if (state.sort === "name_asc") return first.product.name.localeCompare(second.product.name, "ro");
    if (state.sort === "rating_desc") return (second.product.rating || 0) - (first.product.rating || 0);
    if (state.query) return 0; // Stable sort preserves relevance.
    return Number(second.product.inStock) - Number(first.product.inStock)
      || Number(second.product.featured) - Number(first.product.featured)
      || Number(first.product.featured_rank ?? Number.MAX_SAFE_INTEGER) - Number(second.product.featured_rank ?? Number.MAX_SAFE_INTEGER);
  });
  return rows.map(row => row.product);
}

function activeFilterCount() {
  const custom = [...state.selections.values()].reduce((count, values) => count + values.size, 0);
  return custom + state.categories.size + state.brands.size + state.manufacturers.size + state.availability.size + Number(Boolean(state.query)) + Number(state.min > 0) + Number(state.max < state.priceCeiling);
}

function renderChips() {
  const host = document.querySelector("[data-active-filters]");
  const definitions = [
    ["category", state.categories, state.filters.categories],
    ["brand", state.brands, state.filters.brands],
    ["manufacturer", state.manufacturers, state.filters.manufacturers],
  ];
  const chips = [];
  for (const [id, values] of state.selections) {
    const group = state.custom.get(id);
    definitions.push([id, values, group.map(row => ({ id: row.value, name: row.label }))]);
  }
  definitions.forEach(([type, selected, rows]) => selected.forEach(value => {
    const row = rows.find(item => identity(item) === value);
    const label = String(row?.name || value);
    chips.push(`<button type="button" data-remove-filter="${type}" data-value="${escapeHtml(value)}" aria-label="Elimină filtrul ${escapeHtml(label)}"><span>${type === "manufacturer" ? manufacturerLogo(value) : type === "category" ? categoryIcon(row) : ""}${escapeHtml(label)}</span>${icon("close")}</button>`);
  }));
  state.availability.forEach(value => chips.push(`<button type="button" data-remove-filter="availability" data-value="${value}" aria-label="Elimină filtrul ${value === "in_stock" ? "În stoc" : "Stoc epuizat"}"><span>${value === "in_stock" ? "În stoc" : "Stoc epuizat"}</span>${icon("close")}</button>`));
  if (state.query) chips.push(`<button type="button" data-remove-filter="query" aria-label="Elimină filtrul de căutare"><span>Căutare: ${escapeHtml(state.query)}</span>${icon("close")}</button>`);
  if (state.min > 0 || state.max < state.priceCeiling) chips.push(`<button type="button" data-remove-filter="price" aria-label="Elimină filtrul de preț"><span>${escapeHtml(money(state.min))} – ${escapeHtml(money(state.max))}</span>${icon("close")}</button>`);
  if (chips.length) chips.push(`<button class="is-reset" type="button" data-reset-filters>${icon("rotate")}<span>Resetează toate filtrele</span></button>`);
  host.innerHTML = chips.join("");
  const mobileCount = document.querySelector("[data-mobile-filter-count]");
  mobileCount.textContent = String(activeFilterCount());
  mobileCount.hidden = activeFilterCount() === 0;
}

function paginationSequence(pageCount) {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1);
  const pages = new Set([1, pageCount, state.page - 1, state.page, state.page + 1].filter(page => page >= 1 && page <= pageCount));
  const sorted = [...pages].sort((a, b) => a - b);
  const output = [];
  sorted.forEach((page, index) => {
    if (index && page - sorted[index - 1] > 1) output.push("…");
    output.push(page);
  });
  return output;
}

function emptyCatalog() {
  const emptyShop = !state.products.length;
  const emptyCategory = state.categories.size === 1 && activeFilterCount() === 1;
  const title = emptyShop ? "Momentan nu avem produse" : emptyCategory ? "Nu sunt produse în această categorie" : "Nu am găsit produse";
  const hint = emptyShop ? "Spune-ne ce cauți și te ajutăm să găsești produsul potrivit."
    : emptyCategory ? "Încearcă o altă categorie sau explorează întregul magazin."
    : state.query ? "Verifică denumirea produsului sau încearcă o căutare mai scurtă."
    : "Elimină un filtru sau resetează selecția pentru a vedea toate produsele.";
  const action = emptyShop
    ? `<a href="${previewUrl("/contact")}">${icon("headset")} Contactează-ne</a>`
    : emptyCategory
      ? `<button type="button" data-reset-filters>Vezi toate produsele ${icon("arrow")}</button>`
      : `<button type="button" data-reset-filters>${icon("rotate")} Resetează filtrele</button>`;
  return `<div class="cs-catalog-empty">
    <img src="/assets/catalog-empty.svg" width="160" height="116" alt="">
    <h2>${title}</h2><p>${hint}</p>${action}
  </div>`;
}

let lastCategory;
function renderCatalog({ scroll = false } = {}) {
  const category = [...state.categories][0] || "";
  if (category !== lastCategory) {
    renderFilterGroups();
    lastCategory = category;
  }
  const rows = filteredRows();
  const pageCount = Math.max(1, Math.ceil(rows.length / state.pageSize));
  state.page = Math.min(state.page, pageCount);
  const start = (state.page - 1) * state.pageSize;
  const visible = rows.slice(start, start + state.pageSize);
  const grid = document.querySelector("[data-catalog-grid]");
  grid.dataset.visibleCount = String(Math.min(visible.length, 5));
  const lastRowCount = visible.length ? visible.length % 5 || Math.min(visible.length, 5) : 0;
  grid.dataset.lastRowCount = String(lastRowCount);
  grid.innerHTML = visible.length
    ? visible.map(product => productCard(product, { showDescription: true })).join("")
    : emptyCatalog();
  if (visible.length > 5 && lastRowCount <= 2) {
    [...grid.querySelectorAll(".cs-product-card")].slice(-lastRowCount).forEach(card => card.classList.add("is-wide-card"));
  }
  const range = document.querySelector("[data-results-range]");
  range.textContent = rows.length ? `${start + 1}–${Math.min(start + state.pageSize, rows.length)} din ${rows.length} produse` : "0 produse";
  const pager = document.querySelector("[data-catalog-pagination]");
  pager.innerHTML = `<button class="is-nav is-prev" type="button" data-page="${state.page - 1}" ${state.page <= 1 ? "disabled" : ""} aria-label="Pagina anterioară">${icon("chevron")}</button>${paginationSequence(pageCount).map(page => page === "…" ? `<span class="cs-pagination__ellipsis">…</span>` : `<button type="button" data-page="${page}" class="${page === state.page ? "is-active" : ""}" ${page === state.page ? 'aria-current="page"' : ""} aria-label="Pagina ${page}">${page}</button>`).join("")}<button class="is-nav is-next" type="button" data-page="${state.page + 1}" ${state.page >= pageCount ? "disabled" : ""} aria-label="Pagina următoare">${icon("chevron")}</button>`;
  renderChips();
  const loadMore = document.querySelector("[data-mobile-load-more]");
  if (loadMore) loadMore.hidden = start + visible.length >= rows.length;
  commerce.sync();
  if (scroll) document.querySelector("[data-catalog-grid]")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}

function syncFromControls() {
  const panel = document.querySelector("[data-filter-panel]");
  state.categories = new Set([...panel.querySelectorAll('input[name="category"]:checked')].map(input => input.value));
  state.brands = new Set([...panel.querySelectorAll('input[name="brand"]:checked')].map(input => input.value));
  state.manufacturers = new Set([...panel.querySelectorAll('input[name="manufacturer"]:checked')].map(input => input.value));
  state.availability = new Set([...panel.querySelectorAll('input[name="availability"]:checked')].map(input => input.value));
  for (const [key, values] of state.selections) {
    values.clear();
    panel.querySelectorAll(`input[name="${CSS.escape(key)}"]:checked`).forEach(input => values.add(input.value));
  }
  state.min = Math.max(0, Number(panel.querySelector('[name="price_min"]').value || 0));
  state.max = Math.max(state.min, Number(panel.querySelector('[name="price_max"]').value || state.priceCeiling));
  state.page = 1;
  renderCatalog();
}

function syncPriceTrack() {
  const panel = document.querySelector("[data-filter-panel]");
  const track = panel?.querySelector(".cs-price-range-wrap");
  if (!track) return;
  const ceiling = Math.max(1, state.priceCeiling);
  track.style.setProperty("--range-min", `${Math.min(100, Math.max(0, state.min / ceiling * 100))}%`);
  track.style.setProperty("--range-max", `${Math.min(100, Math.max(0, state.max / ceiling * 100))}%`);
}

function resetPrice() {
  state.min = 0; state.max = state.priceCeiling;
  document.querySelector('[name="price_min"]').value = "0";
  document.querySelector('[name="price_max"]').value = String(state.priceCeiling);
  document.querySelector('[name="price_range_min"]').value = "0";
  document.querySelector('[name="price_range"]').value = String(state.priceCeiling);
  document.querySelectorAll("[data-price-preset]").forEach(button => button.classList.remove("is-active"));
  syncPriceTrack();
}

function resetFilters() {
  state.query = "";
  state.categories.clear(); state.brands.clear(); state.manufacturers.clear(); state.availability.clear();
  state.selections.forEach(values => values.clear());
  state.page = 1;
  document.querySelectorAll("[data-filter-panel] input[type='checkbox']").forEach(input => { input.checked = false; });
  resetPrice();
  const brandSearch = document.querySelector("[data-brand-filter-search]");
  if (brandSearch) {
    brandSearch.value = "";
    filterBrandOptions("");
  }
  history.replaceState(null, "", previewUrl("/magazin#catalog"));
  renderCatalog();
}

function filterBrandOptions(query) {
  const needle = normalize(query);
  const labels = [...document.querySelectorAll("[data-filter-brands] label")];
  let visible = 0;
  labels.forEach(label => {
    const matches = !needle || normalize(label.textContent).includes(needle);
    label.classList.toggle("is-search-hidden", !matches);
    if (matches) visible += 1;
  });
  const empty = document.querySelector("[data-brand-search-empty]");
  if (empty) empty.hidden = visible > 0 || labels.length === 0;
}

function bindFilters() {
  const panel = document.querySelector("[data-filter-panel]");
  panel.addEventListener("change", event => {
    if (event.target.name === "category" && event.target.checked) {
      panel.querySelectorAll('input[name="category"]').forEach(input => { input.checked = input === event.target; });
    }
    if (event.target.matches('input[type="checkbox"]')) syncFromControls();
  });
  panel.addEventListener("input", event => {
    if (!["price_min", "price_max", "price_range_min", "price_range"].includes(event.target.name)) return;
    const minInput = panel.querySelector('[name="price_min"]');
    const maxInput = panel.querySelector('[name="price_max"]');
    const minRange = panel.querySelector('[name="price_range_min"]');
    const maxRange = panel.querySelector('[name="price_range"]');
    if (event.target.name === "price_range_min") minInput.value = String(Math.min(Number(event.target.value), Number(maxRange.value)));
    if (event.target.name === "price_range") maxInput.value = String(Math.max(Number(event.target.value), Number(minRange.value)));
    if (event.target.name === "price_min") minRange.value = String(Math.min(Number(event.target.value || 0), Number(maxInput.value || state.priceCeiling)));
    if (event.target.name === "price_max") maxRange.value = String(Math.max(Number(event.target.value || state.priceCeiling), Number(minInput.value || 0)));
    panel.querySelectorAll("[data-price-preset]").forEach(button => button.classList.remove("is-active"));
    syncFromControls();
    syncPriceTrack();
  });
  document.querySelector("[data-brand-filter-search]")?.addEventListener("input", event => filterBrandOptions(event.target.value));
  panel.addEventListener("click", event => {
    const button = event.target.closest("[data-filter-group-toggle]");
    if (!button) return;
    const group = button.closest(".cs-filter-group");
    const expanded = button.getAttribute("aria-expanded") !== "false";
    button.setAttribute("aria-expanded", String(!expanded));
    group?.classList.toggle("is-collapsed", expanded);
    if (!expanded && group) {
      group.classList.remove("is-opening");
      void group.offsetWidth;
      group.classList.add("is-opening");
      window.setTimeout(() => group.classList.remove("is-opening"), 420);
    }
  });
  document.addEventListener("click", event => {
    const pricePreset = event.target.closest("[data-price-preset]");
    if (pricePreset) {
      const [rawMin, rawMax] = String(pricePreset.dataset.pricePreset || "0:").split(":");
      const minimum = Math.min(state.priceCeiling, Math.max(0, Number(rawMin || 0)));
      const maximum = rawMax === "" ? state.priceCeiling : Math.min(state.priceCeiling, Math.max(minimum, Number(rawMax || state.priceCeiling)));
      panel.querySelector('[name="price_min"]').value = String(minimum);
      panel.querySelector('[name="price_max"]').value = String(maximum);
      panel.querySelector('[name="price_range_min"]').value = String(minimum);
      panel.querySelector('[name="price_range"]').value = String(maximum);
      panel.querySelectorAll("[data-price-preset]").forEach(button => button.classList.toggle("is-active", button === pricePreset));
      syncFromControls();
      syncPriceTrack();
      return;
    }
    const reset = event.target.closest("[data-reset-filters]");
    if (reset) { event.preventDefault(); resetFilters(); return; }
    const remove = event.target.closest("[data-remove-filter]");
    if (remove) {
      const type = remove.dataset.removeFilter;
      if (type === "query") state.query = "";
      else if (type === "price") resetPrice();
      else {
        filterSet(type)?.delete(remove.dataset.value);
        const input = panel.querySelector(`input[name='${type}'][value='${CSS.escape(remove.dataset.value || "")}']`);
        if (input) input.checked = false;
      }
      state.page = 1; renderCatalog(); return;
    }
    const page = event.target.closest("[data-page]");
    if (page && !page.disabled) { state.page = Number(page.dataset.page); renderCatalog({ scroll: true }); return; }
  });
  document.querySelectorAll("[data-catalog-sort]").forEach(select => select.addEventListener("change", event => {
    state.sort = event.target.value;
    state.page = 1;
    document.querySelectorAll("[data-catalog-sort]").forEach(peer => { peer.value = state.sort; });
    const label = document.querySelector("[data-mobile-sort-label]");
    if (label) label.textContent = event.target.selectedOptions[0]?.textContent || "Recomandate";
    renderCatalog();
  }));
  document.querySelector("[data-page-size]").addEventListener("change", event => { state.pageSize = Number(event.target.value || 25); state.page = 1; renderCatalog(); });
  document.querySelector("[data-mobile-load-more]")?.addEventListener("click", () => {
    state.page = 1;
    state.pageSize = Math.min(state.products.length || state.pageSize + 5, state.pageSize + 5);
    renderCatalog();
  });
}

function bindFilterDrawer() {
  const panel = document.querySelector("[data-filter-panel]");
  const scrim = document.querySelector("[data-filter-scrim]");
  const trigger = document.querySelector("[data-filter-open]");
  const mobile = matchMedia("(max-width: 768px)");
  const panelAnchor = document.createComment("filter-panel-anchor");
  const scrimAnchor = document.createComment("filter-scrim-anchor");
  panel.before(panelAnchor);
  scrim.before(scrimAnchor);
  let closeTimer = 0;
  let openFrame = 0;

  const restoreDrawer = () => {
    if (panelAnchor.isConnected) panelAnchor.after(panel);
    if (scrimAnchor.isConnected) scrimAnchor.after(scrim);
  };
  const open = () => {
    window.clearTimeout(closeTimer);
    window.cancelAnimationFrame(openFrame);
    if (mobile.matches) document.body.append(scrim, panel);
    scrim.hidden = false;
    document.body.classList.add("cs-filter-open");
    trigger.setAttribute("aria-expanded", "true");
    void panel.offsetWidth;
    openFrame = requestAnimationFrame(() => {
      openFrame = 0;
      panel.classList.add("is-open");
      scrim.classList.add("is-open");
      panel.querySelector("[data-filter-close]")?.focus();
    });
  };
  const close = () => {
    if (!panel.classList.contains("is-open") && !openFrame) return;
    window.cancelAnimationFrame(openFrame);
    openFrame = 0;
    panel.classList.remove("is-open");
    scrim.classList.remove("is-open");
    document.body.classList.remove("cs-filter-open");
    trigger.setAttribute("aria-expanded", "false");
    closeTimer = window.setTimeout(() => {
      if (panel.classList.contains("is-open")) return;
      scrim.hidden = true;
      restoreDrawer();
    }, 360);
  };
  trigger.addEventListener("click", open);
  mobile.addEventListener("change", () => {
    if (mobile.matches) return;
    close();
    window.clearTimeout(closeTimer);
    scrim.hidden = true;
    restoreDrawer();
  });
  panel.addEventListener("change", event => {
    if (event.target.name === "category" && event.target.checked && panel.classList.contains("is-open")) close();
  });
  document.querySelectorAll("[data-filter-close]").forEach(button => button.addEventListener("click", close));
  document.addEventListener("keydown", event => { if (event.key === "Escape") close(); });
}

function applyUrlState() {
  const params = new URLSearchParams(location.search);
  const page = Number(params.get("page"));
  if (Number.isSafeInteger(page) && page > 0) state.page = page;
  state.query = params.get("q") || "";
  // Never send a visitor's raw search input. It can contain contact details.
  if (state.query.trim()) measure("search", { search_term: "catalog", search_length: state.query.length });
  const targets = { category: state.categories, brand: state.brands, manufacturer: state.manufacturers };
  Object.entries(targets).forEach(([name, target]) => {
    const value = params.get(name);
    if (value) {
      const rows = name === "category" ? state.filters.categories : state.filters[name + "s"];
      const row = rows.find(item => identity(item) === value || item.slug === value || item.name === value);
      target.add(row ? identity(row) : value);
    }
  });
  if (params.get("sort")) state.sort = params.get("sort");
  document.querySelectorAll("[data-catalog-sort]").forEach(select => { select.value = state.sort; });
  const label = document.querySelector("[data-mobile-sort-label]");
  if (label) label.textContent = document.querySelector("[data-catalog-sort] option:checked")?.textContent || "Recomandate";
}

async function initialize() {
  bindGuarantees();
  document.querySelector("[data-assistance-icon]").innerHTML = icon("user");
  document.querySelector("[data-filter-icon]").innerHTML = icon("filter");
  document.querySelector("[data-brand-search-icon]").innerHTML = icon("search");
  document.querySelectorAll("[data-reset-filter-icon]").forEach(node => { node.innerHTML = icon("rotate"); });
  document.querySelector("[data-filter-help-icon]").innerHTML = icon("headset");
  document.querySelectorAll("[data-filter-close-icon]").forEach(node => { node.innerHTML = icon("close"); });
  document.querySelectorAll("[data-filter-chevron]").forEach(node => { node.innerHTML = icon("chevron"); });
  document.querySelector("[data-mobile-load-more-icon]").innerHTML = icon("chevron");
  document.querySelectorAll("[data-filter-group-icon]").forEach(node => { node.innerHTML = icon(node.dataset.filterGroupIcon); });
  document.querySelectorAll("[data-catalog-trust]").forEach(node => { node.innerHTML = icon(node.dataset.catalogTrust); });
  try {
    const [{ filters }, products, filterConfig] = await Promise.all([shellPromise, data.catalog(), loadFilterConfig()]);
    if (filterConfig) state.filterConfig = filterConfig;
    state.filters = filters;
    state.categoryNames = new Map(filters.categories.map(c => [String(c.id), c.name]));
    state.products = products;
    state.priceCeiling = filterPriceCeiling(products);
    state.max = state.priceCeiling;
    const panel = document.querySelector("[data-filter-panel]");
    panel.querySelector('[name="price_min"]').value = "0";
    panel.querySelector('[name="price_max"]').value = String(state.priceCeiling);
    panel.querySelector('[name="price_range_min"]').max = String(state.priceCeiling);
    panel.querySelector('[name="price_range_min"]').value = "0";
    panel.querySelector('[name="price_range"]').max = String(state.priceCeiling);
    panel.querySelector('[name="price_range"]').value = String(state.priceCeiling);
    applyUrlState();
    bindFilters();
    bindFilterDrawer();
    syncPriceTrack();
    panel.querySelectorAll("input[type='checkbox']").forEach(input => { input.checked = filterSet(input.name)?.has(input.value) || false; });
    renderCatalog();
    document.querySelector("[data-server-categories]")?.remove();
    document.body.removeAttribute("data-server-rendered");
    watchFilters();
  } catch (error) {
    if (document.querySelector("[data-catalog-grid] .cs-native-card")) return;
    document.querySelector("[data-catalog-grid]").innerHTML = `<div class="cs-catalog-empty">${icon("info")}<h2>Catalogul nu a putut fi încărcat</h2><p>${escapeHtml(error.message)}</p><button type="button" onclick="location.reload()">${icon("rotate")} Încearcă din nou</button></div>`;
  }
}

initialize();
