import { activeShippingMethods, shippingAmount } from "./cubis-shipping.mjs";
import { catalogApi, checkoutApi, customerApi, migrateHistoricalStorage, STORAGE_KEYS } from "./cubis-commerce-api.mjs?v=20261226-wallets";
import { mountStripeWallet, wallets } from "./cubis-wallets.mjs?v=20261226-wallets";
import { guestPaymentPreference, rememberGuestPayment } from "./cubis-cookie-consent.mjs?v=20261226-wallets";
import { commerce, cartProductId, cartSelection, escapeHtml, icon, initShell, money, normalizeProduct, productRoute, renderShippingProgress, safeUrl } from "./cubis-storefront.mjs?v=20261225-8";

import { bindGuarantees, garanMarkup } from "./cubis-guarantees.mjs?v=20261225-8";
import { checkoutEvent, currentView, measure, recordPurchase } from "./cubis-analytics.mjs";

migrateHistoricalStorage();

const form = document.querySelector("[data-checkout-form]");
const localPreview = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
const elements = {
  loading: document.querySelector("[data-checkout-loading]"),
  empty: document.querySelector("[data-checkout-empty]"),
  products: document.querySelector("[data-checkout-products]"),
  shippingMethods: document.querySelector("[data-shipping-methods]"),
  shippingProgress: form.querySelectorAll("[data-checkout-progress]"),
  paymentMethods: document.querySelector("[data-payment-methods]"),
  paymentNote: document.querySelector("[data-payment-note]"),
  walletHosts: [...form.querySelectorAll("[data-wallet]")],
  savedAddresses: document.querySelector("[data-saved-addresses]"),
  accountNote: document.querySelector("[data-checkout-account-note]"),
  subtotal: document.querySelector("[data-checkout-subtotal]"),
  discountRow: document.querySelector("[data-checkout-discount-row]"),
  discount: document.querySelector("[data-checkout-discount]"),
  promotion: document.querySelector("[data-checkout-promotion]"),
  shipping: document.querySelector("[data-checkout-shipping]"),
  total: document.querySelector("[data-checkout-total]"),
  couponInput: document.querySelector("#checkout-coupon"),
  couponApply: document.querySelector("[data-coupon-apply]"),
  couponStatus: document.querySelector("[data-coupon-status]"),
  error: document.querySelector("[data-checkout-error]"),
  submitButtons: form.querySelectorAll("[data-checkout-submit]"),
  bottomTotal: form.querySelector("[data-bottom-total]"),
  toast: document.querySelector("[data-checkout-toast]"),
};

const state = {
  cart: commerce.cart(),
  submitting: false,
  availableWallets: new Set(),
  paymentChoices: [],
  applePayInterrupted: false,
  lastMethod: guestPaymentPreference(),
  manualMethod: "",
  amountMinor: 0,
  rows: [],
  config: null,
  quote: null,
  coupon: "",
  addresses: [],
  toastTimer: 0,
};

document.querySelector("[data-checkout-hero-lock]").innerHTML = icon("lock");
document.querySelector("[data-checkout-empty-icon]").innerHTML = icon("cart");
document.querySelector("[data-progress-icon]").innerHTML = icon("check");
document.querySelectorAll("[data-section-icon]").forEach(host => { host.innerHTML = icon(host.dataset.sectionIcon); });
document.querySelectorAll("[data-input-icon]").forEach(host => { host.innerHTML = icon(host.dataset.inputIcon); });
document.querySelectorAll("[data-inline-icon]").forEach(host => { host.innerHTML = icon(host.dataset.inlineIcon); });
document.querySelectorAll("[data-assurance-icon]").forEach(host => { host.innerHTML = icon(host.dataset.assuranceIcon); });
elements.submitButtons.forEach(button => { button.querySelector("[data-submit-arrow]").innerHTML = icon("arrow"); });

function showToast(message) {
  clearTimeout(state.toastTimer);
  elements.toast.textContent = message;
  elements.toast.hidden = false;
  state.toastTimer = window.setTimeout(() => { elements.toast.hidden = true; }, 3200);
}

function cartQuantity() {
  return state.rows.reduce((sum, row) => sum + row.quantity, 0);
}

