import { currentView } from "./cubis-analytics.mjs";
import { checkoutApi } from "./cubis-commerce-api.mjs";
import { bindCoupon, displayPromotionTitle } from "./cubis-coupon.mjs";
import { shippingAmount } from "./cubis-shipping.mjs";
import { PREVIEW_DEMO, commerce, data, escapeHtml, icon, initShell, money, productCountLabel, productRoute, renderShippingProgress } from "./cubis-storefront.mjs?v=20261225-8";

const state = { config: null, summary: null, toastTimer: 0 };
const elements = {
  loading: document.querySelector("[data-cart-loading]"),
  empty: document.querySelector("[data-cart-empty]"),
  content: document.querySelector("[data-cart-content]"),
  items: document.querySelector("[data-cart-items]"),
  heroCount: document.querySelector("[data-cart-hero-count]"),
  listCount: document.querySelector("[data-cart-list-count]"),
  subtotal: document.querySelector("[data-cart-subtotal]"),
  discountRow: document.querySelector("[data-cart-discount-row]"),
  discount: document.querySelector("[data-cart-discount]"),
  promotion: document.querySelector("[data-cart-promotion]"),
  total: document.querySelector("[data-cart-total]"),
  deliveryRow: document.querySelector("[data-cart-delivery-row]"),
  delivery: document.querySelector("[data-cart-delivery]"),
  progress: document.querySelector("[data-cart-progress]"),
  method: document.querySelector("[data-cart-method]"),
  methodNote: document.querySelector("[data-cart-method-note]"),
  payment: document.querySelector("[data-cart-payment]"),
  paymentLabel: document.querySelector("[data-cart-payment-label]"),
  paymentNote: document.querySelector("[data-cart-payment-note]"),
  savingsRow: document.querySelector("[data-cart-savings-row]"),
  savings: document.querySelector("[data-cart-savings]"),
  checkout: document.querySelector("[data-cart-checkout]"),
  toast: document.querySelector("[data-cart-toast]"),
};

const shellPromise = initShell({ active: "cart" });

document.querySelector("[data-cart-hero-icon]").innerHTML = icon("cart");
document.querySelector("[data-cart-empty-icon]").innerHTML = icon("cart");
document.querySelector("[data-cart-checkout-icon]").innerHTML = icon("lock");
document.querySelector("[data-cart-checkout-arrow]").innerHTML = icon("arrow");
document.querySelectorAll("[data-assurance-icon]").forEach(host => { host.innerHTML = icon(host.dataset.assuranceIcon); });

function productImage(product) {
  return product?.imageUrl
    ? `<img src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.name)}" width="360" height="300" loading="lazy" decoding="async">`
    : `<span class="cs-cart-item__placeholder">${icon("package")}</span>`;
}

function cartItem({ id, quantity, product, maxQuantity }) {
  if (!product) {
    return `<article class="cs-cart-item is-unavailable" data-cart-item="${escapeHtml(id)}">
      <span class="cs-cart-item__placeholder">${icon("package")}</span>
      <div class="cs-cart-item__body"><span class="cs-cart-item__category">Indisponibil</span><h3>Acest produs nu mai este disponibil</h3><p>Îl poți elimina din coș și alege o alternativă din catalog.</p></div>
      <button class="cs-cart-item__remove" type="button" data-cart-remove="${escapeHtml(id)}" aria-label="Elimină produsul indisponibil">${icon("trash")}</button>
    </article>`;
  }

  const itemTotal = product.price * quantity;
  const oldTotal = product.oldPrice ? product.oldPrice * quantity : 0;
  return `<article class="cs-cart-item" data-cart-item="${escapeHtml(id)}">
    <a class="cs-cart-item__media" href="${productRoute(product)}" aria-label="Vezi ${escapeHtml(product.name)}">
      ${productImage(product)}
    </a>
    <div class="cs-cart-item__body">
      <h3><a href="${productRoute(product)}">${escapeHtml(product.name)}</a></h3>
      <div class="cs-cart-item__meta">
        ${product.sku ? `<span class="cs-cart-item__sku">SKU: ${escapeHtml(product.sku)}</span>` : ""}
        <span class="cs-cart-item__stock${product.inStock ? "" : " is-out"}">${icon(product.inStock ? "check" : "info")} ${product.inStock ? "În stoc" : "Indisponibil"}</span>
      </div>
    </div>
    <div class="cs-cart-item__price">
      <small>Preț unitar</small><strong>${escapeHtml(money(product.price, product.currency))}</strong>${product.oldPrice ? `<del>${escapeHtml(money(product.oldPrice, product.currency))}</del>` : ""}
    </div>
    <div class="cs-cart-item__controls" role="group" aria-label="Cantitate pentru ${escapeHtml(product.name)}">
      <button type="button" data-cart-decrease="${escapeHtml(id)}" aria-label="Scade cantitatea" ${quantity <= 1 ? "disabled" : ""}>${icon("minus")}</button>
      <output aria-label="Cantitate">${quantity}</output>
      <button type="button" data-cart-increase="${escapeHtml(id)}" data-cart-max="${maxQuantity}" aria-label="Crește cantitatea" ${quantity >= maxQuantity || !product.inStock ? "disabled" : ""}>${icon("plus")}</button>
    </div>
    <div class="cs-cart-item__total"><small>Total</small><strong>${escapeHtml(money(itemTotal, product.currency))}</strong>${oldTotal > itemTotal ? `<span>Economisești ${escapeHtml(money(oldTotal - itemTotal, product.currency))}</span>` : ""}</div>
    <button class="cs-cart-item__remove" type="button" data-cart-remove="${escapeHtml(id)}" aria-label="Elimină ${escapeHtml(product.name)} din coș">${icon("trash")}</button>
  </article>`;
}

