import { formatDescription } from "./cubis-description.mjs";
import { currentView } from "./cubis-analytics.mjs";
import {
  api,
  commerce,
  data,
  escapeHtml,
  icon,
  initShell,
  manufacturerLogo,
  money,
  productBadge,
  selectVariant,
  productCard,
  PREVIEW_DEMO,
  productRoute,
  previewUrl,
} from "./cubis-storefront.mjs?v=20261225-8";
import { bindNewsletter } from "./cubis-newsletter.mjs";
import { bindGuarantees, garanMarkup } from "./cubis-guarantees.mjs?v=20261225-8";
import { request as readCompliance, withDefaults } from "./cubis-compliance.mjs";
import { breadcrumbMarkup, breadcrumbSchema, productTrail } from "./cubis-product-breadcrumbs.mjs?v=20261230-4";

let currentProduct = null;
let currentConfig = null;
let complianceDefaults = {};
let currentImages = [];
let currentImageIndex = 0;
let imageTransitionId = 0;
let galleryAnimation = null;
let syncProductTabs = () => {};

const shellPromise = initShell({ active: "catalog" });

function productIdentifier() {
  const match = location.pathname.match(/\/magazin\/produs\/([^/]+)/i);
  if (match) return decodeURIComponent(match[1]);
  const params = new URLSearchParams(location.search);
  const explicit = params.get("slug") || params.get("id");
  if (explicit) return explicit;
  return document.body.dataset.productId || "";
}