function orderItems() {
  return state.rows.filter(row => row.product?.apiId).map(row => ({
    product_id: row.product.apiId,
    variant_id: row.product.variantId || null,
    quantity: row.quantity,
  }));
}

function localSubtotal() {
  return state.rows.reduce((sum, row) => sum + Number(row.product?.price || 0) * row.quantity, 0);
}

function currentShipping() {
  const selected = elements.shippingMethods.querySelector("input:checked");
  return selected ? activeShippingMethods(state.config).find(method => String(method.id) === selected.value) : null;
}

function displayShipping(method, index) {
  const unsafeCopy = /\b(?:test|fictiv|diagnostic|g[- ]?trots)\b/i.test(`${method?.name || ""} ${method?.description || ""}`);
  return {
    name: unsafeCopy ? (index === 0 ? "Livrare rapidă" : `Metodă de livrare ${index + 1}`) : String(method?.name || "Livrare prin curier"),
    description: unsafeCopy ? "Curier la adresa indicată" : String(method?.description || method?.eta_label || "Livrare la adresa indicată"),
  };
}

function displayPromotionTitle(value) {
  const title = String(value || "").trim();
  if (!title || /\b(?:test|fictiv|diagnostic|g[- ]?trots)\b/i.test(title)) return "Reducere aplicată";
  return title;
}

function renderProducts() {
  elements.products.innerHTML = state.rows.map(({ id, quantity, product }) => {
    if (!product) return `<article class="cs-checkout-product is-unavailable">
      <span class="cs-checkout-product__image">${icon("info")}<b>${quantity}</b></span>
      <div class="cs-checkout-product__copy"><strong>Produs indisponibil</strong><small>Revino în coș pentru a-l elimina</small></div><strong>—</strong>
    </article>`;
    const image = product.imageUrl
      ? `<img src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.name)}" width="132" height="132" loading="eager" decoding="async">`
      : icon("package");
    return `<article class="cs-checkout-product">
      <a class="cs-checkout-product__image" href="${escapeHtml(productRoute(product))}">${image}<b>${quantity}</b></a>
      <div class="cs-checkout-product__copy">
        <strong>${escapeHtml(product.baseName || product.name)}</strong>
        ${product.variantLabel ? `<small class="cs-checkout-variant">${escapeHtml(product.variantLabel)}</small>` : ""}
        ${product.sku ? `<small>SKU: ${escapeHtml(product.sku)}</small>` : ""}
      </div>
      <strong>${money(product.price * quantity, product.currency)}</strong>
      ${garanMarkup(product)}
    </article>`;
  }).join("");
}

function renderShippingMethods() {
  const methods = activeShippingMethods(state.config);
  if (!methods.length) {
    elements.shippingMethods.innerHTML = `<div class="cs-checkout-choice-error">${icon("info")} Nu există momentan o metodă de livrare activă.</div>`;
    return;
  }
  elements.shippingMethods.innerHTML = methods.map((method, index) => {
    const copy = displayShipping(method, index);
    const url = method.icon_url && safeUrl(method.icon_url);
    const symbol = url ? `<img src="${escapeHtml(url)}" alt="" width="48" height="48">` : icon("truck");
    const detail = [copy.description, method.eta_label].filter((value, position, list) => value && list.indexOf(value) === position).join(" · ");
    return `<label class="cs-checkout-choice${methods.length === 1 ? " is-single" : ""}">
      <input type="radio" name="shipping_method_id" value="${escapeHtml(method.id)}" ${index === 0 ? "checked" : ""} required>
      <span class="cs-checkout-choice__box"><i class="cs-checkout-choice__icon${method.icon_background === "white" ? " is-white" : ""}" aria-hidden="true">${symbol}</i><span class="cs-checkout-choice__copy"><strong>${escapeHtml(copy.name)}</strong><small>${escapeHtml(detail)}</small></span><b class="cs-checkout-choice__price"></b></span>
      <i class="cs-checkout-choice__check">${icon("check")}</i>
    </label>`;
  }).join("");
}

elements.shippingMethods.addEventListener("error", event => {
  if (event.target.matches(".cs-checkout-choice__icon img")) event.target.parentElement.innerHTML = icon("truck");
}, true);

