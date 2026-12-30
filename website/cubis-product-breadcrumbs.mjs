// Use the primary category's ancestors, never a sequence of unrelated category_ids.
export function productTrail(product, categories) {
  const rows = Array.isArray(categories) ? categories.filter(row => row && (row.is_active ?? true)) : [];
  const byId = new Map(rows.filter(row => row.id).map(row => [String(row.id), row]));
  const id = String(product.category_id || "");
  const slug = String(product.category_slug || "");
  let node = byId.get(id) || (slug && rows.find(row => row.slug === slug));
  if (!node && !categories?.length && product.category_name && (slug || id)) {
    node = { id, slug, name: product.category_name };
  }
  const visited = new Set();
  const trail = [];
  while (node && !visited.has(node)) {
    visited.add(node);
    let name = String(node.name || "").trim();
    if (name.length >= 8 && name === name.toUpperCase()) {
      name = name[0] + name.slice(1).toLowerCase().replace(/\b(pc|usb|tv|led|ssd|psp|dji)\b/g, part => part.toUpperCase());
    }
    const key = String(node.slug || node.id || "").trim();
    if (name && key) trail.unshift({ name, href: "/magazin?category=" + encodeURIComponent(key) });
    node = byId.get(String(node.parent_id || ""));
  }
  if (!trail.length) trail.push({ name: "Magazin", href: "/magazin" });
  return [{ name: "Acasă", href: "/" }, ...trail];
}

export function breadcrumbMarkup(trail, escapeHtml, route = path => path) {
  // Only shorten a repeated parent in the visible leaf. Keep the full name for assistive technology and JSON-LD.
  return trail.map(({ name, href }, index) => {
    const parent = index > 1 && index === trail.length - 1 ? trail[index - 1].name : "";
    const label = parent && name.startsWith(parent + " ") ? name.slice(parent.length).trim() || name : name;
    const accessibleName = label === name ? "" : ` aria-label="${escapeHtml(name)}"`;
    return `<a href="${escapeHtml(route(href))}"${accessibleName}>${escapeHtml(label)}</a>`;
  }).join(" ");
}

export function breadcrumbSchema(trail, baseUrl) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map(({ name, href }, index) => ({
      "@type": "ListItem", position: index + 1, name, item: new URL(href, baseUrl).href,
    })),
  };
}