function safeRichText(html) {
  const template = document.createElement("template");
  template.innerHTML = formatDescription(String(html || ""), "display");
  const allowed = new Set(["P", "BR", "DIV", "SPAN", "U", "S", "FIGURE", "FIGCAPTION", "IMG", "HR", "BLOCKQUOTE", "STRONG", "B", "EM", "I", "UL", "OL", "LI", "H2", "H3", "H4", "A", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD"]);
  const nodes = [...template.content.querySelectorAll("*")];
  nodes.forEach(node => {
    if (!allowed.has(node.tagName)) {
      node.replaceWith(...node.childNodes);
      return;
    }
    const href = node.tagName === "A" ? String(node.getAttribute("href") || "") : "";
    const src = node.getAttribute("src")?.trim();
    const alt = node.getAttribute("alt") || "";
    const width = node.style?.width || node.getAttribute("width") || "";
    const { color, fontWeight, fontStyle, textDecorationLine, textAlign } = node.style || {};
    const fontSize = node.style?.fontSize || "";
    [...node.attributes].forEach(attribute => node.removeAttribute(attribute.name));
    if (node.tagName === "IMG") {
      let url;
      try { url = new URL(src || "", location.origin); } catch { node.remove(); return; }
      if (!src || !(url.protocol === "https:" || (url.protocol === "http:" && url.origin === location.origin))) {
        node.remove();
        return;
      }
      node.alt = alt;
      node.loading = "lazy";
      node.decoding = "async";
      node.referrerPolicy = "no-referrer";
      node.src = url.href;
    }
    // Both editors size the figure. Applying a second percentage to its image
    // would shrink it twice. Older descriptions can size the image directly.
    const sizedFigure = node.tagName === "IMG" && node.closest("figure")?.style.width;
    if (["FIGURE", "IMG"].includes(node.tagName) && /^\d{1,3}(?:\.\d+)?%$/.test(width) && (!sizedFigure || sizedFigure === "100%")) {
      node.style.width = Math.max(24, Math.min(100, parseFloat(width))) + "%";
    }
    if (/^\d{1,2}px$/.test(fontSize)) node.style.fontSize = Math.max(12, Math.min(36, parseInt(fontSize, 10))) + "px";
    if (/^rgba?\([\d.,%\s]+\)$/i.test(color)) node.style.color = color;
    if (/^(bold|[5-9]00)$/.test(fontWeight)) node.style.fontWeight = fontWeight;
    if (fontStyle === "italic") node.style.fontStyle = fontStyle;
    if (/^(underline|line-through)$/.test(textDecorationLine)) node.style.textDecorationLine = textDecorationLine;
    if (/^(center|right|left|justify)$/.test(textAlign)) node.style.textAlign = textAlign;
    if (node.tagName === "A") {
      if (!/^(https?:|mailto:|tel:|\/)/i.test(href)) node.removeAttribute("href");
      else {
        node.setAttribute("href", href);
        node.setAttribute("rel", "noopener noreferrer");
      }
    }
  });
  // Keep the editor's breaks without giving every spacer a full paragraph's margins.
  for (const block of template.content.querySelectorAll("p,div")) {
    if (!block.textContent.trim() && !block.querySelector("img,figure,table,hr,ul,ol")) block.className = "cs-text-break";
  }
  return template.innerHTML;
}

function stars(value) {
  const rating = Number(value || 0);
  return `<span class="cs-stars" aria-hidden="true">${Array.from({ length: 5 }, (_, index) => `<i class="${rating >= index + 0.5 ? "is-filled" : ""}">★</i>`).join("")}</span>`;
}

async function setImage(index, { animate = true } = {}) {
  if (!currentImages.length) return;
  currentImageIndex = (index + currentImages.length) % currentImages.length;
  const image = currentImages[currentImageIndex];
  const main = document.querySelector("[data-product-image]");
  const dialogImage = document.querySelector("[data-gallery-dialog-image]");
  const transitionId = ++imageTransitionId;
  document.querySelectorAll("[data-gallery-index]").forEach(button => {
    const active = Number(button.dataset.galleryIndex) === currentImageIndex;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
    if (active && animate) button.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  });

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const shouldTransition = animate && main.src && !reduceMotion;
  const shouldAnimate = shouldTransition && typeof main.animate === "function";
  const useCssTransition = shouldTransition && !shouldAnimate;
  const preload = new Image();
  const imageReady = new Promise(resolve => {
    preload.addEventListener("load", resolve, { once: true });
    preload.addEventListener("error", resolve, { once: true });
  });
  preload.src = image.url;

  // A variant can replace the gallery mid-fade. Finishing the old animation
  // would keep its last (nearly transparent) frame on the new photo.
  galleryAnimation?.cancel();
  galleryAnimation = null;
  main.classList.toggle("is-changing", useCssTransition);
  if (shouldAnimate) {
    galleryAnimation = main.animate([
      { opacity: 1, transform: "scale(1)", filter: "blur(0)" },
      { opacity: .12, transform: "scale(.975)", filter: "blur(3px)" },
    ], { duration: 150, easing: "cubic-bezier(.4, 0, 1, 1)", fill: "forwards" });
    await Promise.all([imageReady, galleryAnimation.finished.catch(() => {})]);
  } else if (useCssTransition) {
    await Promise.all([imageReady, new Promise(resolve => setTimeout(resolve, 150))]);
  } else {
    await imageReady;
  }
  if (transitionId !== imageTransitionId) return;

  main.src = image.url;
  main.alt = image.alt_text || currentProduct.name;
  dialogImage.src = image.url;
  dialogImage.alt = image.alt_text || currentProduct.name;
  if (shouldAnimate) {
    galleryAnimation.cancel();
    galleryAnimation = main.animate([
      { opacity: .12, transform: "scale(.975)", filter: "blur(3px)" },
      { opacity: 1, transform: "scale(1)", filter: "blur(0)" },
    ], { duration: 380, easing: "cubic-bezier(.2, .75, .25, 1)" });
  } else if (useCssTransition) {
    requestAnimationFrame(() => {
      if (transitionId === imageTransitionId) main.classList.remove("is-changing");
    });
  }
}

function renderGallery(product) {
  currentImages = product.images || [];
  const gallery = document.querySelector(".cs-product-gallery");
  const thumbs = document.querySelector("[data-product-thumbs]");
  const image = document.querySelector("[data-product-image]");
  const placeholder = document.querySelector("[data-product-image-placeholder]");
  const prev = document.querySelector("[data-gallery-prev]");
  const next = document.querySelector("[data-gallery-next]");
  if (!currentImages.length) {
    gallery.classList.add("has-no-images");
    thumbs.hidden = true;
    image.hidden = true;
    placeholder.hidden = false;
    placeholder.innerHTML = `${icon("package")}<strong>Imagine indisponibilă</strong>`;
    prev.hidden = true;
    next.hidden = true;
    document.querySelector("[data-product-zoom-label]").hidden = true;
    return;
  }
  gallery.classList.remove("has-no-images");
  thumbs.hidden = false;
  image.hidden = false;
  placeholder.hidden = true;
  thumbs.innerHTML = currentImages.map((item, index) => `<button type="button" data-gallery-index="${index}" aria-label="Imaginea ${index + 1}" aria-pressed="${index === 0}"><img src="${escapeHtml(item.url)}" alt="" width="90" height="90"></button>`).join("");
  thumbs.querySelectorAll("[data-gallery-index]").forEach(button => button.addEventListener("click", () => setImage(Number(button.dataset.galleryIndex))));
  prev.hidden = currentImages.length < 2;
  next.hidden = currentImages.length < 2;
  setImage(0, { animate: false });
}

function renderVariantPicker(base, config) {
  if (!base.variants?.length) return base;
  const requested = new URLSearchParams(location.search).get("optiune");
  const selection = base.variants.find(row => row.id === requested)
    || base.variants.find(row => selectVariant(base, row).inStock) || base.variants[0];
  renderVariantGroup(base, base.variants, selection, option => {
    currentProduct = selectVariant(base, option);
    renderGallery(currentProduct);
    renderSummary(currentProduct, config, true);
    const url = new URL(location.href);
    url.searchParams.set("optiune", currentProduct.variantId);
    history.replaceState(history.state, "", url);
  });
  return selectVariant(base, selection);
}

function renderVariantGroup(base, group, initial, onSelect) {
  const choices = group.map(option => selectVariant(base, option));
  let selected = choices[group.indexOf(initial)];
  const picker = document.createElement("section");
  picker.className = "cs-variant-picker";
  picker.setAttribute("aria-label", group[0].attribute);
  const pricesVary = new Set(choices.map(row => row.price)).size > 1;
  picker.innerHTML = `<button type="button" class="cs-variant-nav" aria-label="Opțiunile anterioare" hidden>${icon("chevron")}</button>
    <div class="cs-variant-list">${group.map((option, i) => {
      const row = choices[i];
      const thumb = option.image_url || option.image_ids?.length ? row.imageUrl : "";
      const color = /^#[0-9a-f]{6}$/i.test(option.color) ? option.color : "";
      return `<button type="button" class="cs-variant-option${thumb ? " has-image" : color ? " has-color" : ""}" data-choice="${i}">
        ${thumb ? `<img src="${escapeHtml(thumb)}" alt="" width="90" height="62">` : color ? `<span class="cs-option-swatch" style="background-color:${color}" aria-hidden="true"></span>` : ""}
        <span>${escapeHtml(option.value)}</span>
        ${!row.inStock ? '<small class="is-out">Stoc epuizat</small>' : pricesVary ? `<small>${escapeHtml(money(row.price, row.currency))}</small>` : ""}
        <i aria-hidden="true">${icon("check")}</i></button>`;
    }).join("")}</div>
    <button type="button" class="cs-variant-nav" aria-label="Opțiunile următoare" hidden>${icon("chevron")}</button>`;
  const groupName = document.createElement("h2");
  groupName.className = "cs-variant-name";
  groupName.textContent = group[0].attribute;
  document.querySelector(".cs-product-buy-row").before(groupName, picker);
  const buttons = [...picker.querySelectorAll("[data-choice]")];
  const list = picker.querySelector(".cs-variant-list");
  const [prev, next] = picker.querySelectorAll(".cs-variant-nav");
  const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
  const updateNav = () => {
    prev.disabled = list.scrollLeft <= 1;
    next.disabled = list.scrollLeft + list.clientWidth >= list.scrollWidth - 1;
  };
  const reveal = button => {
    const bounds = list.getBoundingClientRect();
    const card = button.getBoundingClientRect();
    const delta = Math.min(0, card.left - bounds.left - 5) || Math.max(0, card.right - bounds.right + 5);
    if (delta) list.scrollBy({ left: delta, behavior });
  };
  const phone = matchMedia("(max-width: 760px)");
  const layout = () => {
    // Reserve room for arrows only if all options cannot fit without them.
    const capacity = width => Math.max(1, Math.floor((width - 2) / 100));
    const overflow = !phone.matches && buttons.length > capacity(picker.clientWidth);
    prev.hidden = next.hidden = !overflow;
    list.style.setProperty("--option-columns", capacity(list.clientWidth));
    reveal(buttons[choices.indexOf(selected)]);
    updateNav();
  };
  const observer = new ResizeObserver(layout);
  observer.observe(picker);
  phone.addEventListener("change", layout);
  layout();
  list.addEventListener("scroll", updateNav, { passive: true });
  for (const [control, direction] of [[prev, -1], [next, 1]]) {
    control.onclick = () => list.scrollBy({ left: direction * list.clientWidth * .85, behavior });
  }
  const mark = () => {
    reveal(buttons[choices.indexOf(selected)]);
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(choices[index] === selected)));
  };
  buttons.forEach((button, index) => button.addEventListener("click", () => {
    if (choices[index] === selected) return;
    selected = choices[index];
    mark();
    onSelect(group[index]);
  }));
  mark();
}

