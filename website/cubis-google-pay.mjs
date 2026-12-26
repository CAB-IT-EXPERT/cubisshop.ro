import { checkoutApi, STORAGE_KEYS } from "./cubis-commerce-api.mjs?v=20261226-gpay";

async function loadStripe(key) {
  if (!window.Stripe) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://js.stripe.com/endive/stripe.js";
      script.async = true;
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }
  return window.Stripe(key, { locale: "ro" });
}

async function receiptReference(token) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function confirmWallet(stripe, elements, checkout, current) {
  const { error: submitError } = await elements.submit();
  if (submitError) throw new Error("Verifică datele din Google Pay și încearcă din nou.");
  const { error, confirmationToken } = await stripe.createConfirmationToken({
    elements,
    params: { payment_method_data: { billing_details: {
      name: checkout.body.customer_name, email: checkout.body.customer_email, phone: checkout.body.customer_phone,
    } } },
  });
  if (error || !confirmationToken?.id) throw new Error("Google Pay nu a confirmat cardul. Încearcă din nou sau alege altă metodă.");
  const reference = await receiptReference(confirmationToken.id);
  if (!current()) throw new Error("Datele comenzii s-au schimbat. Verifică totalul și încearcă din nou.");
  try {
    sessionStorage.setItem(STORAGE_KEYS.checkout, JSON.stringify({
      google_pay_reference: reference, payment_method: "card", cart_snapshot: checkout.cart,
    }));
  } catch { /* Without storage the receipt still works but we keep the cart. */ }

  let result;
  try {
    result = await checkoutApi.googlePayOrder({
      ...checkout.body, amount_minor: checkout.amount, confirmation_token: confirmationToken.id,
    });
    if (result.payment_status === "requires_action") {
      const next = await stripe.handleNextAction({ clientSecret: result.client_secret });
      if (next.error) result = await checkoutApi.googlePayStatus(reference);
    }
  } catch (requestError) {
    // Only a definitive validation rejection is safe to retry. An interrupted
    // confirmation may already have succeeded. Verify it on the receipt page.
    if (requestError.status === 422) throw requestError;
  }
  if (result?.payment_status === "failed") throw new Error("Plata a fost refuzată. Încearcă alt card sau altă metodă.");
  location.assign("/plata-finalizata?metoda=google_pay#" + reference);
}

export async function mountGooglePay({ payments, hosts, available, snapshot, busy, showError, amount }) {
  const key = payments?.stripe_publishable_key;
  if (!payments?.google_pay_enabled || !/^pk_(test|live)_[a-zA-Z0-9]+$/.test(key) ||
      location.protocol !== "https:" || !window.crypto?.subtle) return;
  const stripe = await loadStripe(key);
  const mobile = matchMedia("(max-width: 900px)");
  const buttons = new Map();
  let active = null;
  let confirming = false;

  function availability() {
    if (active) return;
    available(buttons.size === (mobile.matches ? 2 : 1) && [...buttons.values()].every(button => button.ready));
  }

  function release() {
    active = null;
    confirming = false;
    busy(false);
    sync();
  }

  function mount(host, value) {
    const elements = stripe.elements({
      mode: "payment", currency: "ron", amount: value, allowedPaymentMethodTypes: ["card"],
      appearance: { variables: { borderRadius: "14px" } },
    });
    const express = elements.create("expressCheckout", {
      buttonHeight: 54, buttonTheme: { googlePay: "black" }, buttonType: { googlePay: "pay" },
      paymentMethods: { googlePay: "auto", applePay: "never", link: "never", amazonPay: "never", paypal: "never", klarna: "never" },
    });
    const button = { express, elements, amount: value, ready: false };
    buttons.set(host, button);
    const ready = value => {
      if (buttons.get(host) !== button) return;
      button.ready = Boolean(value);
      availability();
    };
    express.on("availablepaymentmethodschange", event => ready(event.paymentMethods?.googlePay?.available));
    express.on("ready", event => {
      if (event.availablePaymentMethods) ready(event.availablePaymentMethods.googlePay);
    });
    express.on("loaderror", () => ready(false));
    express.on("click", event => {
      const checkout = !active && button.ready && !host.inert && snapshot();
      if (!checkout || checkout.amount !== button.amount || event.expressPaymentType !== "google_pay") {
        event.reject();
        return;
      }
      active = { button, checkout };
      busy(true);
      event.resolve({});
    });
    express.on("cancel", () => {
      if (!confirming && active?.button === button) release();
    });
    express.on("confirm", async event => {
      if (active?.button !== button || confirming) return;
      confirming = true;
      const { checkout } = active;
      try {
        await confirmWallet(stripe, elements, checkout, () => JSON.stringify(checkout) === JSON.stringify(snapshot()));
      } catch (error) {
        const message = error?.message || "Nu am putut confirma plata cu Google Pay.";
        event.paymentFailed({ reason: "fail", message });
        release();
        showError(message);
      }
    });
    express.mount(host);
  }

  function sync() {
    if (active) return;
    const value = amount();
    hosts.forEach((host, index) => {
      const button = buttons.get(host);
      if (!Number.isSafeInteger(value) || value <= 0 || (index > 0 && !mobile.matches)) {
        buttons.delete(host);
        button?.express.destroy();
      } else if (!button) {
        mount(host, value);
      } else if (button.amount !== value) {
        button.elements.update({ amount: value });
        button.amount = value;
      }
    });
    availability();
  }

  sync();
  mobile.addEventListener("change", sync);
  document.addEventListener("cubis:checkout-totals", sync);
}