function showToast(message, variant = "") {
  clearTimeout(state.toastTimer);
  elements.toast.textContent = message;
  elements.toast.className = `cs-cart-toast${variant ? ` is-${variant}` : ""}`;
  elements.toast.hidden = false;
  state.toastTimer = window.setTimeout(() => { elements.toast.hidden = true; }, 2800);
}

function renderSummary({ methods, delivery, total, currency }) {
  elements.deliveryRow.hidden = delivery === null;
  elements.methodNote.hidden = methods.length < 2;
  elements.method.textContent = methods[0]?.name || "";
  if (delivery !== null) elements.delivery.textContent = delivery === 0 ? "Gratuită" : money(delivery, currency);
  elements.total.textContent = money(total, currency);

  const { card_enabled: card, cash_on_delivery_enabled: cash } = state.config?.payments || {};
  elements.payment.hidden = !card && !cash;
  elements.paymentLabel.textContent = card && cash ? "Plată ramburs sau cu cardul" : card ? "Plată cu cardul" : "Plată ramburs";
  elements.paymentNote.textContent = card && cash ? "Online sau la primirea coletului." : card ? "Plătești online la finalizarea comenzii." : "Plătești la primirea coletului.";
}

function renderPrices(quote) {
  const { methods, currency } = state.summary;
  const subtotal = Number(quote?.subtotal ?? state.summary.subtotal);
  const discount = Math.max(0, Number(quote?.discount_total || 0));
  const delivery = shippingAmount(methods[0], subtotal);
  const total = Math.max(0, subtotal - discount) + (delivery ?? 0);
  const summary = { ...state.summary, subtotal, discount, delivery, total };
  elements.subtotal.textContent = money(subtotal, currency);
  elements.discountRow.hidden = discount <= 0;
  elements.discount.textContent = `−${money(discount, currency)}`;
  elements.promotion.textContent = quote?.promotion_title ? displayPromotionTitle(quote.promotion_title) : "";
  renderSummary(summary);
  renderShippingProgress(elements.progress, summary);
  document.dispatchEvent(new CustomEvent("cubis:checkout-totals", { detail: { subtotal, discount, delivery, total } }));
}

const refreshCoupon = PREVIEW_DEMO ? null : bindCoupon({
  quote: checkoutApi.promotionQuote,
  render: renderPrices,
  onBusy(busy) { elements.checkout.disabled = busy || !state.summary.canCheckout; },
});

function renderCart() {
  const summary = commerce.cartSummary(state.config);
  state.summary = summary;
  const { rows, savings, currency } = summary;
  const countLabel = productCountLabel(rows);

  elements.loading.hidden = true;
  elements.empty.hidden = rows.length > 0;
  elements.content.hidden = rows.length === 0;
  elements.heroCount.textContent = countLabel;
  elements.listCount.textContent = countLabel;
  elements.items.innerHTML = rows.map(cartItem).join("");
  renderPrices(null);
  elements.savingsRow.hidden = savings <= 0;
  elements.savings.textContent = savings > 0 ? `−${money(savings, currency)}` : money(0, currency);
  if (refreshCoupon) void refreshCoupon(rows, summary.canCheckout);
  else {
    document.querySelector(".cs-checkout-coupon").hidden = true;
    elements.checkout.disabled = !summary.canCheckout;
  }
  commerce.sync();
}

elements.items.addEventListener("click", event => {
  const remove = event.target.closest("[data-cart-remove]");
  if (remove) {
    const card = remove.closest("[data-cart-item]");
    card?.classList.add("is-removing");
    window.setTimeout(() => commerce.remove(remove.dataset.cartRemove), 190);
    return;
  }

  const decrease = event.target.closest("[data-cart-decrease]");
  if (decrease && !decrease.disabled) {
    commerce.changeQuantity(decrease.dataset.cartDecrease, -1);
    return;
  }

  const increase = event.target.closest("[data-cart-increase]");
  if (increase && !increase.disabled) {
    const row = commerce.cart().find(item => item.id === increase.dataset.cartIncrease);
    if (row && row.quantity >= Number(increase.dataset.cartMax || 99)) {
      showToast("Ai ajuns la cantitatea maximă disponibilă.", "warning");
      return;
    }
    commerce.changeQuantity(increase.dataset.cartIncrease, 1);
  }
});

elements.checkout.addEventListener("click", () => {
  if (elements.checkout.disabled) return;
  location.href = "/checkout";
});

commerce.addEventListener("change", event => {
  if (event.detail?.type === "cart") renderCart();
});

addEventListener("storage", event => {
  if (event.key?.includes("cart")) renderCart();
});

addEventListener("pageshow", event => {
  if (event.persisted) renderCart();
});

try {
  const [{ config }] = await Promise.all([shellPromise, data.catalog()]);
  state.config = config;
  renderCart();
  currentView("view_cart", commerce.cartSummary(config).rows);
} catch {
  await shellPromise;
  elements.loading.innerHTML = `${icon("info")}<strong>Coșul nu a putut fi încărcat momentan.</strong><button type="button" data-cart-retry>Încearcă din nou</button>`;
  elements.loading.querySelector("[data-cart-retry]")?.addEventListener("click", () => location.reload());
}