function renderSummary(product, config, selectionOnly = false) {
  document.querySelector("[data-product-title]").textContent = product.name;
  document.querySelector("[data-product-subtitle]").textContent = product.short_description || product.categoryName || "Detalii din catalogul Cubis Shop";
  document.querySelector("[data-product-sku]").textContent = product.sku ? `SKU: ${product.sku}` : "";
  const brand = document.querySelector("[data-product-brand]");
  brand.replaceChildren();
  if (product.manufacturerName) {
    const manufacturer = product.manufacturer_id || product.manufacturer_slug || product.manufacturerName;
    const link = document.createElement("a");
    link.href = previewUrl("/magazin?manufacturer=" + encodeURIComponent(manufacturer));
    link.title = "Vezi toate produsele de la " + product.manufacturerName;
    link.textContent = "Producător: " + product.manufacturerName;
    link.insertAdjacentHTML("afterbegin", manufacturerLogo(product.manufacturer_id));
    brand.append(link);
  }
  const badge = document.querySelector("[data-product-badge]");
  const badgeText = productBadge(product);
  badge.textContent = badgeText;
  badge.hidden = !badgeText;

  const rating = document.querySelector("[data-product-rating]");
  const hasReviews = product.rating !== null && Number(product.reviewCount || 0) > 0;
  rating.hidden = !hasReviews;
  rating.innerHTML = hasReviews
    ? `${stars(product.rating)}<strong>${product.rating.toFixed(1)}</strong><a href="#reviews">${product.reviewCount} ${product.reviewCount === 1 ? "recenzie" : "recenzii"}</a>`
    : "";

  const price = escapeHtml(money(product.price, product.currency));
  const tax = config.tax?.vat_payer && config.tax?.prices_include_vat ? '<small>TVA inclus</small>' : "";
  document.querySelector("[data-product-price]").innerHTML = `<strong>${price}</strong>${product.oldPrice ? `<del>${escapeHtml(money(product.oldPrice, product.currency))}</del>` : ""}${tax}`;
  const stock = document.querySelector("[data-product-stock]");
  stock.classList.toggle("is-out", !product.inStock);
  stock.innerHTML = product.inStock
    ? `${icon("check")}<strong>În stoc</strong>${product.stockMode === "tracked" ? ` <small>${product.stockQuantity} ${product.stockQuantity === 1 ? "bucată disponibilă" : "bucăți disponibile"}</small>` : ""}`
    : "<strong>Stoc epuizat</strong>";
  bindPurchase(product, price);
  const garan = document.querySelector("[data-product-garan]");
  if (garan) {
    garan.innerHTML = garanMarkup(product);
    garan.hidden = !garan.childElementCount;
  }
  if (selectionOnly) return;
  const favorite = document.querySelector("[data-main-favorite]");
  const syncFavorite = () => {
    const active = commerce.favorites().includes(product.id);
    favorite.classList.toggle("is-active", active);
    favorite.setAttribute("aria-pressed", String(active));
    favorite.setAttribute("aria-label", active ? "Elimină din favorite" : "Adaugă la favorite");
    favorite.innerHTML = icon("heart");
  };
  favorite.addEventListener("click", () => { commerce.toggleFavorite(product.id); syncFavorite(); });
  commerce.addEventListener("change", syncFavorite);
  syncFavorite();

  const secureCard = `<svg class="cs-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M10 19H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v3H2"/>
    <path d="m18 12 4 1.5V17c0 2.3-1.6 4-4 5-2.4-1-4-2.7-4-5v-3.5Z"/>
  </svg>`;
  const benefits = [
    [icon("truck"), "Livrare în 24–48h"],
    [secureCard, "Plată card / ramburs"],
    [icon("rotate"), "Retur în 14 zile"],
    [icon("headset"), "Suport dedicat"],
  ];
  document.querySelector("[data-product-benefits]").innerHTML = benefits
    .map(([symbol, title]) => `<span role="listitem">${symbol}<b>${title}</b></span>`).join("");
}

// Product URLs can still serve HTML generated before the sticky bar was added.
function purchaseBar() {
  const existing = document.querySelector("[data-sticky-purchase]");
  if (existing) return existing;
  document.querySelector("[data-delivery-card]")?.remove();
  const oldStyle = document.querySelector('link[href="/cubis-storefront.css?v=20261012-product-modern-6"]');
  if (oldStyle) oldStyle.href = "/cubis-storefront.css?v=20261225-7";
  const bar = document.createElement("aside");
  bar.hidden = true;
  bar.className = "cs-sticky-purchase";
  bar.setAttribute("data-sticky-purchase", "");
  bar.setAttribute("aria-label", "Cumpărare rapidă");
  document.body.append(bar);
  return bar;
}

