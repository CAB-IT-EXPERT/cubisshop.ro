// Same evaluator in the storefront and in both CRM previews. No executable expressions.
export const standardFilters = {
  category: "Categorie", brand: "Compatibilitate", manufacturer: "Producător",
  price: "Preț (RON)", availability: "Disponibilitate",
};

// Zero-based position among visible accordions. The stock switch has no panel.
export function filterStartsOpen(position, isPrice) {
  return isPrice || position < 2;
}

// The three navigation filters default to local values in older configurations.
export function catalogOptions(filters, id, categoryId) {
  return Boolean(categoryId) && filters.find(row => row.id === id)?.valueScope === "catalog";
}

export function limitedOptions(filters, id, categoryId) {
  return Boolean(categoryId) && filters.some(row => row.id === id && row.enabled && row.valueScope === "category");
}

export function filterPriceCeiling(products, local = false) {
  const maximum = products.reduce((max, p) => Math.max(max, Number(p.price) || 0), local ? 0 : 100);
  return Math.max(1, Math.ceil(maximum / 10) * 10);
}

// Keep the current category as the navigation anchor, never as a subcategory.
export function categoryOptions(rows, selectedId, all, count) {
  if (!selectedId) return rows.filter(row => !row.parent_id);
  if (!all) return rows.filter(row => String(row.parent_id) === String(selectedId) && count(row) > 0);
  const children = new Map();
  for (const row of rows) {
    const parent = String(row.parent_id || "");
    if (!children.has(parent)) children.set(parent,[]);
    children.get(parent).push(row);
  }
  const results = [], seen = new Set();
  const visit = parent => {
    for (const row of children.get(parent) || []) {
      const id = String(row.id);
      if (seen.has(id)) continue;
      seen.add(id);
      if (id !== String(selectedId) && count(row)) results.push(row);
      visit(id);
    }
  };
  visit("");
  return results;
}

export function defaultFilters() {
  return { global: Object.entries(standardFilters).map(([id, label]) => ({ id, label, enabled: true })), categories: {} };
}

export const ruleFields = {
  attribute: "Specificație",
  name: "Titlu produs", sku: "SKU", description: "Descriere scurtă", model: "Model",
  manufacturer: "Producător", brand: "Compatibilitate", category: "Categorie",
  option: "Valoare opțiune", price: "Preț (lei)", rating: "Rating", stock: "Disponibilitate",
  sale: "Reducere",
};

export const operators = {
  exists: "este completată", missing: "lipsește",
  contains: "conține", equals: "este", starts: "începe cu", excludes: "nu conține",
  min: "cel puțin", max: "cel mult", above: "mai mare decât", below: "mai mic decât",
};
export function operatorsFor(field) {
  if (field === "attribute") return ["equals", "contains", "starts", "excludes", "exists", "missing", "min", "max", "above", "below"];
  if (field === "price" || field === "rating") return ["min", "max", "equals", "above", "below"];
  if (field === "stock" || field === "sale") return ["equals"];
  return ["contains", "equals", "starts", "excludes"];
}

export function folded(text) {
  return String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLowerCase();
}

export function filterScope(config, categoryId, categories) {
  const parents = new Map(categories.map(row => [String(row.id), row.parent_id]));
  const visited = new Set();
  for (let id = String(categoryId || ""); id && !visited.has(id); id = String(parents.get(id) || "")) {
    visited.add(id);
    if (Array.isArray(config.categories?.[id])) return { id, filters: config.categories[id] };
  }
  return { id: "", filters: config.global };
}

// Evaluate the unfiltered page once. Choosing an option must not make its filter disappear.
export function pageAllowsFilter(visibility, categoryId, parents) {
  if (!visibility) return true;
  if (!categoryId) return visibility.shop;
  const seen = new Set();
  for (let id = String(categoryId); id && !seen.has(id); id = String(parents.get(id) || "")) {
    const self = !seen.size;
    seen.add(id);
    const rule = visibility.rules.find(item => item.id === id);
    if (rule && (self ? rule.scope !== "children" : rule.scope !== "page")) return rule.show;
  }
  return visibility.categories;
}

export function countQualifyingProducts(criteria, facts) {
  if (!criteria?.conditions.length) return facts.length;
  const match = compileChoice(criteria);
  return facts.reduce((n, item) => n + Number(match(item)), 0);
}