function selectedMethod() {
  return elements.paymentMethods.querySelector("input:checked")?.value || "";
}

function renderPaymentMethods() {
  const previous = selectedMethod();
  const payments = state.config?.payments || {};
  const choices = [];
  if (payments.card_enabled) choices.push({
    value: "card", name: String(payments.card_label || "").trim() || "Card online",
    detail: "Plată rapidă și securizată",
    symbol: '<img src="/assets/cubis-card-online.svg" width="52" height="36" alt="">',
  });
  if (payments.cash_on_delivery_enabled) choices.push({
    value: "cash_on_delivery", name: String(payments.cash_on_delivery_label || "").trim() || "Ramburs la curier",
    detail: "Plătești când primești coletul",
    symbol: '<img src="/assets/cubis-cash-on-delivery.svg" width="52" height="36" alt="">',
  });
  choices.push(...wallets.filter(wallet => state.availableWallets.has(wallet.value)));
  const order = Array.isArray(payments.method_order) ? payments.method_order : [];
  const position = choice => order.includes(choice.value) ? order.indexOf(choice.value) : order.length;
  choices.sort((a, b) => position(a) - position(b));
  state.paymentChoices = choices;
  if (!choices.length) {
    elements.paymentMethods.innerHTML = `<div class="cs-checkout-choice-error">${icon("info")} Nu există momentan o metodă de plată activă.</div>`;
    updateSubmitButton();
    return;
  }
  // Stripe can finish eligibility checks after a customer has made a choice.
  // Never replace a manual selection when another wallet becomes available.
  const preferred = state.submitting ? previous : state.manualMethod || state.lastMethod || payments.first_order_method;
  const selected = state.applePayInterrupted ? ""
    : choices.some(choice => choice.value === preferred) ? preferred : choices[0].value;
  elements.paymentMethods.innerHTML = choices.map((choice, index) => `<label class="cs-checkout-choice${choices.length % 2 && index === choices.length - 1 ? " is-single" : ""}">
    <input type="radio" name="payment_method" value="${choice.value}" ${choice.value === selected ? "checked" : ""} required>
    <span class="cs-checkout-choice__box">
      <i class="cs-payment-icon" data-method="${choice.value}" aria-hidden="true">${choice.symbol}</i>
      <span class="cs-checkout-choice__copy"><strong>${escapeHtml(choice.name)}</strong><small>${choice.detail}</small></span>
    </span>
    <i class="cs-checkout-choice__check">${icon("check")}</i>
  </label>`).join("");
  updateSubmitButton();
}

function renderTotals() {
  const subtotal = Number(state.quote?.subtotal ?? localSubtotal());
  const discount = Math.max(0, Number(state.quote?.discount_total || 0));
  const method = currentShipping();
  const delivery = shippingAmount(method, subtotal) ?? 0;
  const total = Math.max(0, subtotal - discount) + delivery;
  state.amountMinor = method ? Math.round(total * 100) : 0;
  const formatDelivery = cost => cost > 0 ? money(cost) : "Gratuit";
  const methods = activeShippingMethods(state.config);
  elements.shippingMethods.querySelectorAll(".cs-checkout-choice__price").forEach((price, index) => {
    price.textContent = formatDelivery(shippingAmount(methods[index], subtotal));
  });
  elements.subtotal.textContent = money(subtotal);
  elements.discountRow.hidden = discount <= 0;
  elements.discount.textContent = `−${money(discount)}`;
  elements.promotion.textContent = state.quote?.promotion_title ? displayPromotionTitle(state.quote.promotion_title) : "";
  elements.shipping.textContent = method ? formatDelivery(delivery) : "—";
  elements.total.textContent = money(total);
  elements.bottomTotal.textContent = elements.total.textContent;
  const summary = {
    methods: method ? [method] : [], subtotal, discount, delivery: method ? delivery : null, total,
  };
  const showProgress = delivery > 0 && state.rows.every(row => row.product);
  for (const host of elements.shippingProgress) {
    renderShippingProgress(host, { ...summary, canCheckout: showProgress });
  }
  document.dispatchEvent(new CustomEvent("cubis:checkout-totals", { detail: summary }));
}