let endPurchaseBinding;
function bindPurchase(product, price) {
  endPurchaseBinding?.();
  const toolbar = document.querySelector(".cs-product-actions");
  const bar = purchaseBar();
  const stockLabel = product.inStock ? "În stoc" : "Stoc epuizat";
  const title = product.variantLabel ? `${product.name} · ${product.variantLabel}` : product.name;
  bar.innerHTML = `<div class="cs-sticky-item">
    <div class="cs-sticky-thumb" aria-hidden="true">${icon("package")}</div>
    <div class="cs-sticky-summary"><b>${escapeHtml(title)}</b><strong>${price}</strong><span class="${product.inStock ? "" : "is-out"}">${stockLabel}</span></div>
  </div>`;
  const thumbnail = product.imageUrl || product.images?.[0]?.url;
  if (thumbnail) {
    const image = new Image(64, 64);
    image.alt = "";
    image.onerror = () => image.remove();
    bar.querySelector(".cs-sticky-thumb").append(image);
    image.src = thumbnail;
  }
  bar.append(toolbar.querySelector(".cs-quantity").cloneNode(true), toolbar.querySelector("[data-main-add]").cloneNode(true));
  const controls = [toolbar, bar];
  const inputs = controls.map(host => host.querySelector("[data-quantity]"));
  const max = product.stockMode === "tracked" ? Math.max(1, Math.min(99, product.stockQuantity)) : 99;
  let amount = 1;
  let reset;
  function sync(value) {
    amount = Math.min(max, Math.max(1, Math.trunc(Number(value)) || 1));
    controls.forEach((host, i) => {
      inputs[i].value = String(amount);
      host.querySelector("[data-quantity-minus]").disabled = !product.inStock || amount <= 1;
      host.querySelector("[data-quantity-plus]").disabled = !product.inStock || amount >= max;
    });
  }
  function showAdded(added) {
    for (const host of controls) {
      const button = host.querySelector("[data-main-add]");
      button.classList.toggle("is-added", added);
      button.querySelector("strong").textContent = !product.inStock ? "Indisponibil" : added ? "Adăugat în coș" : "Adaugă în coș";
    }
  }
  controls.forEach((host, i) => {
    const input = inputs[i];
    input.disabled = !product.inStock;
    input.max = String(max);
    input.oninput = () => { if (input.value) sync(input.value); };
    input.onchange = () => sync(input.value);
    const minus = host.querySelector("[data-quantity-minus]");
    const plus = host.querySelector("[data-quantity-plus]");
    minus.innerHTML = icon("minus");
    plus.innerHTML = icon("plus");
    minus.onclick = () => sync(amount - 1);
    plus.onclick = () => sync(amount + 1);
    const add = host.querySelector("[data-main-add]");
    add.querySelector("[data-main-add-icon]").innerHTML = icon("cart");
    add.disabled = !product.inStock;
    add.onclick = () => {
      if (!product.inStock) return;
      if (product.cartId) commerce.add(product.cartId, amount);
      else commerce.add(product.id, amount);
      showAdded(true);
      clearTimeout(reset);
      reset = setTimeout(() => showAdded(false), 1800);
    };
  });
  sync(1);
  showAdded(false);
  const header = document.querySelector("[data-site-header]");
  const update = () => {
    const past = toolbar.getBoundingClientRect().bottom <= Math.max(0, header.getBoundingClientRect().bottom);
    bar.hidden = !past || !toolbar.getClientRects().length;
    document.body.classList.toggle("cs-buy-visible", !bar.hidden);
  };
  window.addEventListener("scroll", update, { passive: true });
  const observer = new ResizeObserver(update);
  observer.observe(header);
  observer.observe(toolbar);
  observer.observe(document.querySelector("[data-product-detail]"));
  endPurchaseBinding = () => {
    clearTimeout(reset);
    window.removeEventListener("scroll", update);
    observer.disconnect();
  };
}

function specsMarkup(product) {
  const specs = Array.isArray(product.specifications) ? product.specifications : [];
  if (!specs.length) return `<div class="cs-empty-state is-small">${icon("info")}<strong>Nu există specificații publicate.</strong><p>Poți cere detalii folosind pagina de contact.</p></div>`;
  const heading = label => /^\s*compatibilit[ăa][țţt]i\s*$/iu.test(label) ? "Compatibilitate" : label;
  const groups = new Map();
  specs.forEach(spec => {
    const name = heading(String(spec.group || "Specificații"));
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push({ label: heading(spec.label), value: spec.value });
  });
  return [...groups.entries()].map(([group, rows]) => `<div class="cs-spec-group"><h3>${escapeHtml(group)}</h3><dl>${rows.map(row => `<div><dt>${escapeHtml(row.label)}</dt><dd>${escapeHtml(row.value)}</dd></div>`).join("")}</dl></div>`).join("");
}

function compatibilityMarkup(product) {
  const values = [
    product.brandNames.length && ["Compatibilitate", product.brandNames.join(", ")],
    product.product_model && ["Model", product.product_model],
    product.product_identifier && ["Identificator", product.product_identifier],
    product.categoryName && ["Categorie", product.categoryName],
  ].filter(Boolean);
  return values.length
    ? `<div class="cs-compatibility-list">${values.map(([label, value]) => `<span>${icon("check")}<b>${escapeHtml(label)}</b><small>${escapeHtml(value)}</small></span>`).join("")}</div><p class="cs-panel-note">Verifică întotdeauna modelul și specificațiile dispozitivului înainte de comandă.</p>`
    : `<div class="cs-empty-state is-small">${icon("info")}<strong>Compatibilitatea nu este publicată pentru acest produs.</strong><p>Trimite-ne SKU-ul pentru verificare.</p><a href="/contact">Cere ajutor</a></div>`;
}

