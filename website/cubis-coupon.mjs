import { STORAGE_KEYS } from "./cubis-commerce-api.mjs";

// Keep the code in this tab, never the price or a previous eligibility decision.
function savedCode(fallback) {
  try { return sessionStorage.getItem(STORAGE_KEYS.coupon) || ""; } catch { return fallback; }
}

function remember(code) {
  try {
    if (code) sessionStorage.setItem(STORAGE_KEYS.coupon, code);
    else sessionStorage.removeItem(STORAGE_KEYS.coupon);
  } catch { /* The form still works with storage disabled. */ }
}

export function orderItems(rows) {
  return rows.filter(row => row.product?.apiId).map(row => ({
    product_id: row.product.apiId,
    variant_id: row.product.variantId || null,
    quantity: row.quantity,
  }));
}

export function displayPromotionTitle(value) {
  const title = String(value || "").trim();
  if (!title || /\b(?:test|fictiv|diagnostic|g[- ]?trots)\b/i.test(title)) return "Reducere aplicată";
  return title;
}

export function bindCoupon({ quote, render, onBusy, blocked = () => false, root = document }) {
  const input = root.querySelector(".cs-checkout-coupon input");
  const button = root.querySelector("[data-coupon-apply]");
  const status = root.querySelector("[data-coupon-status]");
  let items = [];
  let applied = "";
  let pending;
  let revision = 0;

  function message(text, error = false) {
    status.textContent = text;
    status.hidden = !text;
    status.classList.toggle("is-error", error);
    input.setAttribute("aria-invalid", String(error));
  }

  function busy(value) {
    button.disabled = value || input.disabled;
    input.readOnly = Boolean(applied || pending);
    button.textContent = value ? (applied && !pending ? "Eliminăm…" : "Verificăm…") : applied ? "Elimină" : "Aplică";
    onBusy(value);
  }

  async function request(code) {
    const snapshot = items;
    const result = await quote({ items: snapshot, coupon_code: code });
    const subtotal = Number(result?.subtotal);
    const discount = Number(result?.discount_total ?? 0);
    if (!Number.isFinite(subtotal) || !Number.isFinite(discount) || discount < 0 || discount > subtotal ||
        (code && !discount) || (result.items && result.items.length !== snapshot.length)) {
      throw new Error("Reducerea nu a putut fi confirmată.");
    }
    return result;
  }

  async function check(code, manual = false) {
    // A quicker response for a new quantity must supersede every older request.
    const current = ++revision;
    pending = code;
    message("");
    busy(true);
    try {
      const result = await request(code);
      if (current !== revision) return;
      applied = code;
      remember(code);
      if (code || manual) input.value = code;
      if (code) message("Codul de reducere a fost aplicat.");
      else if (manual) message("Codul a fost eliminat.");
      render(result, code);
    } catch (error) {
      if (current !== revision) return;
      if (!manual && code) {
        // Quantity or eligibility changed. Recompute any automatic offer without the old code.
        applied = "";
        remember("");
        input.value = code;
        render(null, "");
        if (error?.status === 422) {
          const fallback = await request("").catch(() => null);
          if (current !== revision) return;
          if (fallback) render(fallback, "");
        }
      }
      if (code || manual) message(error?.status === 422 ? error.message :
        "Codul nu a putut fi verificat. Încearcă din nou.", true);
      if (!manual && !code) render(null, "");
    } finally {
      if (current === revision) {
        pending = undefined;
        busy(false);
      }
    }
  }

  function apply() {
    if (button.disabled || blocked()) return;
    const code = applied ? "" : input.value.trim().toUpperCase();
    if (!applied && !code) {
      message("Introdu un cod înainte de aplicare.", true);
      input.focus();
      return;
    }
    return check(code, true);
  }

  button.addEventListener("click", apply);
  input.addEventListener("input", () => message(""));
  input.addEventListener("keydown", event => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (!applied) void apply();
  });

  return function refresh(rows, available = true) {
    items = orderItems(rows);
    const code = pending ?? savedCode(applied);
    if (!rows.length) remember("");
    if (!available || !rows.length || items.length !== rows.length) {
      revision++;
      applied = "";
      pending = undefined;
      message("");
      input.value = rows.length ? code : "";
      input.disabled = true;
      busy(false);
      render(null, "");
      return;
    }
    input.disabled = false;
    if (code || applied) input.value = code;
    return check(code);
  };
}
