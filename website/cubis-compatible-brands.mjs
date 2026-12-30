import { normalize } from "./cubis-search-normalize.mjs";

// The shop's "brands" are compatibility labels (e.g. KuKirin G2 Master).
// The manufacturer of a replacement part can be a different company.
export function compatibleBrands(filters, products) {
  const active = row => row?.name && row.is_active !== false && row.is_active !== 0;
  const categories = new Map((filters.categories || []).filter(active).map(row => [normalize(row.name), row]));
  const names = new Map();
  const byFirstWord = new Map();
  function register(row) {
    const key = normalize(row.name);
    if (!key) return;
    const existing = names.get(key);
    if (existing) {
      if (row.logo_url) existing.logo_url = row.logo_url;
      return;
    }
    const group = {
      key, slug: key.replaceAll(" ", "-"), name: row.name.trim(),
      logo_url: row.logo_url || categories.get(key)?.thumbnail_url || "", products: [],
    };
    names.set(key, group);
    const first = key.split(" ")[0];
    if (!byFirstWord.has(first)) byFirstWord.set(first, []);
    byFirstWord.get(first).push(group);
  }
  for (const row of filters.manufacturers || []) if (active(row)) register(row);
  const labels = (filters.brands || []).filter(active);
  for (const row of labels) {
    const name = normalize(row.name);
    if (!name.includes(" ") || categories.has(name) && !byFirstWord.has(name.split(" ")[0])) register(row);
  }
  for (const list of byFirstWord.values()) list.sort((a, b) => b.key.length - a.key.length);

  function find(text) {
    const key = normalize(text);
    return byFirstWord.get(key.split(" ")[0])?.find(item => key === item.key || key.startsWith(item.key + " "));
  }
  for (const product of products) {
    const matches = new Set();
    const models = (product.brands || []).filter(active);
    for (const model of models) {
      const group = find(model.name);
      if (group) matches.add(group);
    }
    // Older products may only have a model category or an explicit "pentru …" in the title.
    if (!models.length) {
      const category = find(product.categoryName);
      if (category) matches.add(category);
      const target = normalize(product.name).split(/\b(?:pentru|compatibil[aie]? cu) /).at(1);
      if (target) {
        const words = target.split(" ");
        for (let i = 0; i < words.length; i++) {
          if (!byFirstWord.has(words[i])) continue;
          const group = find(words.slice(i).join(" "));
          if (group) matches.add(group);
        }
      }
    }
    for (const group of matches) group.products.push(product);
  }
  return [...names.values()].filter(group => group.products.length)
    .sort((a, b) => b.products.length - a.products.length || a.name.localeCompare(b.name, "ro"));
}