async function reviewsMarkup(product) {
  try {
    const response = await api("publicProductReviews", { auth: false, query: { id: product.apiId }, cache: "no-store" });
    const reviews = Array.isArray(response) ? response : Array.isArray(response?.reviews) ? response.reviews : [];
    document.querySelector("[data-product-review-count]").textContent = reviews.length ? `(${reviews.length})` : "";
    if (!reviews.length) return `<div class="cs-empty-state is-small">${icon("star")}<strong>Încă nu există recenzii publicate.</strong><p>Recenziile sunt validate prin numărul comenzii și adresa folosită la cumpărare.</p></div>`;
    return `<div class="cs-reviews-list">${reviews.map(review => `<article><div>${stars(review.rating)}<time>${escapeHtml(review.created_at || "")}</time></div><h3>${escapeHtml(review.customer_name || "Client verificat")}</h3><p>${escapeHtml(review.message || "")}</p>${review.verified_purchase ? `<b>${icon("check")} Achiziție verificată</b>` : ""}</article>`).join("")}</div>`;
  } catch {
    return `<div class="cs-empty-state is-small">${icon("info")}<strong>Recenziile nu sunt disponibile momentan.</strong><p>Restul datelor produsului rămân actualizate.</p></div>`;
  }
}

function productQuestionsMarkup(product) {
  const rows = Array.isArray(product.questions) ? product.questions : [];
  const entries = rows.filter(row => typeof row?.question === "string" && row.question.trim()
    && typeof row.answer === "string" && row.answer.trim());
  if (!entries.length) return "";
  return `<section class="cs-product-questions" aria-labelledby="product-questions-title">
    <h2 id="product-questions-title"><span>${icon("message")}</span>Întrebări și răspunsuri</h2>
    ${entries.map(({ question, answer }, index) => `<details${index === 0 ? " open" : ""}>
      <summary>${escapeHtml(question.trim())}<span aria-hidden="true">${icon("plus")}</span></summary>
      <p>${escapeHtml(answer.trim())}</p>
    </details>`).join("")}
  </section>`;
}

function descriptionMarkup(product) {
  const description = safeRichText(product.description_html || "") || `<p>${escapeHtml(product.short_description || "Descrierea detaliată nu este încă publicată.")}</p>`;
  const title = product.description_title?.trim();
  const heading = title && !/^descriere\s+produs$/i.test(title) ? `<h2>${escapeHtml(title)}</h2>` : "";
  return `<div class="cs-rich-text">${heading}${description}</div>`;
}

async function renderDelivery(product, config) {
  const panel = document.querySelector('[data-product-panel="delivery"]');
  const root = "https://cubisshop.ro/shop-api";
  const shipping = (config.shipping_methods || []).find(method => method.is_active !== false);
  const items = [
    ["delivery", "truck", "Livrare", shipping
      ? `${shipping.eta_label || "Termen confirmat la checkout"}; cost ${money(shipping.cost, product.currency)}.`
      : "Opțiunile sunt confirmate la checkout."],
    ["returns", "rotate", "Retur", "Eligibilitatea și costul returului sunt verificate conform politicii magazinului și datelor comenzii."],
    ["payment", "lock", "Plată", "Metodele active și sigure sunt afișate la checkout."],
  ];
  panel.innerHTML = `<div class="cs-delivery-details">${items.map(([key, glyph, title, fallback]) =>
    `<article><span aria-hidden="true">${icon(glyph)}</span><div><h3>${title}</h3><p data-guide="${key}">${escapeHtml(fallback)}</p></div></article>`
  ).join("")}</div>`;
  const details = panel.firstElementChild;
  try {
    const response = await fetch(root + "/delivery-api.php", {
      cache: "no-store", credentials: "omit", signal: globalThis.AbortSignal?.timeout?.(6000),
    });
    if (!response.ok) return;
    const data = await response.json();
    for (const [key] of items) {
      const text = details.querySelector(`[data-guide="${key}"]`);
      const card = text.closest("article");
      const title = data.titles?.[key];
      if (typeof title === "string" && title.trim()) card.querySelector("h3").textContent = title.trim();
      if (typeof data[key] === "string" && data[key].trim()) text.textContent = data[key].trim();
      const symbol = data.icons?.[key];
      const badge = card.querySelector("span");
      if (symbol?.key === "none") {
        badge.remove();
      } else if (typeof symbol?.file === "string" && /^[a-f0-9]{32}\.(svg|png|webp)$/.test(symbol.file)) {
        const image = new Image();
        image.alt = "";
        image.className = "cs-icon";
        image.onload = () => badge.replaceChildren(image);
        image.src = root + "/uploads/delivery/" + symbol.file;
      }
    }
  } catch {
    // The automatic texts remain usable when the settings service is unavailable.
  }
}

async function renderPanels(product, config) {
  document.querySelector(".cs-product-questions")?.remove();
  document.querySelector("[data-product-info]").insertAdjacentHTML("afterend", productQuestionsMarkup(product));
  void renderDelivery(product, config);
  document.querySelector('[data-product-panel="description"]').innerHTML = descriptionMarkup(product);
  document.querySelector('[data-product-panel="specifications"]').innerHTML = specsMarkup(product);
  document.querySelector('[data-product-panel="compatibility"]').innerHTML = compatibilityMarkup(product);
  document.querySelector('[data-product-panel="reviews"]').innerHTML = `<div class="cs-panel-loading">Se încarcă recenziile…</div>`;
  document.querySelector('[data-product-panel="reviews"]').innerHTML = await reviewsMarkup(product);
}