// A source describes what to read, never a frozen list of products or values.
export function attributeCatalog(facts) {
  const found = new Map();
  for (const product of facts) {
    for (const [key, spec] of product.attributes || []) {
      if (!found.has(key)) found.set(key, {key, label:spec.label, count:0});
      found.get(key).count++;
    }
  }
  return [...found.values()].sort((a,b) => a.label.localeCompare(b.label, "ro", { numeric:true }));
}

export function filtersForPage(filters, categoryId, categories, products, facts) {
  const parents = new Map(categories.map(c => [String(c.id), c.parent_id]));
  const getFacts = () => {
    if (!facts) {
      const names = new Map(categories.map(c => [String(c.id), c.name]));
      facts = products.map(product => productFacts(product, names));
    }
    return facts;
  };
  const rows = filters.map(row => {
    // Older global and category presets persist the previous default label.
    if (folded(row.label) === "compatibilitati") {
      row = { ...row, label: standardFilters.brand };
    }
    if (!row.enabled || !row.visibility) return row;
    let enabled = pageAllowsFilter(row.visibility, categoryId, parents);
    const criteria = row.visibility.criteria;
    if (enabled && criteria) {
      enabled = countQualifyingProducts(criteria, getFacts()) >= criteria.minimum;
    }
    return enabled ? row : { ...row, enabled:false };
  });
  if (!rows.some(row => row.allAttributes)) return rows;
  // An explicit filter owns its source even when disabled or hidden on this page.
  const claimed = new Set(rows.filter(r => !r.allAttributes).flatMap(r => [r.label, r.attribute]).filter(Boolean).map(folded));
  const known = attributeCatalog(getFacts());
  return rows.flatMap((row, i) => {
    if (!row.allAttributes) return [row];
    if (!row.enabled) return [];
    const excluded = new Set((row.excluded || []).map(folded));
    const generated = [];
    for (const {key, label} of known) {
      if (excluded.has(key) || claimed.has(key)) continue;
      claimed.add(key);
      generated.push({ id:"spec-" + i + "-" + generated.length, enabled:true,
        label:key === "compatibilitati" ? standardFilters.brand : label,
        attribute:label, icon:row.icon, origin:row.id, ...(row.valueScope && {valueScope:row.valueScope}) });
    }
    return generated;
  });
}

function productAttributes(specifications) {
  const attributes = new Map();
  for (const spec of Array.isArray(specifications) ? specifications : []) {
    const label = String(spec?.label ?? spec?.name ?? "").trim();
    const value = String(spec?.value ?? "").trim();
    const key = folded(label);
    if (!key || !value) continue;
    if (!attributes.has(key)) attributes.set(key, {label, values:[]});
    attributes.get(key).values.push(value);
  }
  return attributes;
}