function applePayNotice(reason) {
  const panel = document.createElement("section");
  panel.className = "cs-wallet__unavailable";
  panel.innerHTML = `
    <div class="cs-wallet__explanation" role="status">
      <div class="cs-wallet__title">
        <img src="/assets/apple-pay-mark.svg" width="46" height="30" alt="">
        <span>Apple Pay nu este disponibil</span>
      </div>
      <p></p>
    </div>
    <details class="cs-wallet__picker" hidden>
      <summary>${icon("card")}<span>Alege altă metodă de plată</span>${icon("chevron")}</summary>
      <div data-wallet-alternatives></div>
    </details>`;
  panel.querySelector("p").textContent = reason;
  const picker = panel.querySelector("details");
  picker.addEventListener("toggle", () => {
    if (picker.open) picker.scrollIntoView({ block: "nearest" });
  });
  picker.addEventListener("click", switchPayment);
  return panel;
}

// Use the original radio so both checkout summaries and the order stay in sync.
function switchPayment(event) {
  const button = event.target.closest("[data-switch-payment]");
  if (!button || state.submitting || elements.couponApply.disabled) return;
  const input = elements.paymentMethods.querySelector(`input[value="${button.dataset.switchPayment}"]`);
  if (!input) return;
  const summary = button.closest(".cs-checkout-summary, .cs-checkout-bottom");
  input.click();
  const target = summary.querySelector("[data-checkout-submit]:not([hidden]), [data-wallet]:not([inert])");
  if (!target) return;
  if (target.matches("[data-wallet]")) target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "nearest" });
}

function updatePaymentPicker(host) {
  const list = host.querySelector("[data-wallet-alternatives]");
  if (!list) return;
  const picker = list.closest("details");
  if (host.inert) {
    picker.open = false;
    return;
  }
  const choices = state.paymentChoices.filter(choice => choice.value !== "apple_pay");
  picker.hidden = !choices.length;
  if (picker.hidden) picker.open = false;
  list.innerHTML = choices.map(choice => `
    <button type="button" data-switch-payment="${choice.value}">
      <i data-method="${choice.value}" aria-hidden="true">${choice.symbol}</i>
      <span>${escapeHtml(choice.name)}</span>${icon("arrow")}
    </button>`).join("");
}

function updateApplePayInterruption(button) {
  let notice = button.parentElement.querySelector(":scope > .cs-wallet__unavailable");
  if (!state.applePayInterrupted) {
    notice?.remove();
    return;
  }
  if (!notice) {
    notice = applePayNotice(state.config.payments.apple_pay_enabled
      ? "Nu am putut confirma disponibilitatea Apple Pay pe acest dispozitiv. Am păstrat datele comenzii tale."
      : "Magazinul a dezactivat această metodă de plată. Am păstrat datele comenzii tale.");
    button.after(notice);
  }
  updatePaymentPicker(notice);
}

function updateSubmitButton() {
  const method = selectedMethod();
  const wallet = wallets.find(item => item.value === method);
  const card = method === "card";
  const needsHttps = localPreview && method === "apple_pay" && location.protocol !== "https:";
  elements.paymentNote.textContent = needsHttps
    ? "Pentru Apple Pay ai nevoie de o conexiune securizată (HTTPS)."
    : wallet && localPreview
    ? `Previzualizare ${wallet.name} în modul de test.`
    : wallet
    ? (state.submitting ? `Confirmăm plata prin ${wallet.name}…` : `Verifică totalul și confirmă plata în ${wallet.name}. Nu stocăm datele cardului.`)
    : card ? "Vei continua pe pagina securizată Stripe. Nu stocăm datele cardului."
      : method ? "Plătești curierului la primirea coletului." : "Alege o metodă de plată disponibilă.";
  for (const host of elements.walletHosts) {
    host.inert = host.dataset.wallet !== method;
    host.setAttribute("aria-busy", String(state.submitting || elements.couponApply.disabled));
    if (localPreview) updatePaymentPicker(host);
  }
  if (wallet && localPreview) void loadWalletPreview(wallet);
  const label = card ? "Continuă către plata securizată" : "Trimite comanda";
  const progress = card ? "Pregătim plata…" : "Înregistrăm comanda…";
  for (const button of elements.submitButtons) {
    updateApplePayInterruption(button);
    button.hidden = Boolean(wallet) || state.applePayInterrupted;
    button.disabled = Boolean(wallet) || state.submitting || elements.couponApply.disabled || !method || !currentShipping();
    button.classList.toggle("is-loading", state.submitting);
    button.querySelector("[data-submit-label]").textContent = state.submitting ? progress : label;
    button.querySelector("[data-submit-icon]").innerHTML = icon(card ? "card" : "lock");
  }
}

