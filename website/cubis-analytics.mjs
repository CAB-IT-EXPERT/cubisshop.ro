// Public GA4 tag. Never load it on preview hosts or before analytics consent.
const ID = "G-G53K8BVJED";
const SENT = "cubis-ga-purchases-v1";
let enabled = false;
let loaded = false;
let initialized = false;
let view;
const cents = n => Math.round((Number(n) || 0) * 100);
const label = v => String(v ?? "").trim().slice(0, 100);

function gtag() {
  (window.dataLayer ||= []).push(arguments);
}

// Checkout returns, order tracking and contact links can contain secrets.
// Start from an empty query and retain only named campaign fields.
function pageContext() {
  const page = new URL(location.pathname, location.origin);
  const params = new URLSearchParams(location.search);
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_id", "utm_content", "utm_term"]) {
    const value = params.get(key);
    if (value && /^[\p{L}\d._+ -]{1,100}$/u.test(value) && !/\d{9}/.test(value)) page.searchParams.set(key, value);
  }
  // Preserve the Shopping click identifier for the linked Merchant account.
  const shoppingClick = params.get("srsltid");
  if (/^[A-Za-z0-9_-]{1,256}$/.test(shoppingClick || "") && !/^\d+$/.test(shoppingClick)) {
    page.searchParams.set("srsltid", shoppingClick);
  }
  let referrer = "";
  try {
    const source = new URL(document.referrer);
    if (/^https?:$/.test(source.protocol) && !/(^|\.)stripe\.com$/.test(source.hostname)) referrer = source.origin + "/";
  } catch { /* Direct visit. */ }
  return { page_location: page.href, page_referrer: referrer, page_title: document.title.slice(0, 150) };
}

function forget() {
  enabled = false;
  window["ga-disable-" + ID] = true;
  if (loaded) gtag("consent", "update", { analytics_storage: "denied" });
  try { localStorage.removeItem(SENT); } catch { /* storage blocked */ }
  for (const part of document.cookie.split(";")) {
    const name = part.split("=")[0].trim();
    if (name !== "_ga" && name !== "_ga_" + ID.slice(2)) continue;
    for (const scope of ["", "; Domain=cubisshop.ro"]) {
      document.cookie = name + "=; Max-Age=0; Path=/; Secure" + scope;
    }
  }
}

function consent(choice) {
  if (choice?.analytics !== true) {
    if (enabled) forget();
    return;
  }
  if (enabled) return;
  enabled = true;
  window["ga-disable-" + ID] = false;
  const context = pageContext();
  gtag("set", context);
  if (!loaded) {
    loaded = true;
    gtag("consent", "default", {
      analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied"
    });
    gtag("js", new Date());
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + ID;
    script.referrerPolicy = "origin";
    document.head.append(script);
  } else gtag("consent", "update", { analytics_storage: "granted" });
  gtag("config", ID, {
    ...context, send_page_view: false, cookie_expires: 31536000,
    allow_google_signals: false, allow_ad_personalization_signals: false
  });
  measure("page_view");
  view?.();
}

export function measure(name, fields = {}) {
  if (!enabled) return;
  gtag("event", name, { send_to: ID, ...pageContext(), ...fields });
}

export function itemOf(p, quantity = 1) {
  return {
    item_id: label(p.apiId || p.id || p.sku), item_name: label(p.name), quantity,
    price: cents(p.price) / 100, item_category: label(p.categoryName),
    item_brand: label(p.manufacturerName || p.brandNames?.[0]), item_variant: label(p.variantId)
  };
}

export function itemAction(name, product, quantity = 1) {
  if (!enabled || !product || quantity < 1) return;
  const item = itemOf(product, quantity);
  measure(name, { currency: "RON", value: cents(item.price * quantity) / 100, items: [item] });
}

export function checkoutEvent(name, rows, extra = {}) {
  if (!enabled) return;
  const items = rows.filter(r => r.product).map(r => itemOf(r.product, r.quantity));
  if (!items.length) return;
  const value = items.reduce((sum, item) => sum + cents(item.price) * item.quantity, 0) / 100;
  measure(name, { currency: "RON", value, items, ...extra });
  return true;
}

// If the first choice is made while the page is already displayed, measure
// the current view. Never replay customer interactions from before consent.
export function currentView(name, rows) {
  view = () => checkoutEvent(name, rows);
  view();
}

