import { searchProducts } from "./cubis-product-search.mjs?v=20261225-8";
import { normalize } from "./cubis-search-normalize.mjs";
import { floatingVisibility, mountPhone, phonePreferences } from "./cubis-phone.mjs?v=20261226-2";
import { commerceApiRequest, migrateHistoricalStorage, STORAGE_KEYS } from "./cubis-commerce-api.mjs";
import { bindNewsletter, showNewsletter } from "./cubis-newsletter.mjs";
import { getCookieConsent, initCookieConsent } from "./cubis-cookie-consent.mjs?v=20261226-wallets";
import { initMeasurement, itemAction } from "./cubis-analytics.mjs";
import { applyBranding } from "./cubis-branding.mjs?v=20261223-3";
import { activeShippingMethods, shippingAmount } from "./cubis-shipping.mjs";
import { bindMiniCart } from "./cubis-mini-cart.mjs?v=20261225-7";

export const API_URL = "/shop-api/api-v2.php";
export { categoryIcon, renderCategoryCard };
const previewParams = new URLSearchParams(location.search);
export const PREVIEW_DEMO = /^(localhost|127\.0\.0\.1)$/i.test(location.hostname) && previewParams.get("demo") === "1";
export const PREVIEW_STATE = PREVIEW_DEMO && ["full", "one", "empty", "error"].includes(previewParams.get("previewState"))
  ? previewParams.get("previewState")
  : "full";
export const PREVIEW_DELAY = PREVIEW_DEMO
  ? Math.min(2500, Math.max(0, Number(previewParams.get("previewDelay")) || 0))
  : 0;

async function removeLegacyWebRuntime() {
  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations
        .filter(registration => [registration.active, registration.waiting, registration.installing]
          .some(worker => worker?.scriptURL?.includes("/search-cache-sw.js")))
        .map(registration => registration.unregister()));
    }
  } catch {
    // Curățarea este best-effort și nu trebuie să blocheze storefrontul.
  }
  try {
    if ("caches" in window) {
      const names = await caches.keys();
      await Promise.all(names.filter(name => /^g-trots-/i.test(name)).map(name => caches.delete(name)));
    }
  } catch {
    // Unele contexte private pot refuza accesul la CacheStorage.
  }
}

const manufacturerImages = new Map();

// Measure the mark, excluding the white or transparent margins in supplier files.
// Only presentation changes. The original CRM image and its URL stay untouched.
function fitManufacturerLogo(image) {
  const url = new URL(image.src);
  if (url.origin !== location.origin) {
    if (!["localhost", "127.0.0.1"].includes(location.hostname) || url.origin !== "https://cubisshop.ro"
      || !/^\/shop-api\/uploads\/(manufacturers|categories)\/[a-f0-9]{32}\.(jpg|webp|png)$/.test(url.pathname)) return;
    const preview = new Image();
    preview.onload = () => { if (image.isConnected) measureLogo(preview, image); };
    preview.src = "/.cache" + url.pathname;
    return;
  }
  measureLogo(image, image);
}

function measureLogo(source, image) {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 200 / Math.max(source.naturalWidth, source.naturalHeight));
  const w = canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
  const h = canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let pixels;
  try {
    ctx.drawImage(source, 0, 0, w, h);
    pixels = ctx.getImageData(0, 0, w, h).data;
  } catch { return; }
  let left = w, top = h, right = 0, bottom = 0;
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      if (pixels[i + 3] < 18 || Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) >= 240) continue;
      left = Math.min(left, x); top = Math.min(top, y);
      right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
    }
  }
  if (right <= left || bottom <= top) return;
  const margins = [top / h, 1 - right / w, 1 - bottom / h, left / w].map(value => Math.max(0, value - .02));
  if (Math.max(...margins) < .05) return;
  if (CSS.supports("object-view-box", "inset(5%)")) {
    image.style.setProperty("object-view-box", "inset(" + margins.map(value => value * 100 + "%").join(" ") + ")");
  } else {
    // Older engines can still enlarge centered marks without cutting off an edge.
    const inset = Math.min(...margins);
    image.style.transform = "scale(" + Math.min(3, 1 / (1 - 2 * inset)) + ")";
  }
}

function updateManufacturerLogos(rows) {
  if (!Array.isArray(rows)) return;
  const logos = rows.filter(row => row.is_active && row.logo_url && safeUrl(row.logo_url));
  manufacturerImages.clear();
  for (const row of logos) manufacturerImages.set(String(row.id), safeUrl(row.logo_url));
  for (const mark of document.querySelectorAll("[data-manufacturer-logo]")) {
    const url = manufacturerImages.get(mark.dataset.manufacturerLogo);
    if (!url) mark.replaceChildren();
    else if (mark.firstElementChild?.src !== url) {
      const image = new Image();
      image.alt = "";
      image.src = url;
      mark.replaceChildren(image);
    }
  }
  document.dispatchEvent(new CustomEvent("cubis:manufacturers", { detail: logos }));
}

export function manufacturerLogo(id) {
  if (!id) return "";
  const src = manufacturerImages.get(String(id));
  const image = src ? `<img src="${escapeHtml(src)}" alt="" loading="lazy">` : "";
  return `<i data-manufacturer-logo="${escapeHtml(id)}" aria-hidden="true">${image}</i>`;
}

void removeLegacyWebRuntime();

if (!PREVIEW_DEMO) migrateHistoricalStorage();
const STORAGE = PREVIEW_DEMO ? Object.freeze({
  favorites: "cubis-preview-favorites-v1",
  cart: "cubis-preview-cart-v1",
  customerToken: "cubis-preview-session-v1",
  customerProfile: "cubis-preview-profile-v1",
  device: "cubis-preview-device-v1",
}) : STORAGE_KEYS;

const PRODUCT_FIELDS = Object.freeze([
  "id", "slug", "sku", "ean", "name", "short_description", "category_id",
  "category_name", "category_slug", "manufacturer_id", "manufacturer_name",
  "manufacturer_slug", "brands", "image_url", "price", "sale_price",
  "discount_type", "discount_value", "currency", "stock_mode", "stock_quantity",
  "low_stock_threshold", "is_featured", "featured_rank", "promotion_price",
  "price_before_promotion", "promotion_discount_percent", "active_promotion",
  "meta_title", "meta_description", "legal_warranty_months",
  "commercial_warranty_months", "discovery_enrichment_enabled", "is_boomag_source",
  "is_accessory_category", "review_count", "review_average", "view_count", "created_at", "variants", "category_ids", "product_model",
]);

let demoFixturePromise = null;

export function previewUrl(value) {
  const raw = String(value || "");
  if (!PREVIEW_DEMO || !raw || /^(mailto:|tel:|javascript:)/i.test(raw)) return raw;
  try {
    const url = new URL(raw, location.origin);
    if (url.origin !== location.origin) return raw;
    url.searchParams.set("demo", "1");
    if (PREVIEW_STATE !== "full" && !url.searchParams.has("previewState")) url.searchParams.set("previewState", PREVIEW_STATE);
    if (PREVIEW_DELAY && !url.searchParams.has("previewDelay")) url.searchParams.set("previewDelay", String(PREVIEW_DELAY));
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return raw;
  }
}

async function demoFixture() {
  demoFixturePromise ||= fetch("/__preview__/cubis-demo.json", {
    cache: "no-store",
    headers: { Accept: "application/json" },
  }).then(async response => {
    if (!response.ok || response.headers.get("X-Cubis-Preview-Only") !== "demo-fixtures") {
      throw new Error("Fixture-urile demo nu sunt active. Pornește serverul local cu --demo-fixtures.");
    }
    return response.json();
  });
  return demoFixturePromise;
}

function compactProductRow(product) {
  return PRODUCT_FIELDS.map(field => {
    if (field === "image_url") return product.images?.[0]?.url || "";
    if (field === "brands") return (product.brands || []).map(brand => [brand.id, brand.name, brand.slug]);
    if (field === "active_promotion" && product.active_promotion) {
      return [product.active_promotion.id, product.active_promotion.code, product.active_promotion.title, product.active_promotion.discount_type, product.active_promotion.discount_value];
    }
    return product[field] ?? null;
  });
}

