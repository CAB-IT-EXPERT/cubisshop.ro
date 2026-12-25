// The same dialog is a non-blocking dropdown on desktop and a native modal sheet on phones.
export function bindMiniCart(trigger, {
  commerce, config, data, cartKey, escapeHtml: html, icon, money, productCountLabel, productRoute, renderShippingProgress, checkout,
}) {
  const compact = matchMedia("(max-width: 768px)");
  const panel = document.createElement("dialog");
  panel.className = "cs-mini";
  panel.id = "cs-mini-cart";
  panel.setAttribute("aria-labelledby", "cs-mini-title");
  panel.innerHTML = `
    <div class="cs-mini__head">
      <span class="cs-mini__symbol">${icon("cart")}${icon("check")}</span>
      <h2 id="cs-mini-title">Coșul tău</h2>
      <span class="cs-mini__count"></span>
      <button type="button" class="cs-mini__close" aria-label="Închide coșul">${icon("close")}</button>
    </div>
    <div class="cs-shipping-progress" hidden></div>
    <div class="cs-mini__items"></div>
    <div class="cs-mini__foot">
      <div class="cs-mini__totals"></div>
      <div class="cs-mini__actions">
        <a href="/cos" class="cs-mini__view">${icon("cart")} Vezi coșul</a>
        <a href="/checkout" class="cs-mini__primary">Finalizează comanda <span>${icon("arrow")}</span></a>
      </div>
    </div>`;
  trigger.after(panel);
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.setAttribute("aria-controls", panel.id);
  trigger.setAttribute("aria-expanded", "false");
  const title = panel.querySelector("h2");
  const count = panel.querySelector(".cs-mini__count");
  const closeButton = panel.querySelector(".cs-mini__close");
  const shipping = panel.querySelector(".cs-shipping-progress");
  const list = panel.querySelector(".cs-mini__items");
  const foot = panel.querySelector(".cs-mini__foot");
  const totals = panel.querySelector(".cs-mini__totals");
  const next = foot.querySelector(".cs-mini__primary");
  const announce = document.createElement("span");
  announce.className = "sr-only";
  announce.setAttribute("role", "status");
  trigger.after(announce);

  let closeTimer, hoverTimer, catalogStatus = "idle", latestId, checkoutTotals;
  const item = ({ id, product, quantity, maxQuantity }) => {
    const name = html(product?.baseName || product?.name || "Produs indisponibil");
    const fullName = html(product?.name || "produsul indisponibil");
    const link = product ? `href="${html(productRoute(product))}"` : "";
    const problem = !product?.inStock ? "Indisponibil" : quantity > maxQuantity ? `Stoc disponibil: ${maxQuantity}` : "";
    const image = product?.imageUrl
      ? `<img src="${html(product.imageUrl)}" alt="" width="68" height="68" decoding="async">` : icon("package");
    return `<div class="cs-mini__item" data-mini-id="${html(id)}">
      <a class="cs-mini__photo" ${link} tabindex="-1" aria-hidden="true">${image}</a>
      <div class="cs-mini__details">
        <a class="cs-mini__name" ${link} title="${fullName}">${name}</a>
        ${product?.variantLabel ? `<small>${html(product.variantLabel)}</small>` : ""}
        ${problem ? `<small class="cs-mini__problem">${problem}</small>` : ""}
      </div>
      ${checkout ? "" : `<button type="button" data-mini-action="remove" aria-label="Elimină ${fullName} din coș">${icon("trash")}</button>`}
      <div class="cs-mini__line">
        ${checkout || !product ? `<span>${quantity} buc.</span>` : `
          <div class="cs-mini__stepper" role="group" aria-label="Cantitate pentru ${fullName}">
            <button type="button" data-mini-action="minus" aria-label="Scade cantitatea" ${quantity <= 1 ? "disabled" : ""}>${icon("minus")}</button>
            <output>${quantity}</output>
            <button type="button" data-mini-action="plus" aria-label="Crește cantitatea" ${quantity >= maxQuantity || !product.inStock ? "disabled" : ""}>${icon("plus")}</button>
          </div>`}
        ${product ? `<span class="cs-mini__price">${product.oldPrice ? `<del>${html(money(product.oldPrice * quantity, product.currency))}</del>` : ""}
          <strong>${html(money(product.price * quantity, product.currency))}</strong></span>` : ""}
      </div>
    </div>`;
  };

  function render() {
    const summary = { ...commerce.cartSummary(config), ...checkoutTotals };
    const { rows, subtotal, delivery, total, currency, canCheckout, discount } = summary;
    const price = value => html(money(value, currency));
    const empty = !rows.length;
    const pending = rows.some(row => !row.product) && catalogStatus !== "ready";
    count.textContent = productCountLabel(rows);
    count.hidden = empty;
    foot.hidden = empty;
    next.hidden = checkout || !canCheckout;
    totals.hidden = pending || empty;
    if (empty || pending) {
      shipping.hidden = true;
      const error = catalogStatus === "error";
      const message = empty ? "Coșul tău este gol" : error ? "Nu am putut încărca produsele." : "Se încarcă produsele…";
      list.innerHTML = `<div class="cs-mini__empty">
        <span>${icon(empty ? "cart" : error ? "info" : "package")}</span><strong>${message}</strong>
        ${empty ? `<a href="/magazin#catalog">Descoperă produsele ${icon("arrow")}</a>` : ""}</div>`;
      if (pending && catalogStatus === "idle") {
        catalogStatus = "loading";
        data.catalog().then(() => { catalogStatus = "ready"; }, () => { catalogStatus = "error"; })
          .then(() => { if (panel.open) render(); });
      }
      return;
    }

    const first = rows.findIndex(row => row.id === latestId);
    if (first > 0) rows.unshift(...rows.splice(first, 1));
    const scroll = list.scrollTop;
    list.innerHTML = rows.map(item).join("");
    list.scrollTop = scroll;

    renderShippingProgress(shipping, summary);
    totals.innerHTML = `
      ${delivery !== null || discount > 0 ? `<div><span>Subtotal</span><strong>${price(subtotal)}</strong></div>` : ""}
      ${discount > 0 ? `<div><span>Reducere</span><strong class="cs-mini__free">−${price(discount)}</strong></div>` : ""}
      ${delivery === null ? "" : `<div><span>Livrare</span>${delivery === 0 ? '<strong class="cs-mini__free">Gratuită</strong>' : `<strong>${price(delivery)}</strong>`}</div>`}
      <div class="cs-mini__total"><span>Total</span><strong>${price(total)}</strong></div>`;
  }

  function cancelTimers() {
    clearTimeout(hoverTimer);
    clearTimeout(closeTimer);
  }
  function hide() {
    cancelTimers();
    if (!panel.open) return;
    const focusInside = panel.contains(document.activeElement);
    panel.close();
    trigger.setAttribute("aria-expanded", "false");
    trigger.classList.add("tooltip-dismissed");
    document.body.classList.remove("cs-mini-open");
    if (focusInside && !compact.matches) trigger.focus({ preventScroll: true });
    announce.textContent = "";
    latestId = null;
  }
  function position() {
    if (!compact.matches) panel.style.setProperty("--anchor", Math.ceil(trigger.getBoundingClientRect().bottom) + "px");
  }
  function show(message = "") {
    cancelTimers();
    title.textContent = message || "Coșul tău";
    panel.classList.toggle("is-added", !!message);
    render();
    list.scrollTop = 0;
    trigger.setAttribute("aria-expanded", "true");
    if (!panel.open) {
      if (compact.matches) {
        document.body.classList.add("cs-mini-open");
        panel.showModal();
      } else {
        position();
        // Hover must never move keyboard focus away from the page.
        panel.open = true;
      }
    }
    if (message) {
      announce.textContent = message + ". " + count.textContent;
      if (!compact.matches && !panel.matches(":hover, :focus-within")) closeTimer = setTimeout(hide, 5000);
    }
  }

  function leave() {
    cancelTimers();
    if (!compact.matches && !panel.matches(":focus-within")) closeTimer = setTimeout(hide, 240);
  }
  trigger.addEventListener("pointerenter", event => {
    if (event.pointerType === "touch" || compact.matches) return;
    cancelTimers();
    if (!panel.open) hoverTimer = setTimeout(() => show(), 110);
  });
  trigger.addEventListener("pointerleave", leave);
  panel.addEventListener("pointerenter", cancelTimers);
  panel.addEventListener("pointerleave", leave);
  panel.addEventListener("focusin", cancelTimers);
  trigger.addEventListener("click", event => {
    if ((!compact.matches && event.pointerType !== "touch") || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    if (panel.open) hide();
    else show();
  });
  trigger.addEventListener("keydown", event => {
    if (event.key !== "ArrowDown" && event.key !== " ") return;
    event.preventDefault();
    show();
    closeButton.focus({ preventScroll: true });
  });
  closeButton.addEventListener("click", hide);
  panel.addEventListener("cancel", event => { event.preventDefault(); hide(); });
  panel.addEventListener("click", event => {
    if (event.target !== panel || !compact.matches) return;
    const rect = panel.getBoundingClientRect();
    if (event.clientY < rect.top || event.clientX < rect.left || event.clientX > rect.right) hide();
  });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !compact.matches) hide(); });
  const outside = event => {
    if (!compact.matches && !trigger.contains(event.target) && !panel.contains(event.target)) hide();
  };
  document.addEventListener("pointerdown", outside);
  document.addEventListener("focusin", outside);
  compact.addEventListener("change", hide);
  window.addEventListener("pagehide", hide);
  window.addEventListener("resize", () => { if (panel.open) position(); });

  list.addEventListener("click", event => {
    const button = event.target.closest("[data-mini-action]");
    if (!button || button.disabled) return;
    const action = button.dataset.miniAction;
    const row = button.closest("[data-mini-id]");
    const index = [...list.children].indexOf(row);
    const keyboard = event.detail === 0;
    if (action === "remove") commerce.remove(row.dataset.miniId);
    else commerce.changeQuantity(row.dataset.miniId, action === "plus" ? 1 : -1);
    if (keyboard) {
      const updated = list.children[Math.min(index, list.children.length - 1)];
      const target = updated?.querySelector(`[data-mini-action="${action}"]:enabled`) || updated?.querySelector("button:enabled");
      (target || closeButton).focus({ preventScroll: true });
    }
  });
  let pendingAdds = 0;
  commerce.addEventListener("change", ({ detail }) => {
    if (detail.type !== "cart") return;
    if (!detail.addedId) {
      if (panel.open) {
        title.textContent = "Coșul tău";
        panel.classList.remove("is-added");
        render();
        announce.textContent = count.hidden ? "Coșul este gol." : [count.textContent, totals.hidden ? "" : totals.innerText].join(". ");
      }
      return;
    }
    latestId = detail.addedId;
    // A single click on Favorites can add several products synchronously.
    if (++pendingAdds !== 1) return;
    queueMicrotask(() => {
      const message = pendingAdds > 1 ? "Produse adăugate" : detail.limited ? "Limită de cantitate" : "Adăugat în coș";
      pendingAdds = 0;
      show(message);
    });
  });
  if (checkout) document.addEventListener("cubis:checkout-totals", event => {
    checkoutTotals = event.detail;
    if (panel.open) render();
  });
  window.addEventListener("storage", event => {
    if (event.key && event.key !== cartKey) return;
    checkoutTotals = null;
    if (panel.open) render();
  });
}
