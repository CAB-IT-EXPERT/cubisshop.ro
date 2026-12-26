import { checkoutApi, STORAGE_KEYS } from "./cubis-commerce-api.mjs?v=20261226-wallets";

export const wallets = [
  {
    value: "google_pay", name: "Google Pay", detail: "Folosești un card din Google Wallet",
    symbol: '<img src="/assets/google-pay-mark.svg" width="90" height="61" alt="">',
    sdkName: "googlePay", buttonType: "pay", order: checkoutApi.googlePayOrder, status: checkoutApi.googlePayStatus,
  },
  {
    value: "apple_pay", name: "Apple Pay", detail: "Folosești un card din Apple Wallet",
    symbol: '<img src="/assets/apple-pay-mark.svg" width="56" height="36" alt="">',
    sdkName: "applePay", buttonType: "plain", order: checkoutApi.applePayOrder, status: checkoutApi.applePayStatus,
  },
];

let stripeScript;
async function loadStripe(key) {
  if (!window.Stripe) {
    stripeScript ??= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://js.stripe.com/endive/stripe.js";
      script.async = true;
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
    await stripeScript;
  }
  return window.Stripe(key, { locale: "ro" });
}

async function receiptReference(token) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function confirmWallet(wallet, stripe, elements, checkout, current) {
  const { error: submitError } = await elements.submit();
  if (submitError) throw new Error(`Verifică datele din ${wallet.name} și încearcă din nou.`);
  const { error, confirmationToken } = await stripe.createConfirmationToken({
    elements,
    params: { payment_method_data: { billing_details: {
      name: checkout.body.customer_name, email: checkout.body.customer_email, phone: checkout.body.customer_phone,
    } } },
  });
  if (error || !confirmationToken?.id) throw new Error(`${wallet.name} nu a confirmat cardul. Încearcă din nou sau alege altă metodă.`);
  const reference = await receiptReference(confirmationToken.id);
  if (!current()) throw new Error("Datele comenzii s-au schimbat. Verifică totalul și încearcă din nou.");
  try {
    sessionStorage.setItem(STORAGE_KEYS.checkout, JSON.stringify({
      [wallet.value + "_reference"]: reference, payment_method: "card", cart_snapshot: checkout.cart,
    }));
  } catch { /* Without storage the receipt still works but we keep the cart. */ }

  let result;
  try {
    result = await wallet.order({
      ...checkout.body, amount_minor: checkout.amount, confirmation_token: confirmationToken.id,
    });
    if (result?.payment_status && result.payment_status !== "failed") checkout.onCreated?.();
    if (result.payment_status === "requires_action") {
      const next = await stripe.handleNextAction({ clientSecret: result.client_secret });
      if (next.error) result = await wallet.status(reference);
    }
  } catch (requestError) {
    // Only a definitive validation rejection is safe to retry. An interrupted
    // confirmation may already have succeeded. Verify it on the receipt page.
    if (requestError.status === 422) throw requestError;
  }
  if (result?.payment_status === "failed") throw new Error("Plata a fost refuzată. Încearcă alt card sau altă metodă.");
  location.assign("/plata-finalizata?metoda=" + wallet.value + "#" + reference);
}

export async function mountStripeWallet({ wallet, payments, hosts, available, snapshot, busy, showError, amount }) {
  const key = payments?.stripe_publishable_key;
  if (payments?.[wallet.value + "_enabled"] !== true || !/^pk_(test|live)_[a-zA-Z0-9]+$/.test(key) ||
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
      buttonHeight: 54, buttonTheme: { [wallet.sdkName]: "black" }, buttonType: { [wallet.sdkName]: wallet.buttonType },
      paymentMethods: {
        googlePay: "never", applePay: "never", link: "never", amazonPay: "never", paypal: "never", klarna: "never",
        [wallet.sdkName]: "auto",
      },
    });
    const button = { express, elements, amount: value, ready: false };
    buttons.set(host, button);
    const ready = value => {
      if (buttons.get(host) !== button) return;
      button.ready = Boolean(value);
      availability();
    };
    express.on("availablepaymentmethodschange", event => ready(event.paymentMethods?.[wallet.sdkName]?.available));
    express.on("ready", event => {
      if (event.availablePaymentMethods) ready(event.availablePaymentMethods[wallet.sdkName]);
    });
    express.on("loaderror", () => ready(false));
    express.on("click", event => {
      const checkout = !active && button.ready && !host.inert && host.getAttribute("aria-busy") !== "true" && snapshot();
      if (!checkout || checkout.amount !== button.amount || event.expressPaymentType !== wallet.value) {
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
        await confirmWallet(wallet, stripe, elements, checkout, () => JSON.stringify(checkout) === JSON.stringify(snapshot()));
      } catch (error) {
        const message = error?.message || `Nu am putut confirma plata cu ${wallet.name}.`;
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