function bindTabs() {
  const tabs = [...document.querySelectorAll("[data-product-tab]")];
  const rail = document.querySelector("[data-product-tabs]");
  const back = document.querySelector("[data-product-tabs-back]");
  const more = document.querySelector("[data-product-tabs-more]");
  const stack = document.querySelector(".cs-product-panels");
  const panels = tabs.map(tab => stack.querySelector(`[data-product-panel="${tab.dataset.productTab}"]`));
  const symbols = { description: "document", specifications: "specs", compatibility: "puzzle", reviews: "star", delivery: "truck" };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const behavior = () => reduced.matches ? "instant" : "smooth";
  let active = 0;
  let heightMotion;
  let exitMotion;

  function updateArrows() {
    back.disabled = rail.scrollLeft <= 1;
    more.disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 1;
  }
  function positionTab(animate) {
    const tab = tabs[active];
    rail.classList.toggle("is-sliding", animate);
    rail.style.setProperty("--tab-left", tab.offsetLeft + "px");
    rail.style.setProperty("--tab-width", tab.offsetWidth + "px");
    if (rail.scrollWidth > rail.clientWidth) {
      const left = Math.min(tab.offsetLeft, Math.max(rail.scrollLeft, tab.offsetLeft + tab.offsetWidth - rail.clientWidth));
      rail.scrollTo({ left, behavior: animate ? behavior() : "instant" });
    }
  }
  syncProductTabs = () => {
    if (!rail.clientWidth) return;
    const overflow = rail.scrollWidth > rail.parentElement.clientWidth + 1;
    back.hidden = more.hidden = !overflow;
    positionTab(false);
    updateArrows();
  };

  function showTab(index) {
    if (index === active) {
      positionTab(true);
      return;
    }
    const previous = panels[active];
    const next = panels[index];
    const startHeight = stack.getBoundingClientRect().height;
    const shift = index > active ? 16 : -16;
    heightMotion?.finish();
    // A quick second tap can reverse a panel while it is still fading out.
    if (exitMotion) exitMotion.onfinish = null;
    for (const panel of panels) {
      panel.getAnimations?.().forEach(motion => motion.finish());
      panel.hidden = panel !== next;
      panel.inert = panel !== next;
      panel.classList.remove("is-leaving");
    }
    active = index;
    tabs.forEach((tab, i) => {
      tab.setAttribute("aria-selected", String(i === active));
      tab.tabIndex = i === active ? 0 : -1;
    });
    positionTab(true);
    if (reduced.matches || !stack.animate || !startHeight) return;

    const endHeight = stack.getBoundingClientRect().height;
    const ease = "cubic-bezier(.22,.75,.22,1)";
    previous.classList.add("is-leaving");
    previous.hidden = false;
    exitMotion = previous.animate([
      { opacity: 1, transform: "translateX(0)" },
      { opacity: 0, transform: `translateX(${-shift / 2}px)` },
    ], { duration: 125, easing: "ease-out" });
    exitMotion.onfinish = () => {
      previous.hidden = true;
      previous.classList.remove("is-leaving");
    };
    next.animate([
      { opacity: 0, transform: `translate3d(${shift}px,3px,0)` },
      { opacity: 1, transform: "translate3d(0,0,0)" },
    ], { duration: 310, delay: 75, fill: "backwards", easing: ease });
    heightMotion = stack.animate(
      [{ height: startHeight + "px" }, { height: endHeight + "px" }],
      { duration: 370, easing: ease }
    );
  }

  tabs.forEach((tab, index) => {
    const name = tab.dataset.productTab;
    const panel = panels[index];
    tab.insertAdjacentHTML("afterbegin", icon(symbols[name]));
    tab.id = "product-tab-" + name;
    panel.id = "product-panel-" + name;
    tab.setAttribute("aria-controls", panel.id);
    panel.setAttribute("aria-labelledby", tab.id);
    panel.tabIndex = 0;
    tab.tabIndex = index === active ? 0 : -1;
    tab.addEventListener("click", () => showTab(index));
    tab.addEventListener("keydown", event => {
      const keys = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 };
      if (!Object.hasOwn(keys, event.key)) return;
      event.preventDefault();
      showTab(keys[event.key]);
      tabs[active].focus({ preventScroll: true });
    });
  });
  document.querySelector("[data-product-rating]").addEventListener("click", event => {
    if (!event.target.closest('a[href="#reviews"]')) return;
    event.preventDefault();
    showTab(tabs.findIndex(tab => tab.dataset.productTab === "reviews"));
    tabs[active].focus({ preventScroll: true });
    rail.parentElement.scrollIntoView({ behavior: behavior(), block: "start" });
  });
  back.innerHTML = more.innerHTML = icon("chevron");
  back.addEventListener("click", () => rail.scrollBy({ left: -rail.clientWidth, behavior: behavior() }));
  more.addEventListener("click", () => rail.scrollBy({ left: rail.clientWidth, behavior: behavior() }));
  rail.addEventListener("scroll", updateArrows, { passive: true });
  const observer = new ResizeObserver(syncProductTabs);
  tabs.forEach(tab => observer.observe(tab));
  observer.observe(rail);
  document.fonts.ready.then(syncProductTabs);
}

function bindControls() {
  const previous = document.querySelector("[data-gallery-prev]");
  const next = document.querySelector("[data-gallery-next]");
  const zoomLabel = document.querySelector("[data-product-zoom-label]");
  previous.innerHTML = icon("chevron");
  next.innerHTML = icon("chevron");
  zoomLabel.innerHTML = `${icon("zoom")}<span>Mărește</span>`;
  previous.addEventListener("click", () => setImage(currentImageIndex - 1));
  next.addEventListener("click", () => setImage(currentImageIndex + 1));
  const dialog = document.querySelector("[data-gallery-dialog]");
  const open = () => { if (currentImages.length) dialog.showModal(); };
  document.querySelector("[data-product-zoom]").addEventListener("click", open);
  document.querySelector("[data-product-zoom-label]").addEventListener("click", open);
  document.querySelector("[data-gallery-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
}

function renderProductBreadcrumbs(product, categories) {
  const nav = document.querySelector("[data-product-breadcrumb]");
  const existing = document.head.querySelector("script[data-gt-breadcrumb-schema]");
  // Keep the generated trail if the catalog is temporarily unavailable.
  if (!categories?.length && existing && nav.childElementCount > 1) return;
  const trail = productTrail(product, categories);
  nav.innerHTML = breadcrumbMarkup(trail, escapeHtml, previewUrl);
  const script = existing || document.createElement("script");
  script.type = "application/ld+json";
  script.setAttribute("data-gt-breadcrumb-schema", "");
  script.textContent = JSON.stringify(breadcrumbSchema(trail, "https://cubisshop.ro"));
  if (!existing) document.head.append(script);
}

function updateMetadata(product) {
  // Keep the server-rendered canonical URL and offer summary after hydration.
  if (document.getElementById("cubis-product-schema")) return;
  const title = product.meta_title || `${product.name} | Cubis Shop`;
  const description = product.meta_description || product.short_description || `Detalii pentru ${product.name}.`;
  document.title = title;
  document.querySelector('meta[name="description"]').content = description;
  const canonical = `https://cubisshop.ro${productRoute(product)}`;
  document.querySelector('link[rel="canonical"]').href = canonical;
  const script = document.createElement("script");
  script.type = "application/ld+json";
  script.textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku || undefined,
    image: product.images.map(image => image.url),
    description,
    offers: {
      "@type": "Offer",
      priceCurrency: product.currency,
      price: product.price,
      availability: product.inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: canonical,
    },
  });
  document.head.append(script);
}