// Both the COD creation response and Stripe's verified receipt come from the API.
// GA4 value is merchandise excluding VAT and shipping. order_total is the full RON amount.
export function purchaseData(order, method) {
  const transaction_id = order?.order_number || order?.orderNumber;
  const total = cents(order?.total);
  if (!/^CS-[A-Za-z0-9-]+$/.test(transaction_id || "") || total < 0 || !Array.isArray(order?.items) || !order.items.length) return null;
  const tax = Math.max(0, cents(order.vat_total ?? order.vatTotal));
  const shipping = Math.max(0, cents(order.shipping_cost ?? order.shippingCost));
  const netShipping = total ? Math.round(shipping * (total - tax) / total) : 0;
  const net = total - tax - netShipping;
  if (net < 0 || total < shipping) return null;
  const lines = order.items.map(row => {
    const quantity = Math.max(1, Math.trunc(Number(row.quantity) || 1));
    const gross = cents(row.discounted_line_total ?? row.discountedLineTotal ?? row.line_total ?? row.lineTotal ??
      Number(row.unit_price ?? row.unitPrice) * quantity);
    return { row, quantity, gross: Math.max(0, gross) };
  });
  const sum = lines.reduce((s, l) => s + l.gross, 0);
  if (net && !sum) return null;
  let previous = 0, running = 0;
  const items = lines.map(({ row, quantity, gross }) => {
    running += gross;
    const through = sum ? Math.round(net * running / sum) : 0;
    const price = (through - previous) / (100 * quantity);
    previous = through;
    return {
      item_id: label(row.product_id || row.id), item_name: label(row.product_name || row.name),
      item_variant: label(row.variant_id), quantity, price
    };
  });
  return { transaction_id, currency: "RON", value: net / 100, tax: tax / 100, shipping: netShipping / 100,
    order_total: total / 100, payment_type: method, items };
}

const recorded = new Set();
export function recordPurchase(order, method, leaving = false) {
  if (!enabled) return;
  // Analytics failures must never send a customer back through checkout.
  try {
    const data = purchaseData(order, method);
    if (!data || recorded.has(data.transaction_id)) return;
    let seen = [];
    try {
      const ids = JSON.parse(localStorage.getItem(SENT) || "[]");
      if (Array.isArray(ids)) seen = ids;
    } catch { /* In-memory and GA transaction ID deduplication still apply. */ }
    if (seen.includes(data.transaction_id)) return;
    // Let the tag send COD before the redirect. Never wait indefinitely for a blocked tag.
    const sent = leaving && new Promise(done => {
      const timer = setTimeout(done, 650);
      data.event_callback = () => { clearTimeout(timer); done(); };
      data.event_timeout = 600;
    });
    measure("purchase", data);
    recorded.add(data.transaction_id);
    try { localStorage.setItem(SENT, JSON.stringify([...seen.slice(-99), data.transaction_id])); } catch { /* Optional. */ }
    return sent;
  } catch { /* Optional reporting. */ }
}

export function initMeasurement(choice, store) {
  if (initialized || location.origin !== "https://cubisshop.ro" || window.top !== window) return;
  initialized = true;
  consent(choice);
  window.addEventListener("cubis:consent-changed", event => consent(event.detail));
  window.addEventListener("storage", event => {
    if (event.key && event.key !== "cubis-shop-cookie-consent-v1") return;
    try { consent(JSON.parse(event.newValue || "null")); } catch { consent(null); }
  });
  document.addEventListener("click", event => {
    if (!enabled) return;
    const link = event.target.closest("a[href]");
    if (!link || link.hasAttribute("data-contact-handoff")) return;
    if (link.protocol === "tel:") measure("phone_click");
    else if (["wa.me", "api.whatsapp.com", "web.whatsapp.com"].includes(link.hostname) || link.protocol === "whatsapp:") measure("whatsapp_click");
    const id = link.closest("[data-product-card]")?.dataset.productCard;
    if (id && store.products[id]) measure("select_item", { items: [itemOf(store.products[id])] });
    if (link.closest(".cs-hero__actions")) measure("select_promotion", { creative_slot: "homepage", promotion_name: label(document.querySelector(".cs-hero h1")?.textContent) });
  }, true);
  // Only cards that actually enter the viewport count as product impressions.
  if (!window.IntersectionObserver) return;
  const observer = new IntersectionObserver(entries => {
    if (!enabled) return;
    const items = [];
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      if (target.matches(".cs-hero h1")) {
        measure("view_promotion", { creative_slot: "homepage", promotion_name: label(target.textContent) });
        observer.unobserve(target);
        continue;
      }
      const product = store.products[target.dataset.productCard];
      if (!product) continue;
      items.push(itemOf(product));
      observer.unobserve(target);
    }
    if (items.length) measure("view_item_list", { item_list_name: location.pathname, items });
  });
  const selector = "[data-product-card], .cs-hero h1";
  const observeCards = root => {
    if (!enabled) return;
    if (root.matches?.(selector)) observer.observe(root);
    root.querySelectorAll?.(selector).forEach(card => observer.observe(card));
  };
  observeCards(document);
  window.addEventListener("cubis:consent-changed", () => enabled ? observeCards(document) : observer.disconnect());
  new MutationObserver(changes => {
    for (const change of changes) {
      for (const node of change.addedNodes) observeCards(node);
      for (const node of change.removedNodes) {
        if (node.matches?.(selector)) observer.unobserve(node);
        node.querySelectorAll?.(selector).forEach(card => observer.unobserve(card));
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
}
