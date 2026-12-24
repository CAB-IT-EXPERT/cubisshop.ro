// Used by the storefront, the search worker and both inventory screens.
const clean = value => String(value ?? "").normalize("NFKD").toLowerCase()
  .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const compact = value => clean(value).replaceAll(" ", "");
const weights = [6, 6, 5, 5, 5, 2];
const ignored = new Set("de la cu si sau in pe din pentru un o al ale pt compatibil compatibila compatibile".split(" "));
const aliases = new Map();
for (const group of [
  "incarcator incarcatoare charger", "acumulator acumulatori baterie baterii",
  "cauciuc cauciucuri anvelopa anvelope pneu", "controller controler",
  "trotineta trotinete", "frana frane", "maneta manete", "husa huse",
  "cablu cabluri", "adaptor adaptoare", "card carduri", "ceas ceasuri",
]) {
  const words = group.split(" ");
  for (const word of words) aliases.set(word, words[0]);
}

function words(value) {
  // Keep the number attached to its model even when written as “G 2” or “LP-E8”.
  return clean(String(value ?? "").replace(/\b([a-z]+)-(?=[a-z]*\d)/gi, "$1"))
    .replace(/\b([a-z]|insta) (?=\d)/g, "$1")
    .replace(/\b(lp|en) (?=[a-z]+\d)/g, "$1").split(" ").filter(Boolean);
}

function fieldScore(tokens, term) {
  if (tokens.includes(term)) return 4;
  if (aliases.has(term) && tokens.some(word => aliases.get(word) === aliases.get(term))) return 3;
  if (term !== "pro" && /^[a-z]{3,}$/.test(term) && tokens.some(word => word.startsWith(term))) return 2;
  return 0;
}

export function searchProducts(products, input, internal = false) {
  const raw = String(input ?? "").trim();
  if (!raw) return products;
  if (/^(?:[a-z]+:|\/|(?:www\.)?cubisshop\.ro\/)/i.test(raw)) {
    const link = raw.match(/^(?:(?:https?:\/\/)?(?:(?:www\.)?cubisshop\.ro|(?:localhost|127\.0\.0\.1)(?::\d+)?))?\/magazin\/produs\/([^/?#]+)\/?(?:[?#].*)?$/i);
    if (!link) return [];
    try {
      const slug = decodeURIComponent(link[1]).toLowerCase();
      return products.filter(p => p.slug?.toLowerCase() === slug);
    } catch { return []; }
  }
  const query = clean(raw);
  if (!query) return [];
  const id = compact(raw);
  const skus = p => [p.sku, ...(p.variants || []).map(v => v.sku),
    ...(p.variant_skus || [])]
    .map(compact).filter(Boolean);
  const exact = products.filter(p => skus(p).includes(id) || (internal && [p.ean, p.supplier_product_code].map(compact).includes(id)));
  if (exact.length) return exact;
  const terms = [...new Set(words(raw).filter(word => !ignored.has(word)))];
  if (!terms.length) return [];
  const scored = [];
  for (const p of products) {
    const name = clean(p.name);
    const identifiers = skus(p);
    if (id.length >= 4 && identifiers.some(code => code.endsWith(id))) {
      scored.push({ product: p, score: 800 });
      continue;
    }
    const fields = [p.name, p.product_model, p.manufacturerName || p.manufacturer_name,
      (p.brandNames || p.brands?.map(b => b.name) || []).join(" "), p.search_brand_names,
      p.short_description || p.search_short_description].map(words);
    let score = name === query ? 500 : name.includes(query) ? 100 : 0;
    for (const term of terms) {
      const best = Math.max(...fields.map((tokens, i) => fieldScore(tokens, term) * weights[i]),
        term.length >= 4 && identifiers.some(code => code.endsWith(term)) ? 20 : 0);
      if (!best) { score = 0; break; }
      score += best;
    }
    if (score) scored.push({ product: p, score });
  }
  return scored.sort((a, b) => b.score - a.score).map(row => row.product);
}