function toggleCompanyFields() {
  const company = form.elements.customer_type?.value === "company";
  const host = document.querySelector("[data-company-fields]");
  host.hidden = !company;
  host.querySelectorAll("input").forEach(input => { input.required = company; });
}

function setFormValue(name, value, { force = false } = {}) {
  const field = form.elements[name];
  if (!field || value === null || value === undefined) return;
  if (force || !String(field.value || "").trim()) field.value = String(value);
}

function applyDeliveryAddress(address, { force = false } = {}) {
  setFormValue("customer_name", address.recipient_name || address.full_name, { force });
  setFormValue("customer_phone", address.phone, { force });
  for (const field of ["address", "city", "county", "postal_code"]) {
    setFormValue(field, address[field] ?? "", { force });
  }
}

function applyCustomerData(customer, addresses) {
  // Fill the delivery fields once, from one source, after the account is verified.
  applyDeliveryAddress(addresses.find(address => address.is_default) || addresses[0] || customer);
  setFormValue("customer_email", customer.email);
  for (const field of ["company_name", "company_cui", "company_registration_number", "company_address"]) {
    setFormValue(field, customer[field]);
  }
  if (customer.customer_type === "company" && form.elements.customer_type) {
    form.elements.customer_type.value = "company";
    toggleCompanyFields();
  }
}

function renderSavedAddresses() {
  if (!state.addresses.length) { elements.savedAddresses.hidden = true; return; }
  elements.savedAddresses.hidden = false;
  elements.savedAddresses.innerHTML = state.addresses.map((address, index) => `<button class="cs-saved-address" type="button" data-saved-address="${index}"><strong>${escapeHtml(address.label || (address.is_default ? "Adresa implicită" : "Adresă salvată"))}</strong><small>${escapeHtml([address.address, address.city].filter(Boolean).join(", "))}</small></button>`).join("");
}

async function loadCustomer() {
  try {
    if (!localStorage.getItem(STORAGE_KEYS.customerToken)) return;
    const [me, addresses] = await Promise.all([
      customerApi.me(),
      customerApi.addresses().catch(() => []),
    ]);
    if (!me?.customer) return;
    state.lastMethod = me.last_payment_method || null;
    state.addresses = Array.isArray(addresses) ? addresses : [];
    applyCustomerData(me.customer, state.addresses);
    elements.accountNote.classList.add("is-logged-in");
    elements.accountNote.querySelector("strong").textContent = "Date completate din cont";
    elements.accountNote.querySelector("small").textContent = me.customer.email || "Cont Cubis Shop";
    const link = elements.accountNote.querySelector("a");
    link.textContent = "Contul meu";
    link.href = "/cont";
    renderSavedAddresses();
    localStorage.setItem(STORAGE_KEYS.customerProfile, JSON.stringify(me.customer));
  } catch {
    // Checkout-ul rămâne disponibil și dacă o sesiune veche nu mai este validă.
  }
}

async function refreshQuote(couponCode = state.coupon) {
  const quote = await checkoutApi.promotionQuote({ items: orderItems(), coupon_code: couponCode });
  state.quote = quote;
  state.coupon = String(quote?.promotion_code || couponCode || "").trim().toUpperCase();
  renderTotals();
  return quote;
}

