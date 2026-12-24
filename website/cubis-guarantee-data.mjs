// The legal term for new consumer goods is not a configurable marketing claim.
// Suppress inconsistent legacy values in the storefront and the generated SEO pages.
export function legalWarrantyMonths(product) {
  return Number(product.legal_warranty_months) === 24 ? 24 : 0;
}

// Only register the original colour label supplied by the manufacturer, after
// verifying free coverage of the entire model. A commercial period alone is
// insufficient. Match the exact catalogue ID + option, never a shared SKU.
const manufacturerLabels = [
  // { productId, variantId: null, brand, model, months, free: true, entireProduct: true, image: "/assets/garan/<file>.png" }
];

export function garanFor(product, labels = manufacturerLabels) {
  if (!product?.apiId) return null;
  return labels.find(label =>
    label.productId === product.apiId &&
    (label.variantId ?? null) === (product.variantId ?? null) &&
    label.free === true && label.entireProduct === true &&
    label.brand?.trim() && label.model?.trim() &&
    Number.isInteger(label.months) && label.months > 24 && label.months % 6 === 0 &&
    label.months === Number(product.commercial_warranty_months) &&
    /^\/assets\/garan\/[a-z\d_-]+\.(?:png|jpe?g|svg)$/i.test(label.image)
  ) || null;
}

export function documentLinks(values) {
  if (!Array.isArray(values)) return [];
  const links = new Set();
  for (const value of values) {
    if (typeof value !== "string" || !/^https?:\/\//i.test(value.trim())) continue;
    try {
      const url = new URL(value);
      if (!url.username && !url.password) links.add(url.href);
    } catch { /* An incomplete document address must not block other records. */ }
  }
  return [...links];
}