function bindRelatedCarousel(section) {
  if (section.dataset.carouselBound === "true") return;
  const rail = section.querySelector("[data-related-grid]");
  const controls = section.querySelector(".cs-carousel-controls");
  const previous = section.querySelector("[data-related-carousel-prev]");
  const next = section.querySelector("[data-related-carousel-next]");
  const count = section.querySelector("[data-related-carousel-count]");
  const progress = section.querySelector("[data-related-carousel-progress]");
  const cards = [...rail.querySelectorAll(":scope > .cs-product-card")];
  const cardCount = cards.length;
  section.dataset.carouselBound = "true";
  section.dataset.relatedCount = String(cardCount);
  // One recommendation gets the full row. Two always fit side by side.
  if (cardCount <= 2) {
    rail.removeAttribute("tabindex");
    controls.hidden = true;
    return;
  }
  previous.innerHTML = icon("chevron");
  next.innerHTML = icon("chevron");
  const clones = cards.map(card => {
    const clone = card.cloneNode(true);
    clone.classList.add("is-carousel-clone");
    clone.setAttribute("aria-hidden", "true");
    // Keep links and actions clickable across the loop, with one tab stop per original control.
    clone.querySelectorAll("a, button, input, select, textarea, [tabindex]").forEach(control => control.setAttribute("tabindex", "-1"));
    rail.append(clone);
    return clone;
  });

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const paused = new Set(["offscreen"]);
  let autoTimer = 0;
  let wheelTimer = 0;
  let normalizeTimer = 0;
  let shownIndex = -1;
  let animationFrame = 0;
  let animationVersion = 0;
  const gap = () => parseFloat(getComputedStyle(rail).gap || 0);
  const step = () => cards[0]?.getBoundingClientRect().width + gap() || rail.clientWidth;
  const cycleWidth = () => cardCount * step();
  const logicalIndex = () => {
    const unit = step();
    return unit ? ((Math.round(rail.scrollLeft / unit) % cardCount) + cardCount) % cardCount : 0;
  };
  const hasOverflow = () => cardCount * step() - gap() > rail.clientWidth + 2;
  const update = () => {
    const index = logicalIndex();
    if (shownIndex === index) return;
    shownIndex = index;
    count.textContent = `${String(index + 1).padStart(2, "0")} / ${String(cardCount).padStart(2, "0")}`;
    progress.style.transform = `scaleX(${(index + 1) / cardCount})`;
  };
  const measure = () => {
    const overflowing = hasOverflow();
    controls.hidden = !overflowing;
    rail.tabIndex = overflowing ? 0 : -1;
    clones.forEach(card => { card.hidden = !overflowing; });
    update();
  };
  const normalizeLoop = () => {
    const cycle = cycleWidth();
    if (cycle && rail.scrollLeft >= cycle - 1) rail.scrollLeft = Math.max(0, rail.scrollLeft - cycle);
    update();
  };
  const stopAnimation = () => {
    animationVersion += 1;
    animationFrame = 0;
    rail.classList.remove("is-carousel-animating");
  };
  const animateTo = (target, duration) => {
    stopAnimation();
    const version = animationVersion;
    const start = rail.scrollLeft;
    const distance = target - start;
    if (!distance || reducedMotion.matches) {
      rail.scrollLeft = target;
      update();
      return Promise.resolve(true);
    }
    const startedAt = performance.now();
    rail.classList.add("is-carousel-animating");
    return new Promise(resolve => {
      const frame = now => {
        if (version !== animationVersion) return resolve(false);
        const elapsed = Math.min(1, (now - startedAt) / duration);
        rail.scrollLeft = start + distance * (1 - (1 - elapsed) ** 3);
        if (elapsed < 1) animationFrame = requestAnimationFrame(frame);
        else {
          animationFrame = 0;
          rail.classList.remove("is-carousel-animating");
          resolve(true);
        }
      };
      animationFrame = requestAnimationFrame(frame);
    });
  };
  const move = async (direction, duration = 580) => {
    if (!hasOverflow()) return;
    const unit = step();
    const cycle = cycleWidth();
    let rawIndex = Math.round(rail.scrollLeft / unit);
    if (direction < 0 && rawIndex <= 0) {
      rail.scrollLeft = cycle;
      rawIndex = cardCount;
    } else if (rawIndex >= cardCount) {
      rail.scrollLeft %= cycle;
      rawIndex = Math.round(rail.scrollLeft / unit);
    }
    if (await animateTo((rawIndex + direction) * unit, duration)) normalizeLoop();
  };
  const schedule = (delay = 4600) => {
    clearTimeout(autoTimer);
    if (reducedMotion.matches || paused.size || document.hidden || !hasOverflow()) return;
    autoTimer = setTimeout(async () => {
      if (paused.size || document.hidden) return;
      await move(1);
      schedule();
    }, delay);
  };
  const pause = reason => {
    paused.add(reason);
    clearTimeout(autoTimer);
    if (reason !== "visibility") stopAnimation();
  };
  const resume = (reason, delay) => {
    paused.delete(reason);
    if (!paused.size) schedule(delay);
  };
  const manualMove = direction => {
    pause("manual");
    void move(direction, 450).finally(() => resume("manual"));
  };
  previous.addEventListener("click", () => manualMove(-1));
  next.addEventListener("click", () => manualMove(1));
  rail.addEventListener("scroll", () => {
    update();
    clearTimeout(normalizeTimer);
    normalizeTimer = setTimeout(normalizeLoop, 150);
  }, { passive: true });
  rail.addEventListener("keydown", event => {
    if (event.target !== rail || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    manualMove(event.key === "ArrowRight" ? 1 : -1);
  });
  rail.addEventListener("touchstart", () => pause("touch"), { passive: true });
  rail.addEventListener("touchend", () => resume("touch"), { passive: true });
  section.addEventListener("pointerenter", event => { if (event.pointerType === "mouse") pause("hover"); });
  section.addEventListener("pointerleave", event => { if (event.pointerType === "mouse") resume("hover"); });
  section.addEventListener("focusin", () => pause("focus"));
  section.addEventListener("focusout", event => {
    if (!section.contains(event.relatedTarget)) resume("focus");
  });
  rail.addEventListener("wheel", () => {
    pause("wheel");
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => resume("wheel"), 1400);
  }, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause("visibility");
    else resume("visibility", 1000);
  });
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) pause("motion");
    else resume("motion", 1000);
  });
  new ResizeObserver(() => {
    measure();
    schedule();
  }).observe(rail);
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) pause("offscreen");
    else {
      paused.delete("offscreen");
      schedule(1000);
    }
  }).observe(rail);
  measure();
}