async function handleCoupon() {
  if (elements.couponApply.disabled || state.submitting) return;
  const removing = Boolean(state.coupon);
  const code = removing ? "" : String(elements.couponInput.value || "").trim().toUpperCase();
  if (!removing && !code) {
    elements.couponStatus.hidden = false;
    elements.couponStatus.className = "is-error";
    elements.couponStatus.textContent = "Introdu un cod înainte de aplicare.";
    elements.couponInput.focus();
    return;
  }
  elements.couponApply.disabled = true;
  updateSubmitButton();
  elements.couponApply.textContent = removing ? "Eliminăm…" : "Verificăm…";
  elements.couponStatus.hidden = true;
  try {
    const quote = await refreshQuote(code);
    elements.couponInput.value = state.coupon;
    elements.couponApply.textContent = state.coupon ? "Elimină" : "Aplică";
    elements.couponStatus.hidden = false;
    elements.couponStatus.className = "";
    elements.couponStatus.textContent = state.coupon
      ? `${displayPromotionTitle(quote?.promotion_title)} a fost aplicată.`
      : "Codul a fost eliminat.";
  } catch (error) {
    elements.couponStatus.hidden = false;
    elements.couponStatus.className = "is-error";
    elements.couponStatus.textContent = error?.message || "Codul nu a putut fi verificat.";
    elements.couponApply.textContent = state.coupon ? "Elimină" : "Aplică";
  } finally {
    elements.couponApply.disabled = false;
    updateSubmitButton();
  }
}

function showSubmitError(message) {
  elements.error.textContent = message;
  elements.error.hidden = false;
  elements.error.scrollIntoView({ behavior: "smooth", block: "center" });
}

function orderPayload() {
  const fields = new FormData(form);
  return {
    customer_name: String(fields.get("customer_name") || "").trim(),
    customer_phone: String(fields.get("customer_phone") || "").trim(),
    customer_email: String(fields.get("customer_email") || "").trim(),
    customer_type: String(fields.get("customer_type") || "individual"),
    company_name: String(fields.get("company_name") || "").trim(),
    company_cui: String(fields.get("company_cui") || "").trim(),
    company_registration_number: String(fields.get("company_registration_number") || "").trim(),
    company_address: String(fields.get("company_address") || "").trim(),
    address: String(fields.get("address") || "").trim(),
    city: String(fields.get("city") || "").trim(),
    county: String(fields.get("county") || "").trim(),
    postal_code: String(fields.get("postal_code") || "").trim(),
    customer_notes: String(fields.get("customer_notes") || "").trim(),
    shipping_method_id: String(fields.get("shipping_method_id") || ""),
    payment_method: String(fields.get("payment_method") || ""),
    coupon_code: state.coupon,
    accept_terms: fields.has("accept_terms"),
    newsletter_opt_in: fields.has("newsletter_opt_in"),
    // Stripe acceptă localhost numai în modul TEST; în producție API-ul
    // normalizează strict originea la https://cubisshop.ro.
    return_base_url: location.origin,
    items: orderItems(),
  };
}

// Default choices count on a valid submission. Revalidation by a wallet or
// a repeated click on the same method must not inflate the checkout funnel.
const checkoutSteps = new Set();
function reportStep(name, value) {
  const key = name + "/" + value;
  if (!value || checkoutSteps.has(key)) return;
  const details = name === "add_shipping_info" ? { shipping_tier: value } : { payment_type: value };
  if (checkoutEvent(name, state.rows, details)) checkoutSteps.add(key);
}

form.addEventListener("change", event => {
  if (event.target.name === "customer_type") toggleCompanyFields();
  if (event.target.name === "shipping_method_id") {
    renderTotals();
    reportStep("add_shipping_info", currentShipping()?.name);
  }
  if (event.target.name === "payment_method") {
    state.applePayInterrupted = false;
    state.manualMethod = selectedMethod();
    reportStep("add_payment_info", state.manualMethod);
    updateSubmitButton();
  }
  elements.error.hidden = true;
});

elements.savedAddresses.addEventListener("click", event => {
  const button = event.target.closest("[data-saved-address]");
  if (!button) return;
  const address = state.addresses[Number(button.dataset.savedAddress)];
  if (!address) return;
  applyDeliveryAddress(address, { force: true });
  showToast(`Am completat ${address.label || "adresa salvată"}.`);
});

elements.couponApply.addEventListener("click", handleCoupon);
elements.couponInput.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); void handleCoupon(); } });