// Keep units apart. A number in a model name or tyre size is not a measurement.
export function measurement(value) {
  const match = /^([+-]?\d+(?:[.,]\d+)?)\s*([\p{L}°%µΩ²³"/]+)?$/u.exec(String(value).trim());
  if (!match) return null;
  const number = Number(match[1].replace(",","."));
  return Number.isFinite(number) ? {number, unit:match[2] || ""} : null;
}

function attributeKey(raw) {
  const parsed = measurement(raw);
  return parsed && parsed.unit ? parsed.number + " " + parsed.unit : folded(raw);
}

export function attributeOptions(filter, products, facts) {
  const key = folded(filter.attribute);
  const groups = new Map();
  const separator = {comma:/,(?!\d)|,\s+/, slash:/\s+\/\s+/, semicolon:/;/, pipe:/\|/}[filter.separator];
  facts.forEach((fact, i) => {
    for (const raw of fact.attributes?.get(key)?.values || []) {
      for (const part of separator ? raw.split(separator) : [raw]) {
        const label = part.trim();
        const value = attributeKey(label);
        if (!value) continue;
        if (!groups.has(value)) groups.set(value,{label, matches:new Set()});
        groups.get(value).matches.add(products[i]);
      }
    }
  });
  return [...groups.values()].sort((a,b) => {
    const x = measurement(a.label), y = measurement(b.label);
    return x && y && x.unit === y.unit ? x.number - y.number : a.label.localeCompare(b.label,"ro",{numeric:true});
  }).map((group,i) => ({...group, value:String(i)}));
}

// Products in the preview are plain API rows. The site also has normalized fields.
export function productFacts(p, categoryNames, specifications = p.specifications) {
  const price = [p.promotion_price, p.sale_price, p.price].map(Number).find(n => n > 0) || 0;
  const variants = p.variants || [];
  const base = p.stock_mode === "unlimited" || Number(p.stock_quantity) > 0 || p.stock_available === true;
  const available = p.inStock ?? (variants.length ? variants.some(v => v.sku ? Number(v.stock_quantity) > 0 : base) : base);
  const old = Math.max(Number(p.oldPrice || 0), Number(p.price_before_promotion || 0), Number(p.price || 0));
  const names = [p.category_id, ...(p.category_ids || [])].map(id => categoryNames?.get(String(id)));
  return {
    attributes: productAttributes(specifications),
    name: [p.name], description: [p.short_description], sku: [p.sku, ...variants.map(v => v.sku)],
    model: [p.product_model], manufacturer: [p.manufacturer_name], brand: (p.brands || []).map(b => b.name),
    category: [p.category_name, ...names], option: variants.map(v => v.value),
    price, rating: p.review_average ?? null, stock: available ? "yes" : "no",
    sale: old > price ? "yes" : "no",
  };
}

export function compileChoice(choice) {
  const tests = choice.conditions.map(({ field, op, value, attribute }) => {
    if (!Object.hasOwn(ruleFields, field) || !operatorsFor(field).includes(op)) return () => false;
    const key = folded(attribute);
    if (field === "attribute") {
      if (!key) return () => false;
      if (op === "exists" || op === "missing") return facts => facts.attributes.has(key) === (op === "exists");
      if (["min","max","above","below"].includes(op)) {
        const threshold = measurement(value);
        return facts => !!threshold && !!facts.attributes.get(key)?.values.some(text => {
          const parsed = measurement(text);
          if (!parsed || parsed.unit !== threshold.unit) return false;
          if (op === "min") return parsed.number >= threshold.number;
          if (op === "max") return parsed.number <= threshold.number;
          return op === "above" ? parsed.number > threshold.number : parsed.number < threshold.number;
        });
      }
    }
    if (!folded(value)) return () => false;
    if (field === "stock" || field === "sale") return facts => facts[field] === value;
    if (field === "price" || field === "rating") {
      const expected = Number(String(value).replace(",", "."));
      return facts => {
        if (facts[field] == null) return false;
        const actual = Number(facts[field]);
        switch (op) {
          case "min": return actual >= expected;
          case "max": return actual <= expected;
          case "above": return actual > expected;
          case "below": return actual < expected;
          default: return actual === expected;
        }
      };
    }
    const target = folded(value);
    return facts => {
      const values = field === "attribute" ? facts.attributes.get(key)?.values || [] : facts[field];
      if (field === "attribute" && op === "equals") return values.some(text => attributeKey(text) === attributeKey(value));
      const texts = values.map(folded).filter(Boolean);
      if (op === "excludes") return texts.length > 0 && texts.every(text => !text.includes(target));
      return texts.some(text => op === "equals" ? text === target : op === "starts" ? text.startsWith(target) : text.includes(target));
    };
  });
  return facts => tests.length > 0 && (choice.mode === "any" ? tests.some(check => check(facts)) : tests.every(check => check(facts)));
}

// Calculate once per category, not on each keystroke or sort operation.
export function customOptions(filters, products, categories, facts, loadCatalog) {
  const custom = filters.filter(row => row.enabled && (row.attribute || Array.isArray(row.choices)));
  if (!custom.length) return new Map();
  const names = !facts && new Map(categories.map(row => [String(row.id), row.name]));
  const data = facts || products.map(product => productFacts(product, names));
  const options = new Map(custom.map(filter => [filter.id, filter.attribute ? attributeOptions(filter, products, data) : filter.choices.map((choice, index) => {
    const test = compileChoice(choice);
    const matches = new Set();
    data.forEach((facts, i) => { if (test(facts)) matches.add(products[i]); });
    return { value: String(index), label: choice.label, matches };
  }).filter(item => item.matches.size)]));
  // An expanded list may show unavailable values, but never include products from another branch.
  const expanded = custom.filter(row => row.valueScope === "catalog" && options.get(row.id).length);
  if (loadCatalog && expanded.length) {
    const catalog = loadCatalog();
    const full = customOptions(expanded, catalog.products, categories, catalog.facts);
    for (const row of expanded) {
      // Attribute option indices depend on the local sort order. Match by normalized value.
      const key = row.attribute ? item => attributeKey(item.label) : item => item.value;
      const local = new Map(options.get(row.id).map(item => [key(item),item.matches]));
      options.set(row.id, full.get(row.id).map(item => ({ ...item, matches: local.get(key(item)) || new Set() })));
    }
  }
  return options;
}