async function demoApi(action, { query = {} } = {}) {
  if (PREVIEW_DELAY) await new Promise(resolve => setTimeout(resolve, PREVIEW_DELAY));
  if (PREVIEW_STATE === "error") throw new Error("Eroare simulată local pentru validarea stării de indisponibilitate.");
  const fixture = await demoFixture();
  const products = PREVIEW_STATE === "empty" ? [] : PREVIEW_STATE === "one" ? fixture.products.slice(0, 1) : fixture.products;
  if (action === "publicCatalogFilters") return structuredClone(fixture.filters);
  if (action === "publicShopConfig") return structuredClone(fixture.config);
  if (action === "publicProductsPage") {
    const pageSize = Math.max(1, Number(query.page_size || 200));
    const page = Math.max(1, Number(query.page || 1));
    const start = (page - 1) * pageSize;
    return { p: products.slice(start, start + pageSize).map(compactProductRow), total: products.length, page, page_size: pageSize };
  }
  if (action === "publicProduct") {
    const identifier = String(query.slug || query.id || "");
    const product = products.find(row => row.slug === identifier || row.id === identifier);
    if (!product) throw new Error("Produsul demonstrativ nu există în starea de preview selectată.");
    return structuredClone(product);
  }
  if (action === "publicProductReviews") return structuredClone(fixture.reviews?.[String(query.id || "")] || []);
  throw new Error(`Acțiunea ${action} nu este disponibilă în previewul demo.`);
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

export function safeUrl(value) {
  try {
    const url = new URL(String(value || ""), location.origin);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

export function money(value, currency = "RON") {
  return new Intl.NumberFormat("ro-RO", {
    style: "currency",
    currency: String(currency || "RON").toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

export function productCountLabel(items) {
  const count = (items || []).reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
  if (count === 1) return "1 produs";
  const needsDe = count >= 20 && (count % 100 === 0 || count % 100 >= 20);
  return `${count}${needsDe ? " de" : ""} produse`;
}

export function icon(name, className = "") {
  const paths = {
    search: '<circle cx="11" cy="11" r="7"></circle><path d="m20 20-4-4"></path>',
    user: '<circle cx="12" cy="8" r="4"></circle><path d="M4.5 21a7.5 7.5 0 0 1 15 0"></path>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"></path>',
    cart: '<circle cx="9" cy="20" r="1"></circle><circle cx="18" cy="20" r="1"></circle><path d="M3 3h2l2.4 11.2a2 2 0 0 0 2 1.6h7.9a2 2 0 0 0 2-1.6L21 7H6"></path>',
    truck: '<path d="M10 17h4V5H2v12h3"></path><path d="M14 9h4l4 4v4h-3"></path><circle cx="7.5" cy="17.5" r="2.5"></circle><circle cx="16.5" cy="17.5" r="2.5"></circle>',
    rotate: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path><path d="M3 3v5h5"></path>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"></rect><path d="M8 10V7a4 4 0 0 1 8 0v3"></path>',
    headset: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"></path><path d="M18 19c0 1.1-.9 2-2 2h-3"></path><rect x="3" y="13" width="4" height="6" rx="2"></rect><rect x="17" y="13" width="4" height="6" rx="2"></rect>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"></path>',
    close: '<path d="m6 6 12 12M18 6 6 18"></path>',
    chevron: '<path d="m9 18 6-6-6-6"></path>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"></path>',
    plus: '<path d="M12 5v14M5 12h14"></path>',
    minus: '<path d="M5 12h14"></path>',
    check: '<path d="m5 12 4 4L19 6"></path>',
    filter: '<path d="M4 5h16M7 12h10M10 19h4"></path>',
    specs: '<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"></path>',
    puzzle: '<path d="M4 4h5a3 3 0 1 1 6 0h5v5a3 3 0 1 1 0 6v5h-5a3 3 0 1 0-6 0H4v-5a3 3 0 1 0 0-6z"></path>',
    factory: '<path d="M3 21V4h4l1 10 6-4v4l7-4v11zM7 17h1m4 0h1m4 0h1"></path>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"></path><path d="m9 12 2 2 4-4"></path>',
    package: '<path d="m21 8-9 5-9-5 9-5 9 5Z"></path><path d="m3 8 9 5 9-5v9l-9 5-9-5V8Z"></path>',
    star: '<path d="m12 2.8 2.8 5.7 6.3.9-4.6 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2-4.6-4.4 6.3-.9L12 2.8Z"></path>',
    zoom: '<circle cx="10" cy="10" r="6"></circle><path d="m15 15 6 6M10 7v6M7 10h6"></path>',
    footerPin: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M12 0a9 9 0 0 0-9 9c0 6 9 15 9 15s9-9 9-15a9 9 0 0 0-9-9m0 6a3 3 0 1 1 0 6 3 3 0 0 1 0-6"/>',
    footerMail: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M4 3h16q3 0 3 3v12q0 3-3 3H4q-3 0-3-3V6q0-3 3-3m0 3v2l8 6 8-6V6l-8 6z"/>',
    footerStore: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M12 1 2 5v6q0 8 10 12 10-4 10-12V5zM12 4l7 3v4q0 6-7 9-7-3-7-9V7zM12 7l1.5 3.2 3.5.5-2.5 2.4.6 3.5-3.1-1.7-3.1 1.7.6-3.5L7 10.7l3.5-.5z"/>',
    footerShield: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M12 1 2.5 4v7q0 8 9.5 12 9.5-4 9.5-12V4zM12 3.5l7.5 2.4v1.7L12 5.2 6 7.1V11q0 3 2 5.7Q4.5 15 4.5 11V6zm-4 8.9 1.2-1.2 2.3 2.3 4.7-4.8 1.2 1.2-5.9 5.9z"/>',
    footerLock: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M6 10V7a6 6 0 0 1 12 0v3q2 0 2 2v8q0 2-2 2H6q-2 0-2-2v-8q0-2 2-2m2 0h8V7a4 4 0 0 0-8 0zm3 8h2v-2a1.8 1.8 0 1 0-2 0z"/>',
    info: '<circle cx="12" cy="12" r="9"></circle><path d="M12 11v6M12 7h.01"></path>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="m3 7 9 7 9-7"></path>',
    document: '<rect x="5" y="2" width="14" height="20" rx="2"></rect><path d="M9 7h6M9 12h6M9 17h6"></path>',
    card: '<rect x="2" y="4" width="20" height="16" rx="2"></rect><path d="M2 9h20M6 15h5"></path>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2Z"></path>',
    laptop: '<path d="M4 5h16v11H4z"></path><path d="M2 19h20M9 19h6"></path>',
    mobile: '<rect x="7" y="2" width="10" height="20" rx="2"></rect><path d="M10 5h4M11 19h2"></path>',
    monitor: '<rect x="3" y="3" width="18" height="13" rx="2"></rect><path d="M8 21h8M12 16v5"></path>',
    headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"></path><rect x="3" y="14" width="4" height="7" rx="2"></rect><rect x="17" y="14" width="4" height="7" rx="2"></rect>',
    watch: '<rect x="7" y="6" width="10" height="12" rx="3"></rect><path d="m9 6 1-4h4l1 4M9 18l1 4h4l1-4"></path>',
    home: '<path d="m3 11 9-8 9 8"></path><path d="M5 10v11h14V10M9 21v-7h6v7"></path>',
    camera: '<path d="M4 7h4l2-3h4l2 3h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"></path><circle cx="12" cy="14" r="4"></circle>',
    battery: '<rect x="3" y="6" width="16" height="12" rx="2"></rect><path d="M21 10v4M7 12h8"></path>',
    wheel: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6.5"/><path d="M12 5.5V12l6.2-2M12 12l3.8 5.2M12 12l-3.8 5.2M12 12l-6.2-2"/>',
    brake: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M11 6h2M11 18h2M6 11v2M18 11v2M14 2a10 10 0 0 1 8 8l-3 1a7 7 0 0 0-6-6z"/>',
    tools: '<path d="M21 6.5a6 6 0 0 1-7.5 7.6l-6.3 6.3a2.5 2.5 0 0 1-3.6-3.6l6.3-6.3A6 6 0 0 1 17.5 3l-4 4 .8 2.7 2.7.8z"/>',
    tag: '<path d="M20 3h-7L2 14l8 8L21 11V4a1 1 0 0 0-1-1Z"></path><circle cx="17" cy="7" r="1"></circle>',
    trash: '<path d="M4 7h16M9 3h6l1 4H8l1-4Z"></path><path d="m7 7 1 14h8l1-14M10 11v6M14 11v6"></path>',
    share: '<circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><path d="m8.7 10.7 6.6-4.3M8.7 13.3l6.6 4.3"></path>',
    bolt: '<path d="m13 2-9 12h8l-1 8 9-12h-8l1-8Z"></path>',
    message: '<path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v8Z"></path><path d="M8 9h8M8 13h5"></path>',
    whatsapp: '<path fill="currentColor" stroke="none" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.198.297-.767.966-.94 1.164-.173.198-.347.223-.644.074-.297-.149-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.009-.371-.011-.57-.011s-.52.074-.792.372c-.272.297-1.04 1.016-1.04 2.479s1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.262.489 1.694.626.712.227 1.36.195 1.871.118.57-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.981.998-3.646-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.894 9.891-9.894 2.641 0 5.124 1.03 6.99 2.898a9.825 9.825 0 0 1 2.9 6.994c-.003 5.45-4.447 9.893-9.897 9.893m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.3-1.654a11.88 11.88 0 0 0 5.69 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.481-8.413Z"></path>',
  };
  return `<svg class="cs-icon ${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths[name] || paths.info}</svg>`;
}

export async function api(action, { method = "GET", query = {}, body, auth = true, timeout = 14000, cache = "default" } = {}) {
  if (PREVIEW_DEMO && method === "GET") return demoApi(action, { query });
  return commerceApiRequest(action, { method, query, body, auth, timeout, cache });
}

function decodeCompactRow(row) {
  if (!Array.isArray(row)) return row;
  const product = Object.fromEntries(PRODUCT_FIELDS.map((field, index) => [field, row[index]]));
  product.brands = (product.brands || []).map(brand => Array.isArray(brand)
    ? { id: brand[0], name: brand[1], slug: brand[2] }
    : brand);
  if (Array.isArray(product.active_promotion)) {
    product.active_promotion = {
      id: product.active_promotion[0], code: product.active_promotion[1],
      title: product.active_promotion[2], discount_type: product.active_promotion[3],
      discount_value: product.active_promotion[4],
    };
  }
  product.images = product.image_url ? [{ url: product.image_url, alt_text: product.name }] : [];
  delete product.image_url;
  return product;
}

export function normalizeProduct(raw) {
  const product = decodeCompactRow(raw || {});
  const diagnosticProduct = /\b(test|fictiv|diagnostic)\b/i.test([
    product.name,
    product.short_description,
    product.description_title,
    product.description_html,
  ].filter(Boolean).join(" "));
  const promotionPrice = Number(product.promotion_price);
  const salePrice = Number(product.sale_price);
  const basePrice = Number(product.price || 0);
  const effectivePrice = Number.isFinite(promotionPrice) && promotionPrice > 0
    ? promotionPrice
    : Number.isFinite(salePrice) && salePrice > 0 ? salePrice : basePrice;
  const oldPrice = Number(product.price_before_promotion || 0) > effectivePrice
    ? Number(product.price_before_promotion)
    : basePrice > effectivePrice ? basePrice : null;
  const images = (Array.isArray(product.images) ? product.images : [])
    .map(image => typeof image === "string" ? { url: safeUrl(image), alt_text: product.name } : {
      ...image,
      url: safeUrl(image?.url).replace(/^https:\/\/cubisshop\.ro\/shop-api\/uploads\/products\/([a-z0-9_-]+\.(?:png|webp|avif|jpe?g))$/i,
        "https://cubisshop.ro/imagini-produse/$1"),
      alt_text: String(image?.alt_text || product.name || "Produs Cubis Shop"),
    })
    .filter(image => image.url && !(diagnosticProduct && /\b(fictiv|test|diagnostic)\b/i.test(String(image.alt_text || ""))));
  const stockMode = String(product.stock_mode || "tracked");
  const stockQuantity = Number(product.stock_quantity || 0);
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const baseInStock = stockMode === "unlimited" || stockQuantity > 0 || product.stock_available === true;
  const inStock = variants.length
    ? variants.some(option => option.sku ? Number(option.stock_quantity) > 0 : baseInStock)
    : baseInStock;
  const id = String(product.slug || product.id || "");
  return {
    ...product,
    id,
    apiId: String(product.id || ""),
    slug: String(product.slug || product.id || ""),
    sku: String(product.sku || ""),
    name: String(product.name || "Produs Cubis Shop"),
    categoryName: String(product.category_name || ""),
    categorySlug: String(product.category_slug || ""),
    manufacturerName: String(product.manufacturer_name || ""),
    brandNames: (product.brands || []).map(brand => String(brand?.name || "")).filter(Boolean),
    images,
    imageUrl: images[0]?.url || "",
    currency: String(product.currency || "RON"),
    price: effectivePrice,
    oldPrice,
    variants, baseInStock, inStock,
    stockMode,
    stockQuantity,
    rating: product.review_average === null || product.review_average === undefined ? null : Number(product.review_average),
    reviewCount: Math.max(0, Number(product.review_count || 0)),
    viewCount: Number.isFinite(Number(product.view_count)) && product.view_count !== undefined && product.view_count !== null
      ? Math.max(0, Number(product.view_count)) : null,
    createdAt: String(product.created_at || ""),
    isNew: Boolean(product.is_new || product.is_new_arrival || product.new_arrival),
    featured: Boolean(product.is_featured),
    diagnostic: diagnosticProduct,
  };
}

// Cart keys distinguish choices even if they share the very same SmartBill code.
export function cartProductId(key) { return key.split("::")[0]; }

export function selectVariant(product, option) {
  const hasPrice = option.price != null;
  const price = hasPrice ? Number(option.promotion_price ?? option.price) : product.price;
  const oldPrice = hasPrice ? Number(option.price) > price ? Number(option.price) : null : product.oldPrice;
  const byId = new Map(product.images.map(image => [image.id, image]));
  const gallery = (option.image_ids || []).map(id => byId.get(id)).filter(Boolean);
  const imageUrl = gallery[0]?.url || (option.image_url && safeUrl(option.image_url)) || product.imageUrl;
  return {
    ...product, price, oldPrice, imageUrl,
    promotion_discount_percent: hasPrice ? 0 : product.promotion_discount_percent,
    active_promotion: hasPrice ? null : product.active_promotion,
    variantId: option.id, cartId: `${product.id}::${option.id}`,
    variantLabel: `${option.attribute}: ${option.value}`,
    images: gallery.length ? gallery : product.images,
    sku: option.sku || product.sku,
    stockMode: option.sku ? "tracked" : product.stockMode,
    stockQuantity: option.sku ? Number(option.stock_quantity) : product.stockQuantity,
    inStock: option.sku ? Number(option.stock_quantity) > 0 : product.baseInStock,
  };
}

export function cartSelection(product, key) {
  if (!product) return null;
  const variantId = key.split("::")[1];
  if (!variantId && !product.variants?.length) return product;
  const option = product.variants?.find(row => row.id === variantId);
  if (!option) return null;
  const selected = selectVariant(product, option);
  return { ...selected, baseName: product.name, name: `${product.name} · ${selected.variantLabel}` };
}

class StorefrontData {
  #filters;
  #config;
  #catalog;

  filters({ refresh = false } = {}) {
    if (refresh) this.#filters = null;
    this.#filters ||= api("publicCatalogFilters", { auth: false, cache: "no-store" });
    return this.#filters;
  }

  config({ refresh = false } = {}) {
    if (refresh) this.#config = null;
    // Configurația firmei, plăților și livrărilor este sursa live pentru
    // checkout, footer și paginile juridice; nu o lăsăm în cache-ul HTTP.
    this.#config ||= api("publicShopConfig", { auth: false, cache: "no-store" });
    return this.#config;
  }

  async catalog({ refresh = false } = {}) {
    if (refresh) this.#catalog = null;
    this.#catalog ||= (async () => {
      const first = await api("publicProductsPage", {
        auth: false,
        query: { page: 1, page_size: 200 },
        cache: refresh ? "no-store" : "default",
      });
      const rows = Array.isArray(first) ? first : Array.isArray(first?.p) ? first.p : [];
      const total = Number(first?.total ?? rows.length);
      const pageSize = Number(first?.page_size || 200);
      const pageCount = Math.max(1, Math.ceil(total / pageSize));
      const remaining = pageCount > 1
        ? await Promise.all(Array.from({ length: pageCount - 1 }, (_, index) => api("publicProductsPage", {
          auth: false,
          query: { page: index + 2, page_size: pageSize },
        })))
        : [];
      const allRows = [...rows, ...remaining.flatMap(payload => Array.isArray(payload?.p) ? payload.p : [])];
      const unique = new Map();
      allRows.map(normalizeProduct).forEach(product => {
        if (!product.id) return;
        const key = product.sku ? `sku:${normalize(product.sku)}` : `slug:${normalize(product.slug)}`;
        if (!unique.has(key) || (!unique.get(key).inStock && product.inStock)) unique.set(key, product);
      });
      return [...unique.values()];
    })();
    const products = await this.#catalog;
    commerce.registerProducts(products);
    return products;
  }

  async product(identifier) {
    const value = String(identifier || "").trim();
    if (!value) return null;
    return normalizeProduct(await api("publicProduct", { auth: false, query: { slug: value } }));
  }
}

export const data = new StorefrontData();

function readJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

class CommerceStore extends EventTarget {
  products = Object.create(null);
  #productKeys = new Map();

  // Cards use slugs. Older lists can also contain database IDs or SKUs.
  #favoriteId(value) {
    if (typeof value !== "string" && typeof value !== "number") return "";
    const key = String(value).trim();
    return this.products[key]?.id || this.#productKeys.get(key)?.id || key;
  }

  favorites() {
    const rows = readJson(STORAGE.favorites, []);
    return Array.isArray(rows) ? [...new Set(rows.map(value => this.#favoriteId(value)).filter(Boolean))] : [];
  }

  refreshFavorites() {
    this.#changed("favorites", this.favorites());
  }

  cart() {
    const rows = readJson(STORAGE.cart, []);
    if (!Array.isArray(rows)) return [];
    return rows.map(row => ({ id: String(row?.id || ""), quantity: Math.max(1, Math.trunc(Number(row?.quantity)) || 1) })).filter(row => row.id);
  }

  registerProducts(rows) {
    (rows || []).forEach(product => {
      const normalizedProduct = product?.apiId ? product : normalizeProduct(product);
      if (normalizedProduct.id) this.products[normalizedProduct.id] = normalizedProduct;
      // Older carts may use the API id or SKU instead of the current slug.
      for (const key of [normalizedProduct.apiId, normalizedProduct.sku]) {
        if (key) this.#productKeys.set(String(key), normalizedProduct);
      }
    });
    this.sync();
  }

  #cartItem(key) {
    const id = cartProductId(key);
    const product = cartSelection(this.products[id] || this.#productKeys.get(id), key);
    const maxQuantity = product?.stockMode === "tracked" && product.stockQuantity > 0
      ? Math.min(99, product.stockQuantity) : 99;
    return { product, maxQuantity };
  }

  // Both cart surfaces use the same variant prices, stock and default shipping quote.
  cartSummary(config) {
    const rows = this.cart().map(row => ({ ...row, ...this.#cartItem(row.id) }));
    const known = rows.filter(row => row.product);
    const subtotal = known.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0);
    const oldSubtotal = known.reduce((sum, { product, quantity }) => sum + (product.oldPrice || product.price) * quantity, 0);
    const methods = activeShippingMethods(config);
    const delivery = shippingAmount(methods[0], subtotal);
    return {
      rows, methods, subtotal, delivery, total: subtotal + (delivery ?? 0),
      currency: known[0]?.product.currency || "RON",
      savings: Math.max(0, oldSubtotal - subtotal),
      canCheckout: rows.length > 0 && rows.every(row => row.product?.inStock && row.quantity <= row.maxQuantity),
    };
  }

  toggleFavorite(id) {
    const key = this.#favoriteId(id);
    if (!key) return false;
    const current = this.favorites();
    const next = current.includes(key) ? current.filter(value => value !== key) : [...current, key];
    // Keep an immutable reference when a product's public URL changes.
    const saved = next.map(slug => this.products[slug]?.apiId || slug);
    if (!writeJson(STORAGE.favorites, saved)) return current.includes(key);
    if (next.includes(key)) itemAction("add_to_wishlist", this.#cartItem(key).product);
    this.#changed("favorites", next);
    return next.includes(key);
  }

  add(id, quantity = 1) {
    const key = String(id || "");
    const rows = this.cart();
    const { product, maxQuantity } = this.#cartItem(key);
    if (!key || product?.inStock === false) return rows;
    const found = rows.find(row => row.id === key);
    const requested = Math.max(1, Math.trunc(Number(quantity)) || 1);
    const added = Math.max(0, Math.min(requested, maxQuantity - (found?.quantity || 0)));
    if (found) found.quantity += added;
    else rows.push({ id: key, quantity: added });
    if (!writeJson(STORAGE.cart, rows)) return this.cart();
    itemAction("add_to_cart", product, added);
    this.#changed("cart", rows, { addedId: key, limited: added < requested });
    return rows;
  }

  remove(id) {
    const before = this.cart();
    const removed = before.find(row => row.id === String(id || ""));
    const rows = before.filter(row => row !== removed);
    if (!writeJson(STORAGE.cart, rows)) return before;
    if (removed) itemAction("remove_from_cart", this.#cartItem(removed.id).product, removed.quantity);
    this.#changed("cart", rows);
    return rows;
  }

  toggleCart(id) {
    return this.cart().some(row => row.id === String(id || "")) ? this.remove(id) : this.add(id);
  }

  changeQuantity(id, change) {
    const key = String(id || "");
    const rows = this.cart();
    const found = rows.find(row => row.id === key);
    if (!found) return rows;
    const delta = Math.trunc(Number(change)) || 0;
    const previous = found.quantity;
    if (delta > 0) {
      const { product, maxQuantity } = this.#cartItem(key);
      if (!product?.inStock || found.quantity >= maxQuantity) return rows;
      found.quantity = Math.min(maxQuantity, found.quantity + delta);
    } else found.quantity = Math.max(0, found.quantity + delta);
    const next = rows.filter(row => row.quantity > 0);
    if (!writeJson(STORAGE.cart, next)) return this.cart();
    itemAction(delta > 0 ? "add_to_cart" : "remove_from_cart", this.#cartItem(key).product, Math.abs(found.quantity - previous));
    this.#changed("cart", next);
    return next;
  }

  clearCart() {
    const next = [];
    writeJson(STORAGE.cart, next);
    this.#changed("cart", next);
    return next;
  }

  #changed(type, detail, action) {
    if (type === "cart" && !detail.length && STORAGE.coupon) {
      try { sessionStorage.removeItem(STORAGE.coupon); } catch { /* Stocarea poate fi dezactivată. */ }
    }
    this.dispatchEvent(new CustomEvent("change", { detail: { type, value: detail, ...action } }));
    document.dispatchEvent(new CustomEvent(`cubis:${type}-changed`, { detail }));
    this.sync({ animate: type === "cart" });
  }

  sync({ animate = false } = {}) {
    const favorites = new Set(this.favorites());
    const cart = this.cart();
    const cartIds = new Set(cart.map(row => row.id));
    document.querySelectorAll("[data-product-favorite]").forEach(button => {
      const active = favorites.has(button.dataset.productFavorite);
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
      button.setAttribute("aria-label", active ? "Elimină din favorite" : "Adaugă la favorite");
    });
    document.querySelectorAll("[data-product-add]").forEach(button => {
      const active = cartIds.has(button.dataset.productAdd);
      const product = this.products[button.dataset.productAdd];
      const card = button.closest("[data-product-card]");
      const cardToggle = Boolean(card);
      const unavailable = Boolean(product && !product.inStock);
      const wasActive = button.classList.contains("is-added");
      if (cardToggle) {
        button.disabled = !active && unavailable;
        button.setAttribute("aria-pressed", String(active));
        button.title = active ? "Elimină produsul din coș" : "";
      }
      button.classList.toggle("is-added", active);
      card?.classList?.toggle("is-in-cart", active);
      button.setAttribute("aria-label", active && cardToggle ? "Elimină din coș" : button.disabled ? "Produs indisponibil" : "Adaugă în coș");
      const label = button.querySelector("[data-add-label]");
      if (label) label.textContent = active ? "Adăugat în coș" : button.disabled ? "Indisponibil" : "Adaugă în coș";
      const iconHost = button.querySelector("[data-add-icon]");
      const iconName = active ? "check" : "cart";
      if (iconHost?.dataset && iconHost.dataset.addIcon !== iconName) {
        iconHost.dataset.addIcon = iconName;
        iconHost.innerHTML = icon(iconName);
      }
      if (animate && cardToggle && wasActive !== active) {
        button.classList.remove("is-cart-changing");
        void button.offsetWidth;
        button.classList.add("is-cart-changing");
      }
      if (animate && cardToggle && wasActive && !active && !button.matches?.(":focus-visible")) button.blur?.();
    });
    const favoriteCount = favorites.size;
    const cartCount = cart.reduce((sum, row) => sum + row.quantity, 0);
    document.querySelectorAll("[data-favorite-count]").forEach(node => {
      node.textContent = String(favoriteCount);
      node.hidden = favoriteCount === 0;
    });
    document.querySelectorAll("[data-cart-count]").forEach(node => {
      node.textContent = String(cartCount);
      node.hidden = cartCount === 0;
    });
  }
}

export const commerce = new CommerceStore();

export function renderShippingProgress(host, { methods, subtotal, delivery, currency, canCheckout }) {
  const method = methods[0];
  const threshold = Math.round(Number(method?.free_above) * 100);
  const value = Math.round(subtotal * 100);
  host.hidden = !(canCheckout && threshold > 0 && Number(method?.cost) > 0);
  if (host.hidden) return;
  // Keep the truck and the track mounted across quantity changes so motion stays continuous.
  if (!host.firstElementChild) {
    host.innerHTML = `<div class="cs-van" aria-hidden="true">
        <svg class="cs-van__wind" viewBox="0 0 16 14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
          <path d="M10 2h5"/><path d="M4 7h10"/><path d="M9 12h6"/>
        </svg>
        ${icon("truck")}
      </div>
      <span></span>
      <div class="cs-shipping-meter" role="progressbar" aria-label="Progres pentru livrare gratuită">
        <div class="cs-shipping-track"><i></i></div>
        <b class="cs-shipping-percent"></b>
      </div>`;
  }
  host.classList.toggle("is-free", delivery === 0);
  host.querySelector("span").innerHTML = delivery === 0
    ? "<strong>Ai livrare gratuită!</strong>"
    : `Încă <strong>${escapeHtml(money((threshold - value) / 100, currency))}</strong> pentru livrare gratuită`;
  const progress = 100 * value / threshold;
  const percent = delivery === 0 ? 100 : Math.min(99, Math.round(progress));
  host.style.setProperty("--progress", Math.min(100, progress) + "%");
  host.querySelector(".cs-shipping-meter").setAttribute("aria-valuenow", String(percent));
  host.querySelector(".cs-shipping-percent").textContent = percent + "%";
}

export function productRoute(product) {
  const query = product?.variantId ? `?optiune=${encodeURIComponent(product.variantId)}` : "";
  return previewUrl(`/magazin/produs/${encodeURIComponent(product?.slug || product?.id || "")}/${query}`);
}

export function productBadge(product) {
  if (Number(product?.promotion_discount_percent || 0) > 0) return `-${Math.round(Number(product.promotion_discount_percent))}%`;
  if (Number(product?.oldPrice || 0) > Number(product?.price || 0)) {
    const discountPercent = Math.round((1 - Number(product.price) / Number(product.oldPrice)) * 100);
    if (discountPercent > 0) return `-${discountPercent}%`;
  }
  if (product?.active_promotion?.title) return String(product.active_promotion.title);
  if (product?.isNew) return "Nou";
  if (product?.featured) return "Popular";
  return "";
}

export function productCard(product, { compact = false, catalogCard = false } = {}) {
  const route = productRoute(product);
  if (product.variants?.length) {
    const choices = product.variants.map(option => selectVariant(product, option));
    const cheapest = choices.reduce((min, row) => row.price < min.price ? row : min);
    product = { ...product, price: cheapest.price, oldPrice: cheapest.oldPrice, active_promotion: cheapest.active_promotion,
      promotion_discount_percent: cheapest.promotion_discount_percent, fromPrice: choices.some(row => row.price !== cheapest.price) };
  }
  const badge = productBadge(product);
  const badgeClass = badge === "Popular" ? " is-popular" : badge.startsWith("-") ? " is-discount" : "";
  const categoryLabel = product.categoryName?.trim();
  const rating = product.rating !== null && Number.isFinite(product.rating)
    ? `<div class="cs-product-card__rating" aria-label="Rating ${product.rating.toFixed(1)} din 5">${icon("star")}<strong>${product.rating.toFixed(1)}</strong><span>(${product.reviewCount})</span></div>`
    : "";
  const addButton = placement => product.variants?.length
    ? `<a class="cs-add-button${placement ? ` cs-add-button--${placement}` : ""}" href="${route}"><span>Alege opțiunea</span>${icon("arrow")}</a>`
    : `<button class="cs-add-button${placement ? ` cs-add-button--${placement}` : ""}" type="button" data-product-add="${escapeHtml(product.id)}" ${product.inStock ? "" : "disabled"}><span class="cs-add-button__icon" data-add-icon="cart">${icon("cart")}</span><span data-add-label>${product.inStock ? "Adaugă în coș" : "Indisponibil"}</span></button>`;
  return `<article class="cs-product-card${compact ? " is-compact" : ""}${product.oldPrice ? " is-discounted" : ""}" data-product-card="${escapeHtml(product.id)}">
    <div class="cs-product-card__media">
      ${PREVIEW_DEMO ? `<span class="cs-demo-chip">DEMO</span>` : badge ? `<span class="cs-product-badge${badgeClass}">${escapeHtml(badge)}</span>` : ""}
      ${PREVIEW_DEMO && badge ? `<span class="cs-product-badge is-secondary${badgeClass}">${escapeHtml(badge)}</span>` : ""}
      <button class="cs-icon-button cs-product-card__favorite" type="button" data-product-favorite="${escapeHtml(product.id)}" aria-label="Adaugă la favorite" aria-pressed="false">${icon("heart")}</button>
      <a href="${route}" aria-label="Vezi ${escapeHtml(product.name)}">
        ${product.imageUrl ? `<img class="cs-product-card__image-backdrop" src="${escapeHtml(product.imageUrl)}" alt="" aria-hidden="true" loading="${PREVIEW_DEMO ? "eager" : "lazy"}" decoding="async" width="360" height="300"><img class="cs-product-card__image" src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.name)}" loading="${PREVIEW_DEMO ? "eager" : "lazy"}" decoding="async" width="360" height="300">` : `<span class="cs-product-placeholder">${icon("package")}</span>`}
      </a>
      ${catalogCard ? addButton("media") : ""}
    </div>
    <div class="cs-product-card__body">
      ${categoryLabel ? `<p class="cs-product-card__category" title="${escapeHtml(categoryLabel)}">${escapeHtml(categoryLabel)}</p>` : ""}
      <a class="cs-product-card__title" href="${route}" title="${escapeHtml(product.name)}">${escapeHtml(product.name)}</a>
      ${rating}
      ${catalogCard ? `<span class="cs-product-card__stock${product.inStock ? "" : " is-out"}">${product.inStock ? "În stoc" : "Stoc epuizat"}</span>` : ""}
      <div class="cs-product-card__price"><strong>${product.fromPrice ? "De la " : ""}${escapeHtml(money(product.price, product.currency))}</strong>${product.oldPrice ? `<del>${escapeHtml(money(product.oldPrice, product.currency))}</del>` : ""}</div>
      ${addButton(catalogCard ? "body" : "")}
    </div>
  </article>`;
}

function cleanCompany(raw) {
  const source = raw || {};
  const invalid = value => /g[-\s]?trots/i.test(String(value || ""));
  const clean = value => invalid(value) ? "" : String(value || "").trim();
  return {
    legalName: clean(source.legal_name),
    tradeName: clean(source.trade_name) || "Cubis Shop",
    email: clean(source.email),
    phone: clean(source.phone),
    cui: clean(source.cui),
    registration: clean(source.registration_number),
    address: [...new Set([clean(source.address), clean(source.city), clean(source.county)].filter(Boolean))].join(", "),
  };
}

function categoryIdentity(category) {
  return String(category?.id || category?.slug || category?.name || "");
}

// A legacy category can use an existing file. An explicit menu choice is independent
// of the home card, the large photograph and the category's saved icon.
function categoryIcon(category, menuMode = "") {
  if (!category) return "";
  const symbol = category.icon_url && safeUrl(category.icon_url);
  const area = menuMode === "navbar" ? "navbar" : menuMode ? "mega" : "";
  const choice = area === "mega" ? category.menu_icon_source : "icon";
  const source = choice ?? (symbol || menuMode === "heading" ? "icon" : "thumbnail");
  const url = source === "icon" ? symbol : source === "thumbnail" && category.thumbnail_url && safeUrl(category.thumbnail_url);
  const target = category.icon_motion_target;
  const enabled = area ? !["navbar", "mega"].includes(target) || target === area : !target;
  const motion = enabled && source === "icon" && url && ["float", "pulse", "swing"].includes(category.icon_motion) ? category.icon_motion : "none";
  const trigger = ["auto", "hover"].includes(category.icon_motion_trigger) ? category.icon_motion_trigger : "both";
  const color = source === "icon" && category.icon_key ? (category.icon_color === "blue" ? "blue" : "black") : "original";
  const picture = url ? `<img alt="" width="24" height="24" decoding="async" loading="lazy" src="${escapeHtml(url)}">` : "";
  const menu = menuMode ? ` data-menu-mark="${escapeHtml(menuMode)}" data-menu-source="${url ? source : "none"}"` : "";
  return `<i data-category-icon="${escapeHtml(categoryIdentity(category))}" data-motion="${motion}" data-icon-color="${color}" data-motion-trigger="${trigger}"${menu} aria-hidden="true">${picture}</i>`;
}

// Load only the preferred image. A missing or unreadable file falls back to the
// other category asset, then to the first product in the category tree.
function renderCategoryCard(card, category) {
  const thumb = category?.thumbnail_url && safeUrl(category.thumbnail_url);
  const symbol = category?.icon_url && safeUrl(category.icon_url) && "icon";
  const product = card.dataset.productPhoto && safeUrl(card.dataset.productPhoto);
  const sources = category?.home_image_source === "thumbnail" ? [thumb, symbol] : [symbol, thumb];
  if (product && product !== thumb) sources.push(product);
  const remaining = sources.filter(Boolean);
  function showNext() {
    const source = remaining.shift();
    if (!source) {
      card.innerHTML = icon("grid");
      return;
    }
    card.innerHTML = source === "icon" ? categoryIcon(category)
      : `<img loading="lazy" decoding="async" alt="" src="${escapeHtml(source)}">`;
    const image = card.querySelector("img");
    image.onerror = () => { if (card.contains(image)) showNext(); };
    if (image.complete && !image.naturalWidth) image.onerror();
  }
  showNext();
}

function categoryRoute(category) {
  return previewUrl(`/magazin?category=${encodeURIComponent(categoryIdentity(category))}`);
}

function categoryTree(rows) {
  const categories = (Array.isArray(rows) ? rows : []).filter(category => category && categoryIdentity(category));
  const nodes = new Map(categories.map(category => [categoryIdentity(category), { category, children: [] }]));
  const roots = [];
  nodes.forEach(node => {
    const parentId = String(node.category.parent_id || "");
    const parent = parentId && parentId !== categoryIdentity(node.category) ? nodes.get(parentId) : null;
    if (parent) parent.children.push(node);
    else roots.push(node);
  });
  return roots;
}

const chargingPortPhoto = "/assets/mufe-si-porturi-de-incarcare.jpg";

function categoryImages(category) {
  const illustration = category.slug === "mufe-si-porturi-de-incarcare" ? chargingPortPhoto : "";
  return [category.menu_image_url, category.thumbnail_url, illustration]
    .map(value => value?.trim() ? safeUrl(value) : "").filter(Boolean);
}

function menuName(category) {
  const name = String(category.name || "");
  if (name.length < 8 || name !== name.toUpperCase()) return name;
  return name[0] + name.slice(1).toLowerCase().replace(/\b(pc|usb|tv|led|ssd|psp|dji)\b/g, part => part.toUpperCase());
}

function desktopCategoryBranch(nodes, depth = 1) {
  if (!nodes.length || depth > 10) return "";
  return `<ul class="cs-mega-links">${nodes.map(({category, children}) =>
    `<li><a data-mega-item="${escapeHtml(categoryIdentity(category))}" href="${categoryRoute(category)}">
      ${depth === 1 ? `<span class="cs-mega-mark">${categoryIcon(category, "group")}</span>` : categoryIcon(category, "link")}
      <span>${escapeHtml(menuName(category))}</span>
    </a>${desktopCategoryBranch(children, depth + 1)}</li>`
  ).join("")}</ul>`;
}

function desktopMegaMenu(roots) {
  if (!roots.length) return "";
  return `<div class="cs-category-flyout" id="cs-mega-menu" hidden>
    <div class="cs-mega-rail">
      ${roots.map(({category}, index) => {
        return `<a data-mega-root="${index}" href="${categoryRoute(category)}">
          ${categoryIcon(category, "group")}
          <span>${escapeHtml(menuName(category))}</span>${icon("chevron")}
        </a>`;
      }).join("")}
      <a class="cs-mega-all" href="${previewUrl('/magazin')}">${icon("grid")}Toate produsele</a>
    </div>
    <div class="cs-mega-body">
      ${roots.map(({category,children}, index) => `<div data-mega-group="${index}" hidden>
        <div class="cs-mega-heading">
          <strong>${categoryIcon(category, "heading")}${escapeHtml(menuName(category))}</strong>
          <a data-mega-item="${escapeHtml(categoryIdentity(category))}" href="${categoryRoute(category)}">Vezi produsele ${icon("arrow")}</a>
        </div>
        ${desktopCategoryBranch(children) || `<p>${escapeHtml(category.description || "Vezi toate produsele din această categorie.")}</p>`}
      </div>`).join("")}
    </div>
    <a class="cs-mega-preview">
      <span class="cs-mega-photo"></span>
      <span class="cs-mega-caption"><strong></strong>${icon("chevron")}</span>
    </a>
  </div>`;
}

function mobileCategoryBranch(nodes, depth = 0, ancestry = new Set(), branchId = "") {
  if (!nodes.length || depth > 10) return "";
  return `<ul class="cs-mobile-category-list${depth ? " is-submenu" : ""}"${branchId ? ` id="${escapeHtml(branchId)}"` : ""} ${depth ? "hidden" : ""}>${nodes.map(node => {
    const id = categoryIdentity(node.category);
    if (ancestry.has(id)) return "";
    const nextAncestry = new Set(ancestry).add(id);
    const children = node.children.filter(child => !nextAncestry.has(categoryIdentity(child.category)));
    const submenuId = `cs-mobile-category-${depth}-${encodeURIComponent(id)}`;
    return `<li><div class="cs-mobile-category-row" data-mobile-item="${escapeHtml(id)}">
      <a href="${categoryRoute(node.category)}">${categoryIcon(node.category, depth < 2 ? "group" : "link")}<span>${escapeHtml(menuName(node.category))}</span>${children.length ? "" : icon("chevron", "cs-mobile-category-leaf-chevron")}</a>
      ${children.length ? `<button type="button" data-mobile-category-toggle aria-expanded="false" aria-controls="${escapeHtml(submenuId)}" aria-label="Subcategorii pentru ${escapeHtml(node.category.name)}">${icon("chevron")}</button>` : ""}
    </div>${mobileCategoryBranch(children, depth + 1, nextAncestry, submenuId)}</li>`;
  }).join("")}</ul>`;
}

function freeShippingBanner(rows) {
  const methods = (Array.isArray(rows) ? rows : rows ? [rows] : [])
    .filter(method => Number(method?.free_above) > 0)
    .sort((left, right) => Number(left.free_above) - Number(right.free_above))
    .slice(0, 1);
  const method = methods[0];
  if (!method) return "";
  if (!document.querySelector('link[data-cs-free-shipping-styles]')) {
    const styles = document.createElement("link");
    styles.rel = "stylesheet";
    styles.href = "/cubis-free-shipping.css?v=20261013-1";
    styles.dataset.csFreeShippingStyles = "";
    document.head.append(styles);
  }
  const threshold = Number(method.free_above);
  const amount = threshold.toLocaleString("ro-RO", { maximumFractionDigits: 2 });
  const eta = String(method.eta_label || "").trim();
  const message = `Livrare gratuită la comenzile de minimum ${amount} lei${eta ? ` · ${eta}` : ""}`;
  return `<section class="cs-free-shipping-bar" role="status" aria-label="Livrare gratuită disponibilă" data-free-shipping-threshold="${escapeHtml(threshold)}">
    <div class="cs-container cs-free-shipping-bar__shell">
      <span class="cs-free-shipping-bar__badge" aria-hidden="true">${icon("truck")}<b>Livrare gratuită</b></span>
      <span class="cs-free-shipping-bar__viewport"><span class="cs-free-shipping-bar__track"><span>${escapeHtml(message)}</span><span aria-hidden="true">${escapeHtml(message)}</span></span></span>
    </div>
  </section>`;
}

function shellHeader(active, filters, config, freeShippingMethods = [], checkout = false) {
  const categoryRoots = categoryTree(filters?.categories);
  const customer = readJson(STORAGE.customerProfile, null);
  const accountHref = customer ? "/cont" : "/login";
  const accountLabel = String(customer?.full_name || "").trim().split(/\s+/)[0] || "Contul meu";
  const favoritesHref = "/favorite";
  const current = section => active === section ? ' aria-current="true"' : "";
  const shortcuts = label => `
    <a class="cs-nav-action cs-nav-action--account" href="${accountHref}"${current("account")}>
      <span class="cs-nav-action__icon">${icon("user")}</span>
      <span class="cs-nav-action__label">${escapeHtml(label)}</span>
    </a>
    <a class="cs-nav-action cs-nav-action--favorites" href="${favoritesHref}"${current("favorites")}>
      <span class="cs-nav-action__icon">${icon("heart")}<b data-favorite-count hidden>0</b></span>
      <span class="cs-nav-action__label">Favorite</span>
    </a>
    <a class="cs-nav-action cs-nav-action--cart" href="/cos"${current("cart")}>
      <span class="cs-nav-action__icon">${icon("cart")}<b data-cart-count hidden>0</b></span>
      <span class="cs-nav-action__label">Coș</span>
    </a>`;
  return `<a class="cs-skip-link" href="#main">Sari la conținut</a>
    <svg class="cs-category-ink" width="0" height="0" aria-hidden="true" focusable="false">
      <defs><filter id="cs-icon-blue" color-interpolation-filters="sRGB">
        <feFlood/><feComposite in2="SourceAlpha" operator="in"/>
      </filter></defs>
    </svg>
    ${PREVIEW_DEMO ? `<div class="cs-demo-banner" role="status"><strong>PREVIEW DEMO</strong><span>Date locale izolate · ${PREVIEW_STATE === "full" ? "catalog complet" : PREVIEW_STATE === "one" ? "un produs" : PREVIEW_STATE === "empty" ? "catalog gol" : "eroare simulată"}</span><a href="${previewUrl("/?previewState=full")}">Homepage</a><a href="${previewUrl("/magazin?previewState=full")}">Magazin</a></div>` : ""}
    ${checkout ? "" : freeShippingBanner(freeShippingMethods)}
    <header class="cs-header">
      <div class="cs-container cs-header__main">
        <button class="cs-mobile-menu cs-nav-action" type="button" data-mobile-menu-open aria-label="Deschide meniul" aria-expanded="false" aria-haspopup="dialog" aria-controls="cs-mobile-menu-panel">
          <span class="cs-nav-action__icon">${icon("menu")}</span>
        </button>
        <a class="cs-brand" href="/" aria-label="Cubis Shop - Acasă"><img src="/assets/cubis-shop-icon.png" alt="" width="72" height="72"><span><b>Cubis</b> <em>Shop</em></span></a>
        <form class="cs-search" role="search" data-global-search autocomplete="off">
          <label class="sr-only" for="global-search-input">Caută produse</label>
          <span class="cs-search__icon">${icon("search")}</span>
          <input id="global-search-input" name="q" type="search" placeholder="Caută produse, mărci sau modele compatibile…" aria-autocomplete="list" aria-expanded="false" aria-controls="global-search-results">
          <button type="submit" aria-label="Caută">${icon("search")}</button>
          <div class="cs-search-results" id="global-search-results" role="listbox" hidden></div>
        </form>
        <nav class="cs-account-nav" aria-label="Cont și cumpărături">
          ${shortcuts(accountLabel)}
        </nav>
      </div>
      ${checkout ? "" : `<div class="cs-category-bar"><nav class="cs-container" aria-label="Categorii principale">
        <div class="cs-category-menu">
          <a class="cs-all-categories" href="${previewUrl("/magazin")}" ${categoryRoots.length ? 'aria-controls="cs-mega-menu" aria-expanded="false"' : ""}>${icon("menu")}<span>Toate categoriile</span>${icon("chevron", "cs-category-bar__chevron")}</a>
        </div>
        <div class="cs-primary-categories">${categoryRoots.map(({ category }, index) => `<a href="${categoryRoute(category)}" data-mega-root="${index}" aria-controls="cs-mega-menu" aria-expanded="false">${categoryIcon(category, "navbar")}<span>${escapeHtml(category.name)}</span></a>`).join("")}</div>
        ${desktopMegaMenu(categoryRoots)}
      </nav></div>`}
    </header>
    <div class="cs-mobile-drawer" data-mobile-drawer hidden>
      <button class="cs-mobile-drawer__scrim" type="button" data-mobile-menu-close aria-label="Închide meniul" tabindex="-1"></button>
      <aside id="cs-mobile-menu-panel" role="dialog" aria-modal="true" aria-labelledby="cs-mobile-menu-title" tabindex="-1">
        <div class="cs-mobile-drawer__head"><a class="cs-mobile-drawer__brand" href="/" aria-label="Cubis Shop — Acasă"><img src="/assets/cubis-shop-icon.png" alt="" width="42" height="42"><span><b>Cubis</b> Shop</span><small>TOT CE AI NEVOIE, ZI DE ZI</small></a><button type="button" data-mobile-menu-close aria-label="Închide meniul">${icon("close")}</button></div>
        <div class="cs-mobile-drawer__scroll" data-mobile-menu-scroll>
          <h2 id="cs-mobile-menu-title">Toate categoriile</h2>
          <nav class="cs-mobile-categories" aria-label="Categorii produse"><a class="cs-mobile-categories__all" href="${previewUrl("/magazin")}">${icon("grid")}<span>Toate produsele</span>${icon("chevron")}</a>${mobileCategoryBranch(categoryRoots)}</nav>
          <nav class="cs-mobile-drawer__quick" aria-label="Cont și cumpărături">${shortcuts("Contul meu")}</nav>
          <nav class="cs-mobile-drawer__support" aria-label="Linkuri utile">
            <a href="/despre-noi">${icon("info")}<span>Despre noi</span>${icon("chevron")}</a>
            <a href="/urmarire-comanda">${icon("package")}<span>Urmărire comandă</span>${icon("chevron")}</a>
            <a href="/contact">${icon("headset")}<span>Contact</span>${icon("chevron")}</a>
          </nav>
          <a class="cs-mobile-drawer__newsletter" href="${previewUrl("/#newsletter-title")}" aria-label="Oferte și noutăți — Abonează-te la newsletter">
            <img src="/assets/cubis-newsletter-mail.svg" width="72" height="42" alt="" loading="lazy">
            <span>Oferte și noutăți</span>${icon("chevron")}
          </a>
        </div>
      </aside>
    </div>`;
}

function shellFooter(filters, config, checkout = false) {
  const company = cleanCompany(config?.company);
  const registry = [company.cui && "CUI: " + company.cui, company.registration && "Reg. Com.: " + company.registration]
    .filter(Boolean).map(value => `<span>${escapeHtml(value)}</span>`).join("");
  const identity = [
    company.legalName && `<span class="cs-footer__company">${escapeHtml(company.legalName)}</span>`,
    registry && `<span class="cs-footer__registry">${registry}</span>`,
    company.address && `<span class="cs-footer__address">${icon("footerPin")}${escapeHtml(company.address)}</span>`,
  ].filter(Boolean).join("");
  const brand = company.tradeName === "Cubis Shop" ? "<b>Cubis</b> <em>Shop</em>" : escapeHtml(company.tradeName);
  const paymentMarks = config?.payments?.card_enabled && config.payments.stripe_configured
    ? `<span class="cs-footer__payments">
      <img src="/assets/payments/visa.svg" alt="Visa">
      <img src="/assets/payments/mastercard.svg" alt="Mastercard">
      <img src="/assets/payments/google-pay.svg" alt="Google Pay">
      <img src="/assets/payments/apple-pay.svg" alt="Apple Pay">
      <img src="/assets/payments/stripe.svg" alt="Stripe">
    </span>` : "";
  const brandLink = `<a class="cs-brand is-footer" href="/" aria-label="${escapeHtml(company.tradeName)} — Acasă"><img src="/assets/cubis-shop-icon.png" alt="" width="60" height="60" loading="lazy"><span>${brand}</span></a>`;
  const authorities = `<div class="cs-footer__authorities">
    <a class="cs-footer__sal" href="https://reclamatiisal.anpc.ro/" target="_blank" rel="noopener noreferrer">
      <img src="/assets/anpc-sal.png" alt="ANPC — Soluționarea alternativă a litigiilor — SAL" width="201" height="50" loading="lazy">
    </a>
    <a class="cs-footer__authority-link" href="https://www.anpc.ro/" target="_blank" rel="noopener noreferrer">anpc.ro</a>
  </div>`;
  const copyright = `<span>© ${new Date().getFullYear()} ${escapeHtml(company.tradeName)}. Toate drepturile rezervate.</span>`;
  const designer = `<a class="cs-footer__designer" href="https://cab-it.ro/" target="_blank" rel="noopener noreferrer">
    <span>Designed by <b>cab-it.ro</b></span><img src="/assets/cab-it-original.png" alt="" width="50" height="47" loading="lazy">
  </a>`;
  if (checkout) return `<footer class="cs-footer cs-checkout-footer">
    <div class="cs-container">
      <div class="cs-checkout-footer__top">
        <div class="cs-footer__brand">
          ${brandLink}<span>Piese și accesorii pentru tehnologia ta.</span>
          ${identity ? `<div class="cs-checkout-footer__company">${identity}</div>` : ""}
        </div>
        <div class="cs-checkout-footer__marks">${paymentMarks}${authorities}</div>
      </div>
      <div class="cs-checkout-footer__bottom">
        ${copyright}
        <nav aria-label="Politicile magazinului">
          <a href="/termeni-si-conditii">Termeni și condiții</a>
          <a href="/politica-de-retur">Politica de retur</a>
          <a href="/politica-de-confidentialitate">Confidențialitate</a>
          <a href="/politica-cookies#preferinte" data-cookie-settings>Preferințe cookie</a>
        </nav>
        ${designer}
      </div>
    </div>
  </footer>`;
  return `<footer class="cs-footer">
    <div class="cs-container cs-footer__grid">
      <div class="cs-footer__brand">
        ${brandLink}
        <p class="cs-footer__tagline">Piese și accesorii <span>pentru tehnologia ta.</span></p>
        <p class="cs-footer__description">Tot ce ai nevoie pentru dispozitivele tale, <br>într-un singur loc.</p>
        ${identity ? `<a class="cs-footer__legal" href="/conditii-b2b" title="Condiții B2B">${icon("footerPin")}<span class="sr-only">Condiții B2B · </span><span>${identity}</span></a>` : ""}
        <nav class="cs-footer__social" aria-label="Rețele sociale" hidden></nav>
        ${company.phone || company.email ? `<div class="cs-footer__help">
          <strong>${icon("footerMail")}Ai nevoie de ajutor?</strong>
          <div>${company.phone ? `<a class="cs-footer__contact" href="tel:${escapeHtml(company.phone.replace(/[^+\d]/g, ""))}">${icon("phone")}${escapeHtml(company.phone)}</a>` : ""}
          ${company.email ? `<a class="cs-footer__contact" href="mailto:${escapeHtml(company.email)}">${icon("footerMail")}${escapeHtml(company.email)}</a>` : ""}</div>
        </div>` : ""}
      </div>
      <details class="cs-footer__section" data-footer-section open>
        <summary>${icon("info")}<h2>Informații &amp; Politici</h2>${icon("chevron", "cs-footer__chevron")}</summary>
        <div class="cs-footer__links">
          <a href="/despre-noi">Despre noi</a>
          <a href="/termeni-si-conditii">Termeni și condiții</a>
          <a href="/politica-de-retur">Politica de retur</a>
          <a href="/politica-de-confidentialitate">Confidențialitate</a>
          <a href="/politica-de-confidentialitate#solicitare-gdpr">Solicitare GDPR</a>
          <a href="/politica-cookies">Politica de cookie-uri</a>
          <a href="/politica-cookies#preferinte" data-cookie-settings>Preferințe cookie</a>
          <a href="/accesibilitate">Accesibilitate</a>
        </div>
      </details>
      <details class="cs-footer__section" data-footer-section open>
        <summary>${icon("headset")}<h2>Suport clienți</h2>${icon("chevron", "cs-footer__chevron")}</summary>
        <div class="cs-footer__links">
          <a href="/urmarire-comanda">Urmărire comandă</a>
          <a href="/livrare-si-plata">Livrare și plată</a>
          <a href="/solicita-retur">Formular de retragere din contract</a>
          <a href="/garantii-si-reclamatii">Garanții și reclamații</a>
          <a href="/garantii-si-reclamatii#garantie-ue">Drepturile tale privind garanția legală</a>
          <a href="/solutionarea-litigiilor">Soluționarea litigiilor</a>
          <a href="/siguranta-produselor">Informații privind siguranța produselor</a>
          <a href="/contact">Contact</a>
        </div>
      </details>
      <div class="cs-footer__security">
        <div class="cs-footer__assurance">${icon("footerStore")}<div><h3>Magazin online sigur</h3><p>Cumpărături protejate și verificate.</p></div></div>
        <a class="cs-footer__assurance" href="/plata-si-facturare">${icon("footerShield")}<div><h3>Plăți procesate securizat</h3><p>Tranzacții sigure, parteneri de încredere.</p></div>${paymentMarks}</a>
        <a class="cs-footer__assurance" href="/politica-de-confidentialitate">${icon("footerLock")}<div><h3>Date protejate</h3><p>Confidențialitatea ta este prioritatea noastră.</p></div></a>
        ${authorities}
      </div>
    </div>
    <div class="cs-container cs-footer__bottom">
      ${copyright}
      ${designer}
    </div>
  </footer>`;
}

async function mountFooterSocial(footer) {
  const nav = footer.querySelector(".cs-footer__social");
  if (!nav) return;
  const { networks, request } = await import("./cubis-social.mjs");
  const refresh = async () => {
    const { profiles } = await request("https://cubisshop.ro/shop-api");
    if (!profiles) return;
    nav.innerHTML = profiles.map(({ network, url }) => {
      const item = networks.find(n => n.id === network);
      return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" aria-label="${item.label}" title="${item.label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${item.path}"/></svg></a>`;
    }).join("");
    nav.hidden = !profiles.length;
  };
  await refresh();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && nav.isConnected) void refresh();
  });
}

function bindFooterSections() {
  const sections = [...document.querySelectorAll("[data-footer-section]")];
  if (!sections.length) return;
  const mobile = window.matchMedia("(max-width: 768px)");
  const adaptSections = () => sections.forEach(section => {
    section.open = !mobile.matches;
    section.querySelector("summary").tabIndex = mobile.matches ? 0 : -1;
  });
  sections.forEach(section => section.querySelector("summary").addEventListener("click", event => {
    if (!mobile.matches) event.preventDefault();
  }));
  mobile.addEventListener("change", adaptSections);
  adaptSections();
}

class CatalogSearch {
  worker = null;
  products = [];

  init(products) {
    this.products = products || [];
    if (!("Worker" in window)) return Promise.resolve();
    this.worker = new Worker(new URL("./cubis-search-worker.mjs?v=20261225-8", import.meta.url), { type: "module" });
    this.worker.addEventListener("error", () => {
      this.worker?.terminate();
      this.worker = null;
    });
    this.worker.postMessage({
      type: "INIT", products: this.products.map(product => ({
        id: product.id,
        slug: product.slug,
        name: product.name,
        sku: product.sku,
        product_model: product.product_model,
        manufacturerName: product.manufacturerName,
        brandNames: product.brandNames,
        short_description: product.short_description,
        variant_skus: product.variants?.map(v => v.sku),
      })),
    });
  }

  async search(query, limit = 8) {
    const value = String(query || "").trim();
    if (value.length < 2) return [];
    const fallback = () => searchProducts(this.products, value).slice(0, limit);
    if (!this.worker) return fallback();
    const requestId = crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    return new Promise(resolve => {
      let settled = false;
      const onMessage = event => {
        if (event.data?.type !== "RESULT" || event.data?.requestId !== requestId) return;
        if (settled) return;
        settled = true;
        this.worker.removeEventListener("message", onMessage);
        const byId = new Map(this.products.map(product => [product.id, product]));
        resolve((event.data.ids || []).map(id => byId.get(id)).filter(Boolean).slice(0, limit));
      };
      this.worker.addEventListener("message", onMessage);
      this.worker.postMessage({ type: "SEARCH", requestId, query: value, limit });
      setTimeout(() => {
        if (settled) return;
        settled = true;
        this.worker?.removeEventListener("message", onMessage);
        resolve(fallback());
      }, 1500);
    });
  }
}

const catalogSearch = new CatalogSearch();

function bindGlobalSearch() {
  const form = document.querySelector("[data-global-search]");
  const input = form?.querySelector("input[type='search']");
  const results = form?.querySelector("[role='listbox']");
  if (!form || !input || !results) return;
  let activeIndex = -1;
  let sequence = 0;
  const ready = data.catalog().then(rows => catalogSearch.init(rows)).catch(() => {});

  const hide = () => {
    ++sequence;
    results.hidden = true;
    results.innerHTML = "";
    input.setAttribute("aria-expanded", "false");
    activeIndex = -1;
  };
  const paintActive = () => results.querySelectorAll("[role='option']").forEach((node, index) => {
    node.classList.toggle("is-active", index === activeIndex);
    node.setAttribute("aria-selected", String(index === activeIndex));
  });
  const render = rows => {
    if (!rows.length) {
      results.innerHTML = `<div class="cs-search-results__empty">Nu am găsit produse pentru „${escapeHtml(input.value)}”.</div>`;
    } else {
      results.innerHTML = rows.map(product => `<a role="option" aria-selected="false" href="${productRoute(product)}">
        <span>${product.imageUrl ? `<img src="${escapeHtml(product.imageUrl)}" alt="" width="54" height="54">` : icon("package")}</span>
        <span><strong>${escapeHtml(product.name)}</strong><small>${escapeHtml([product.sku, product.categoryName].filter(Boolean).join(" · "))}</small></span>
        <b>${escapeHtml(money(product.price, product.currency))}</b>
      </a>`).join("");
    }
    results.hidden = false;
    input.setAttribute("aria-expanded", "true");
    activeIndex = -1;
  };
  input.addEventListener("input", async () => {
    const current = ++sequence;
    if (input.value.trim().length < 2) return hide();
    results.hidden = false;
    results.innerHTML = `<div class="cs-search-results__empty">Se caută în catalog…</div>`;
    await ready;
    if (current !== sequence) return;
    const rows = await catalogSearch.search(input.value, 8).catch(() => []);
    if (current === sequence) render(rows);
  });
  input.addEventListener("keydown", event => {
    const options = [...results.querySelectorAll("[role='option']")];
    if (event.key === "Escape") return hide();
    if (!options.length || results.hidden) return;
    if (event.key === "ArrowDown") { event.preventDefault(); activeIndex = (activeIndex + 1) % options.length; paintActive(); }
    if (event.key === "ArrowUp") { event.preventDefault(); activeIndex = (activeIndex - 1 + options.length) % options.length; paintActive(); }
    if (event.key === "Enter" && activeIndex >= 0) { event.preventDefault(); location.href = options[activeIndex].href; }
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const query = input.value.trim();
    if (query) location.href = previewUrl(`/magazin?q=${encodeURIComponent(query)}`);
  });
  document.addEventListener("pointerdown", event => { if (!form.contains(event.target)) hide(); });
}

function bindMegaMenu(header, categories, settings) {
  const panel = header?.querySelector("#cs-mega-menu");
  if (!panel) return;
  const bar = panel.closest(".cs-category-bar");
  const all = bar.querySelector(".cs-all-categories");
  const triggers = [...bar.querySelectorAll(".cs-primary-categories a")];
  const rail = [...panel.querySelectorAll("[data-mega-root]")];
  const railBox = panel.querySelector(".cs-mega-rail");
  function applySizes(sizes) {
    for (const key of ["desktop", "compact"]) {
      const px = sizes?.[key + "_px"];
      if (Number.isInteger(px) && px >= 10 && px <= 22) railBox.style.setProperty("--cs-rail-" + key, px + "px");
    }
  }
  applySizes(settings);
  const groups = [...panel.querySelectorAll("[data-mega-group]")];
  const body = panel.querySelector(".cs-mega-body");
  const preview = panel.querySelector(".cs-mega-preview");
  const photo = preview.querySelector(".cs-mega-photo");
  const desktop = window.matchMedia("(min-width: 901px)");
  const roots = categoryTree(categories);
  const items = new Map(categories.map(item => [categoryIdentity(item), item]));
  const hoverDelay = { open: 200, switch: 90, close: 180 };
  let current = -1;
  let highlighted;
  let opener;
  let imageRequest = 0;
  let closeTimer;
  let hoverTimer;
  let touch = false;
  let lastSync = Date.now();

  function showImage(item) {
    if (!item || highlighted === item) return;
    highlighted = item;
    preview.href = categoryRoute(item);
    preview.querySelector("strong").textContent = menuName(item);
    const urls = new Set();
    const seen = new Set();
    for (let cursor = item; cursor && !seen.has(cursor); cursor = items.get(String(cursor.parent_id))) {
      seen.add(cursor);
      categoryImages(cursor).forEach(url => urls.add(url));
    }
    const request = ++imageRequest;
    const candidates = urls.values();
    function loadNext() {
      if (request !== imageRequest) return;
      const src = candidates.next().value;
      if (!src) {
        preview.style.removeProperty("--photo-ratio");
        photo.replaceChildren();
        preview.hidden = true;
        return;
      }
      if (photo.firstElementChild?.src === src) return;
      const image = new Image();
      image.alt = "";
      image.onload = () => {
        if (request !== imageRequest) return;
        preview.style.setProperty("--photo-ratio", image.naturalWidth / image.naturalHeight);
        photo.replaceChildren(image);
        preview.hidden = false;
      };
      image.onerror = loadNext;
      image.src = src;
    }
    loadNext();
  }

  // Recheck long-lived tabs on menu use, without polling or replacing focused links.
  async function syncImages() {
    if (Date.now() - lastSync < 30000) return;
    lastSync = Date.now();
    const fresh = await api("publicCatalogFilters", {auth:false, cache:"no-store"}).catch(() => null);
    applySizes(fresh?.mega_menu);
    updateManufacturerLogos(fresh?.manufacturers);
    if (!Array.isArray(fresh?.categories)) return;
    const changed = new Set();
    for (const row of fresh.categories) {
      const id = categoryIdentity(row);
      const item = items.get(id);
      if (!item || (item.menu_image_url === row.menu_image_url && item.thumbnail_url === row.thumbnail_url &&
          item.icon_key === row.icon_key && item.icon_url === row.icon_url &&
          item.icon_motion === row.icon_motion && item.icon_color === row.icon_color &&
          item.icon_motion_trigger === row.icon_motion_trigger && item.icon_motion_target === row.icon_motion_target &&
          item.home_image_source === row.home_image_source && item.menu_icon_source === row.menu_icon_source)) continue;
      item.menu_icon_source = row.menu_icon_source;
      item.home_image_source = row.home_image_source;
      item.icon_url = row.icon_url;
      item.icon_key = row.icon_key;
      item.icon_motion = row.icon_motion;
      item.icon_motion_trigger = row.icon_motion_trigger;
      item.icon_motion_target = row.icon_motion_target;
      item.icon_color = row.icon_color;
      item.menu_image_url = row.menu_image_url;
      item.thumbnail_url = row.thumbnail_url;
      changed.add(id);
    }
    if (!changed.size) return;
    for (const card of document.querySelectorAll("[data-category-card]")) {
      if (changed.has(card.dataset.categoryCard)) renderCategoryCard(card, items.get(card.dataset.categoryCard));
    }
    for (const mark of document.querySelectorAll("[data-category-icon]")) {
      const id = mark.dataset.categoryIcon;
      if (changed.has(id) && !mark.closest("[data-category-card]")) {
        mark.outerHTML = categoryIcon(items.get(id), mark.dataset.menuMark);
      }
    }
    const selected = highlighted;
    highlighted = null;
    if (!panel.hidden) showImage(selected);
  }

  function fit() {
    if (!panel.hidden) panel.style.maxHeight = Math.max(100, window.innerHeight - bar.getBoundingClientRect().bottom - 26) + "px";
  }
  function cancelClose() {
    clearTimeout(closeTimer);
    panel.classList.remove("is-closing");
  }
  function fadeOut() {
    panel.classList.add("is-closing");
    const fade = panel.getAnimations?.().find(animation => animation.transitionProperty === "opacity");
    if (!fade) return close(); // Reduced motion or no transition.
    const finish = () => {
      if (panel.classList.contains("is-closing")) close();
    };
    fade.finished.then(finish, finish);
  }
  function open(trigger) {
    if (!desktop.matches) return;
    cancelClose();
    clearTimeout(hoverTimer);
    const index = Number(trigger.dataset.megaRoot || 0);
    if (!panel.contains(trigger)) {
      opener = trigger;
      panel.classList.toggle("show-rail", trigger === all);
    }
    if (panel.hidden) {
      panel.hidden = false;
      fit();
      syncImages();
    }
    if (index !== current) {
      current = index;
      triggers.forEach((link,i) => link.setAttribute("aria-expanded", String(i === index)));
      rail.forEach((link,i) => link.classList.toggle("is-selected", i === index));
      groups.forEach((section,i) => section.hidden = i !== index);
      body.scrollTop = 0;
      // Keep navigation in the menu without moving the page behind it.
      if (trigger === all) {
        const box = railBox.getBoundingClientRect();
        const item = rail[index].getBoundingClientRect();
        if (item.top < box.top) railBox.scrollTop += item.top - box.top;
        else if (item.bottom > box.bottom) railBox.scrollTop += item.bottom - box.bottom;
      }
    }
    all.setAttribute("aria-expanded",String(opener === all));
    showImage(roots[index].category);
  }
  function close() {
    cancelClose();
    clearTimeout(hoverTimer);
    if (panel.hidden) return;
    panel.hidden = true;
    current = -1;
    highlighted = null;
    imageRequest++;
    all.setAttribute("aria-expanded","false");
    triggers.forEach(link => link.setAttribute("aria-expanded","false"));
  }
  function activate(target) {
    const link = target.closest("a");
    if (link === all || link?.hasAttribute("data-mega-root")) open(link);
    else if (link?.hasAttribute("data-mega-item")) showImage(items.get(link.dataset.megaItem));
  }
  bar.addEventListener("pointerover", event => {
    if (event.pointerType === "touch") return;
    cancelClose();
    const link = event.target.closest("a");
    // Moving between the label and icon of one link shouldn't restart the delay.
    if (link?.contains(event.relatedTarget)) return;
    clearTimeout(hoverTimer);
    if ((link === all || triggers.includes(link)) && (panel.hidden || link !== opener)) {
      const delay = panel.hidden ? hoverDelay.open : hoverDelay.switch;
      hoverTimer = setTimeout(() => open(link), delay);
    } else {
      activate(event.target);
    }
  });
  bar.addEventListener("pointerleave", event => {
    clearTimeout(hoverTimer);
    if (event.pointerType !== "touch" && !panel.hidden) closeTimer = setTimeout(fadeOut, hoverDelay.close);
  });
  bar.addEventListener("pointerdown", event => {
    clearTimeout(hoverTimer);
    touch = event.pointerType === "touch";
  });
  bar.addEventListener("click", event => {
    const link = event.target.closest("a");
    const switchRoot = (link === all || triggers.includes(link)) && (panel.hidden || opener !== link);
    const switchRail = rail.includes(link) && Number(link.dataset.megaRoot) !== current;
    if (touch && (switchRoot || switchRail)) {
      event.preventDefault();
      open(link);
    }
    touch = false;
  });
  bar.addEventListener("focusin", event => {
    if ((!touch && panel.contains(event.target)) || event.target.matches(":focus-visible")) activate(event.target);
  });
  bar.addEventListener("focusout", event => {
    if (!bar.contains(event.relatedTarget)) close();
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    clearTimeout(hoverTimer);
    if (panel.hidden) return;
    event.preventDefault();
    if (bar.contains(document.activeElement)) opener?.focus({preventScroll:true});
    close();
  });
  bar.addEventListener("keydown", event => {
    const link = event.target;
    if (event.key === "ArrowDown" && (link === all || triggers.includes(link))) {
      event.preventDefault();
      open(link);
      (link === all ? rail[0] : groups[current].querySelector("a")).focus();
    } else if (rail.includes(link) && event.key === "ArrowRight") {
      event.preventDefault();
      groups[current].querySelector("a").focus();
    }
  });
  document.addEventListener("pointerdown", event => { if (!bar.contains(event.target)) close(); });
  header.querySelector("[data-mobile-menu-open]")?.addEventListener("click",syncImages);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) lastSync = 0;
    else syncImages();
  });
  window.addEventListener("focus", () => {
    if (!document.hidden && Date.now() - lastSync > 1500) { lastSync = 0; syncImages(); }
  });
  desktop.addEventListener("change",close);
  window.addEventListener("blur", () => clearTimeout(hoverTimer));
  window.addEventListener("resize",fit);
  window.addEventListener("pageshow",close);
}