function validateCheckout() {
  if (!currentShipping() || !selectedMethod() || elements.couponApply.disabled) return;
  elements.error.hidden = true;
  if (!form.checkValidity()) {
    form.reportValidity();
    form.querySelector(":invalid")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  if (state.rows.some(row => !row.product)) {
    showSubmitError("Un produs din coș nu mai este disponibil. Revino în coș și elimină-l înainte de comandă.");
    return;
  }
  const cartSnapshot = JSON.stringify(state.cart);
  if (JSON.stringify(commerce.cart()) !== cartSnapshot) {
    showSubmitError("Coșul s-a modificat. Reîncarcă pagina și verifică produsele înainte de a trimite comanda.");
    return;
  }
  reportStep("add_shipping_info", currentShipping().name);
  reportStep("add_payment_info", selectedMethod());
  return cartSnapshot;
}

// The local server proxies the production API. It must never create a live
// PaymentIntent just to demonstrate the button on a loopback address.
const previewLoaded = new Set();
const walletHosts = wallet => elements.walletHosts.filter(host => host.dataset.wallet === wallet.value);
async function loadWalletPreview(wallet) {
  if (previewLoaded.has(wallet.value)) return;
  previewLoaded.add(wallet.value);
  const hosts = walletHosts(wallet);
  hosts.forEach(host => { host.textContent = `Se încarcă ${wallet.name}…`; });
  try {
    const { mountPreview } = wallet.value === "apple_pay"
      ? await import("./cubis-apple-pay-preview.mjs?v=20261226-wallet-notice")
      : await import("./cubis-google-pay-preview.mjs?v=20261226-wallets");
    await mountPreview(hosts, () => {
      if (state.submitting || selectedMethod() !== wallet.value || elements.couponApply.disabled) return 0;
      return state.amountMinor;
    }, applePayNotice);
  } catch {
    previewLoaded.delete(wallet.value);
    const reason = `Butonul ${wallet.name} nu s-a încărcat. Verifică conexiunea la internet și încearcă din nou.`;
    hosts.forEach(host => host.replaceChildren(wallet.value === "apple_pay" ? applePayNotice(reason) : reason));
  }
  hosts.forEach(updatePaymentPicker);
}

function setWalletAvailable(wallet, enabled) {
  if (enabled === state.availableWallets.has(wallet.value)) return;
  // An unavailable wallet should not silently switch a customer to a different payment.
  if (wallet.value === "apple_pay") state.applePayInterrupted = !enabled && selectedMethod() === wallet.value;
  if (enabled) state.availableWallets.add(wallet.value);
  else state.availableWallets.delete(wallet.value);
  renderPaymentMethods();
}

function initPreview() {
  let refreshing = false;
  function sync() {
    for (const wallet of wallets) {
      setWalletAvailable(wallet, state.config.payments?.[wallet.value + "_enabled"] === true && state.amountMinor > 0);
    }
  }
  sync();
  document.addEventListener("cubis:checkout-totals", sync);
  // Keep the address and coupon intact when switching back from the admin app.
  async function refresh() {
    if (refreshing || state.submitting || document.hidden) return;
    refreshing = true;
    try {
      const { payments } = await catalogApi.config();
      if (!state.submitting && payments && wallets.some(wallet => typeof payments[wallet.value + "_enabled"] === "boolean")) {
        state.config.payments = payments;
        sync();
        renderPaymentMethods();
      }
    } catch { /* Keep the last known configuration if offline. */ }
    finally { refreshing = false; }
  }
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
}

function initWallet() {
  if (localPreview) return initPreview();
  for (const wallet of wallets) mountStripeWallet({
    wallet, payments: state.config.payments, hosts: walletHosts(wallet),
    amount: () => state.amountMinor,
    available: value => setWalletAvailable(wallet, value),
    snapshot() {
      if (selectedMethod() !== wallet.value || !state.availableWallets.has(wallet.value)) return;
      const cart = validateCheckout();
      if (cart) {
        const body = orderPayload();
        return { cart, amount: state.amountMinor, body, onCreated() {
          if (body.newsletter_opt_in) measure("newsletter_signup", { method: "checkout" });
        } };
      }
    },
    busy(value) {
      state.submitting = value;
      updateSubmitButton();
    },
    showError: showSubmitError,
  }).catch(() => {
    // A blocked Stripe script must not interfere with ordinary checkout.
    setWalletAvailable(wallet, false);
  });
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (state.submitting || wallets.some(wallet => wallet.value === selectedMethod())) return;
  const cartSnapshot = validateCheckout();
  if (!cartSnapshot) return;
  state.submitting = true;
  updateSubmitButton();
  try {
    const body = orderPayload();
    const order = await checkoutApi.createOrder(body);
    if (body.newsletter_opt_in && order?.order_number) measure("newsletter_signup", { method: "checkout" });
    try {
      sessionStorage.setItem(STORAGE_KEYS.checkout, JSON.stringify({
        order_number: order?.order_number || "",
        tracking_token: order?.tracking_token || "",
        payment_method: order?.payment_method || "",
        total: order?.total || 0,
        email_sent: order?.email_notification?.sent === true,
        cart_snapshot: order?.stripe_checkout_url ? cartSnapshot : undefined,
      }));
    } catch {
      // The order already exists. Storage errors must not prompt a second submission.
    }
    if (order?.stripe_checkout_url) {
      location.assign(order.stripe_checkout_url);
      return;
    }
    const orderNumber = String(order?.order_number || "").trim();
    const paymentMethod = String(order?.payment_method || form.elements.payment_method.value || "").trim();
    if (paymentMethod !== "cash_on_delivery" || !orderNumber) {
      throw new Error("Comanda a fost înregistrată, dar răspunsul de confirmare este incomplet. Contactează-ne înainte de a retrimite formularul.");
    }
    await recordPurchase(order, paymentMethod, true);
    const resultUrl = new URL("/plata-finalizata", location.origin);
    resultUrl.searchParams.set("comanda", orderNumber);
    resultUrl.searchParams.set("metoda", "cash_on_delivery");
    resultUrl.searchParams.set("status", "cod");
    rememberGuestPayment(paymentMethod);
    if (JSON.stringify(commerce.cart()) === cartSnapshot) commerce.clearCart();
    location.assign(`${resultUrl.pathname}${resultUrl.search}`);
  } catch (error) {
    showSubmitError(error?.message || "Comanda nu a putut fi trimisă. Verifică datele și încearcă din nou.");
    state.submitting = false;
    updateSubmitButton();
  }
});