function relatedProducts(product, allProducts) {
  return allProducts.filter(candidate => {
    if (candidate.id === product.id) return false;
    if (product.category_id && candidate.category_id) return String(product.category_id) === String(candidate.category_id);
    return !!product.categorySlug && candidate.categorySlug === product.categorySlug;
  }).slice(0, 6);
}

async function renderRelated(product, allProducts) {
  const rows = relatedProducts(product, allProducts);
  const section = document.querySelector("[data-related-section]");
  section.hidden = rows.length === 0;
  if (rows.length) {
    const categoryLink = section.querySelector(".cs-related-heading a");
    categoryLink.querySelector("span").innerHTML = icon("arrow");
    categoryLink.href = previewUrl("/magazin?category=" + encodeURIComponent(product.category_id || product.categorySlug));
    document.querySelector("[data-related-grid]").innerHTML = rows.map(item => productCard(item)).join("");
    commerce.registerProducts(rows);
    bindRelatedCarousel(section);
  }
}

function initializeNewsletter() {
  document.querySelectorAll(".cs-newsletter [data-icon]").forEach(node => { node.innerHTML = icon(node.dataset.icon); });
  bindNewsletter({ previewDemo: PREVIEW_DEMO });
}

async function loadProduct() {
  const loading = document.querySelector("[data-product-loading]");
  const error = document.querySelector("[data-product-error]");
  const detail = document.querySelector("[data-product-detail]");
  const serverPage = document.body.hasAttribute("data-server-rendered");
  loading.hidden = serverPage;
  error.hidden = true;
  detail.hidden = !serverPage;
  try {
    const identifier = productIdentifier();
    const [catalog, filters] = await Promise.all([data.catalog(), data.filters().catch(() => null)]);
    const fallback = identifier ? catalog.find(product => product.slug === identifier || product.apiId === identifier) : catalog[0];
    const product = identifier ? await data.product(identifier).catch(() => fallback) : fallback;
    if (!product?.id) throw new Error("Catalogul nu conține momentan un produs public care poate fi afișat.");
    currentProduct = product;
    renderProductBreadcrumbs(product, filters?.categories);
    const rights = document.querySelector(".cs-rights-links");
    if (rights && !PREVIEW_DEMO) {
      rights.hidden = true;
      readCompliance("https://cubisshop.ro/shop-api", null, product.apiId).then(result => {
        if (currentProduct.apiId !== product.apiId) return;
        complianceDefaults = result.defaults || {};
        const notice = rights.querySelector("[data-legal-notice]");
        if (notice) notice.hidden = result.showLegalNotice === false;
        rights.hidden = false;
      });
    }
    currentConfig = await data.config().catch(() => ({ payments: {}, shipping_methods: [] }));
    commerce.registerProducts([product]);
    currentProduct = renderVariantPicker(product, currentConfig);
    renderGallery(currentProduct);
    renderSummary(currentProduct, currentConfig);
    await renderPanels(product, currentConfig);
    await renderRelated(product, catalog);
    updateMetadata(product);
    currentView("view_item", [{ product: currentProduct, quantity: 1 }]);
    document.querySelector("[data-product-info]").hidden = false;
    document.querySelector("[data-server-details]")?.remove();
    document.body.removeAttribute("data-server-rendered");
    loading.hidden = true;
    detail.hidden = false;
    requestAnimationFrame(syncProductTabs);
  } catch (failure) {
    loading.hidden = true;
    error.hidden = false;
    document.querySelector("[data-product-error-title]").textContent = serverPage
      ? "Opțiunile de cumpărare nu s-au încărcat" : "Produsul nu poate fi afișat";
    document.querySelector("[data-product-error-message]").textContent = serverPage
      ? "Poți citi detaliile produsului mai jos. Reîncearcă pentru a-l adăuga în coș."
      : failure?.message || "Produsul nu a putut fi încărcat.";
  }
}

bindGuarantees(() => ({ product: withDefaults(currentProduct, complianceDefaults), company: currentConfig?.company }));
bindTabs();
bindControls();
initializeNewsletter();
document.querySelector("[data-product-retry]").addEventListener("click", loadProduct);
await Promise.allSettled([shellPromise, loadProduct()]);