function bindMobileDrawer() {
  const drawer = document.querySelector("[data-mobile-drawer]");
  const opener = document.querySelector("[data-mobile-menu-open]");
  const panel = drawer?.querySelector("aside");
  if (!drawer || !opener || !panel) return;
  const desktop = window.matchMedia("(min-width: 901px)");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let closeTimer;
  let backgroundState = [];
  const closeDrawer = ({ restoreFocus = true, afterClose } = {}) => {
    clearTimeout(closeTimer);
    drawer.classList.remove("is-open");
    opener.setAttribute("aria-expanded", "false");
    document.body.classList.remove("cs-menu-open");
    backgroundState.forEach(({ node, inert }) => { node.inert = inert; });
    backgroundState = [];
    if (restoreFocus) opener.focus({ preventScroll: true });
    closeTimer = setTimeout(() => {
      drawer.hidden = true;
      afterClose?.();
    }, reducedMotion.matches ? 0 : 250);
  };
  opener.addEventListener("click", () => {
    if (desktop.matches) return;
    clearTimeout(closeTimer);
    drawer.hidden = false;
    opener.setAttribute("aria-expanded", "true");
    document.body.classList.add("cs-menu-open");
    backgroundState = [...document.querySelectorAll(".cs-header, .cs-skip-link, main, [data-site-footer], .cs-call-float, .cs-whatsapp-float")].map(node => ({ node, inert: node.inert }));
    backgroundState.forEach(({ node }) => { node.inert = true; });
    requestAnimationFrame(() => {
      if (opener.getAttribute("aria-expanded") !== "true") return;
      drawer.classList.add("is-open");
      panel.querySelector("[data-mobile-menu-close]")?.focus({ preventScroll: true });
    });
  });
  drawer.querySelectorAll("[data-mobile-menu-close]").forEach(button => button.addEventListener("click", () => closeDrawer()));
  function setExpanded(button, expanded) {
    const submenu = button.closest("li")?.querySelector(":scope > .cs-mobile-category-list");
    if (!submenu) return;
    button.setAttribute("aria-expanded", String(expanded));
    button.closest(".cs-mobile-category-row")?.classList.toggle("is-expanded", expanded);
    submenu.hidden = !expanded;
  }
  drawer.querySelectorAll("[data-mobile-category-toggle]").forEach(button => button.addEventListener("click", () => {
    const opening = button.getAttribute("aria-expanded") !== "true";
    const list = button.closest("li")?.parentElement;
    if (opening && list?.matches(".cs-mobile-categories > .cs-mobile-category-list")) {
      list.querySelectorAll('[data-mobile-category-toggle][aria-expanded="true"]').forEach(open => setExpanded(open, false));
    }
    setExpanded(button, opening);
    if (opening) button.closest(".cs-mobile-category-row")?.scrollIntoView?.({ block: "nearest", behavior: "instant" });
  }));
  const newsletter = drawer.querySelector(".cs-mobile-drawer__newsletter");
  const heading = document.querySelector(".cs-newsletter h2[id]");
  if (heading?.id && newsletter) newsletter.setAttribute("href", "#" + heading.id);
  panel.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    if (!link || event.defaultPrevented || event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const href = link.href;
    if (href.startsWith("tel:")) {
      closeDrawer({ restoreFocus: false });
      return;
    }
    event.preventDefault();
    closeDrawer({ restoreFocus: false, afterClose: () => {
      location.href = href;
      if (link === newsletter && heading) requestAnimationFrame(showNewsletter);
    } });
  });
  document.addEventListener("keydown", event => {
    if (!drawer.classList.contains("is-open")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeDrawer();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...panel.querySelectorAll('a[href], button:not([disabled]), [tabindex="0"]')].filter(node => !node.closest("[hidden]") && node.getClientRects().length);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first) return;
    if (!panel.contains(document.activeElement) || (event.shiftKey && document.activeElement === first)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  desktop.addEventListener("change", () => {
    if (desktop.matches && !drawer.hidden) closeDrawer({ restoreFocus: false });
  });
}

function bindShellInteractions() {
  bindMobileDrawer();
  const shortcuts = document.querySelectorAll(".cs-account-nav .cs-nav-action");
  shortcuts.forEach(link => {
    const reset = () => link.classList.remove("tooltip-dismissed");
    link.addEventListener("pointerenter", reset);
    link.addEventListener("focus", reset);
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    shortcuts.forEach(link => {
      if (link.matches(":hover, :focus-visible")) link.classList.add("tooltip-dismissed");
    });
  });
  if (PREVIEW_DEMO) {
    document.addEventListener("click", event => {
      const link = event.target.closest("a[href]");
      if (!link || link.target === "_blank") return;
      const next = previewUrl(link.getAttribute("href"));
      if (next) link.setAttribute("href", next);
    }, true);
  }
  document.addEventListener("click", event => {
    const favorite = event.target.closest("[data-product-favorite]");
    if (favorite) {
      event.preventDefault();
      commerce.toggleFavorite(favorite.dataset.productFavorite);
      return;
    }
    const add = event.target.closest("[data-product-add]");
    if (add && !add.disabled) {
      event.preventDefault();
      if (add.closest("[data-product-card]")) {
        commerce.toggleCart(add.dataset.productAdd);
        return;
      }
      const quantitySource = document.querySelector(`[data-product-quantity='${CSS.escape(add.dataset.productAdd)}']`);
      commerce.add(add.dataset.productAdd, Number(quantitySource?.value || 1));
    }
  });
  addEventListener("storage", event => {
    if (!event.key || event.key === STORAGE.favorites) commerce.refreshFavorites();
    else if ([STORAGE.cart, STORAGE.customerProfile, STORAGE.customerToken].includes(event.key)) commerce.sync();
  });
  addEventListener("pageshow", event => {
    if (event.persisted) commerce.refreshFavorites();
  });
}

let stopWhatsAppWatch;

export function renderWhatsApp(company, showFloating, device = "both") {
  // The download and 404 pages render this button without initShell.
  if (showFloating === undefined) {
    return phonePreferences(PREVIEW_DEMO).then(settings => renderWhatsApp(company, true, settings.whatsappDevice));
  }
  stopWhatsAppWatch?.();
  stopWhatsAppWatch = undefined;
  document.querySelector(".cs-whatsapp-float")?.remove();
  const number = company?.whatsapp_number || "";
  if (!/^[1-9]\d{7,14}$/.test(number)) return;
  for (const contact of document.querySelectorAll('a[href^="https://wa.me/"]')) {
    contact.href = "https://wa.me/" + number;
    const label = contact.querySelector("strong");
    if (label) label.textContent = company.phone;
  }
  if (!showFloating || !["mobile", "desktop", "both"].includes(device)) return;
  const link = document.createElement("a");
  if (!document.querySelector("link[data-wa-style]")) {
    const css = document.createElement("link");
    css.dataset.waStyle = "";
    css.rel = "stylesheet";
    css.href = "/cubis-whatsapp.css?v=20261221-1";
    document.head.append(css);
  }
  link.className = "cs-whatsapp-float";
  link.href = "https://wa.me/" + number;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.setAttribute("aria-label", "Scrie-ne pe WhatsApp");
  link.innerHTML = icon("whatsapp") + '<span aria-hidden="true">Scrie-ne pe WhatsApp</span>';
  if (device === "both") {
    document.body.append(link);
    return;
  }
  // The phone button and footer reserve space only while WhatsApp is mounted.
  const media = matchMedia(device === "mobile" ? "(max-width: 900px)" : "(min-width: 901px)");
  const sync = () => media.matches ? document.body.append(link) : link.remove();
  sync();
  media.addEventListener("change", sync);
  stopWhatsAppWatch = () => media.removeEventListener("change", sync);
}

// Shipping, branding and the responsive navigation can all resize the sticky header.
function bindHeaderHeight(header) {
  const main = document.querySelector(".cs-catalog-main, .cs-cart-main, .cs-checkout-main, .cs-account-main");
  if (!header || !main) return;
  const measureHeader = () => {
    main.style.setProperty("--cs-header-height", Math.ceil(header.getBoundingClientRect().height) + "px");
  };
  measureHeader();
  if ("ResizeObserver" in window) new ResizeObserver(measureHeader).observe(header);
  else window.addEventListener("resize", measureHeader);
}

export async function initShell({ active = "", preview = false } = {}) {
  const phone = phonePreferences(PREVIEW_DEMO);
  if (!preview) {
    initCookieConsent();
    if (!PREVIEW_DEMO) initMeasurement(getCookieConsent(), commerce);
  }
  document.documentElement.dataset.theme = "light";
  document.documentElement.style.colorScheme = "light";
  document.body.classList.toggle("cs-demo-mode", PREVIEW_DEMO);
  const header = document.querySelector("[data-site-header]");
  const footer = document.querySelector("[data-site-footer]");
  const checkout = document.body.dataset.floatingPage === "checkout";
  let filters = { categories: [], brands: [], manufacturers: [] };
  let config = { company: {}, payments: {}, shipping_methods: [] };
  let freeShippingMethods = [];
  try {
    [filters, config, freeShippingMethods] = await Promise.all([
      data.filters().catch(() => filters),
      data.config(),
      checkout ? [] : api("publicFreeShippingBanners", { auth: false, cache: "no-store" }).catch(() => []),
    ]);
  } catch {
    // Shell-ul rămâne navigabil și fără configurarea API.
  }
  document.addEventListener("error", event => {
    if (event.target.matches?.("[data-manufacturer-logo] > img,[data-category-icon] > img") &&
        !event.target.closest("[data-category-card]")) event.target.remove();
  }, true);
  document.addEventListener("load", event => {
    if (event.target.matches?.("[data-product-brand] [data-manufacturer-logo] > img, .cs-brand-tile__image > img")) {
      fitManufacturerLogo(event.target);
    }
  }, true);
  updateManufacturerLogos(filters.manufacturers);
  if (header) header.innerHTML = shellHeader(active, filters, config, freeShippingMethods, checkout);
  if (footer) {
    footer.innerHTML = shellFooter(filters, config, checkout);
    void mountFooterSocial(footer).catch(() => {}); // The footer also works offline.
  }
  applyBranding();
  void phone.then(settings => {
    const visible = floatingVisibility(settings, document.body.dataset.floatingPage);
    renderWhatsApp(config?.company, visible.whatsapp, settings.whatsappDevice);
    mountPhone(config?.company, settings, icon, visible.phone);
  });
  if (preview) return { filters, config };
  bindHeaderHeight(header);
  bindFooterSections();
  bindShellInteractions();
  bindMegaMenu(header, filters.categories, filters.mega_menu);
  bindGlobalSearch();
  const cartLink = header?.querySelector(".cs-account-nav .cs-nav-action--cart");
  if (cartLink) bindMiniCart(cartLink, {
    commerce, config, data, cartKey: STORAGE.cart, escapeHtml, icon, money, productCountLabel, productRoute,
    renderShippingProgress, checkout,
  });
  bindNewsletter({ previewDemo: PREVIEW_DEMO });
  commerce.sync();
  return { filters, config };
}

window.CubisShop = { api, data, commerce, money, normalizeProduct, productCard, productRoute, previewUrl, previewDemo: PREVIEW_DEMO, previewState: PREVIEW_STATE };