async function boot() {
  const shellPromise = initShell({ active: "cart" });
  if (!state.cart.length) {
    await shellPromise;
    elements.loading.hidden = true;
    elements.empty.hidden = false;
    return;
  }
  try {
    const [rawProducts, config] = await Promise.all([
      checkoutApi.products([...new Set(state.cart.map(row => cartProductId(row.id)))]),
      catalogApi.config(),
      loadCustomer(),
      shellPromise,
    ]);
    state.config = config || { payments: {}, shipping_methods: [] };
    const products = (Array.isArray(rawProducts) ? rawProducts : []).map(normalizeProduct);
    commerce.registerProducts(products);
    const byId = new Map();
    products.forEach(product => [product.id, product.slug, product.apiId, product.sku].filter(Boolean).forEach(key => byId.set(String(key), product)));
    state.rows = state.cart.map(row => ({ ...row, product: cartSelection(byId.get(cartProductId(row.id)), row.id) }));
    renderProducts();
    renderShippingMethods();
    renderPaymentMethods();
    toggleCompanyFields();
    try { await refreshQuote(""); } catch { renderTotals(); }
    elements.loading.hidden = true;
    form.hidden = false;
    currentView("begin_checkout", state.rows);
    initWallet();
    if (state.rows.some(row => !row.product)) showSubmitError("Un produs nu mai este disponibil. Revino în coș pentru a-l elimina.");
  } catch (error) {
    await shellPromise;
    elements.loading.innerHTML = `${icon("info")}<strong>Checkout-ul nu a putut fi încărcat</strong><small>${escapeHtml(error?.message || "Încearcă din nou în câteva momente.")}</small><button type="button" data-checkout-retry>Reîncearcă</button>`;
    elements.loading.querySelector("[data-checkout-retry]")?.addEventListener("click", () => location.reload());
  }
}

bindGuarantees();
void boot();
