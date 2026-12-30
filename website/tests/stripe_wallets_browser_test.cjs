// Run with Node, Playwright and local Chrome. All requests are intercepted.
// No Stripe, Google, Apple, API, mail or real payment traffic is sent.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
const host = "https://checkout.invalid";
const sdk = "https://js.stripe.com/endive/stripe.js";
const mock = () => {
  window.qa = { buttons: [], rejected: 0, failed: 0, actions: 0 };
  window.Stripe = () => ({
    elements(options) {
      return {
        update(values) { Object.assign(options, values); },
        async submit() { return {}; },
        create(kind, config) {
          const events = {};
          const apple = config.paymentMethods.applePay === "auto";
          const method = apple ? "apple_pay" : "google_pay";
          const harness = {
            kind, options, config,
            on(name, fn) { events[name] = fn; },
            mount(container) {
              window.qa.buttons.push(harness);
              const frame = document.createElement("iframe");
              frame.style.cssText = "width:100%;height:54px;border:0";
              container.append(frame);
              if (apple) events.ready({ availablePaymentMethods: { applePay: window.eligible } });
              else events.availablepaymentmethodschange({ paymentMethods: { googlePay: { available: window.eligible } } });
            },
            destroy() {},
            availability(available) {
              events.availablepaymentmethodschange({ paymentMethods: { [apple ? "applePay" : "googlePay"]: { available } } });
            },
            click() {
              events.click({ expressPaymentType: method, resolve() {}, reject() { window.qa.rejected++; } });
            },
            cancel() { events.cancel(); },
            confirm() { return events.confirm({ paymentFailed() { window.qa.failed++; } }); },
          };
          return harness;
        },
      };
    },
    async createConfirmationToken() { return { confirmationToken: { id: "ctoken_localonly" } }; },
    async handleNextAction() { window.qa.actions++; return {}; },
  });
};

async function run(apple) {
  const method = apple ? "apple_pay" : "google_pay";
  const label = apple ? "Apple Pay" : "Google Pay";
  const selector = '[data-wallet="' + method + '"]';
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--disable-gpu", "--renderer-process-limit=2"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, reducedMotion: "reduce" });
    page.setDefaultTimeout(5500);
    const errors = [], orders = [];
    let enabled = false, both = false, eligible = true, loads = 0, fail = false, receipt = false, action = false;
    let orderSettings = {}, lastMethod = null, appleScriptLoads = 0, blockAppleScript = false;
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => {
      if (location.pathname === "/checkout") {
        localStorage.setItem("cubis-cart-products-v1", JSON.stringify([{ id: "cablu", quantity: 1 }]));
        const params = new URLSearchParams(location.search);
        localStorage.setItem("cubis-shop-cookie-consent-v1", JSON.stringify({ version: 1, necessary: true, preferences: params.has("remember") }));
        if (params.has("account")) localStorage.setItem("cubis-customer-session-v1", "fixture");
        else localStorage.removeItem("cubis-customer-session-v1");
        if (params.has("guest")) localStorage.setItem("cubis-guest-payment-v1", "card");
        else localStorage.removeItem("cubis-guest-payment-v1");
      }
    });
    await page.route("**/*", async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.href === "https://applepay.cdn-apple.com/jsapi/1.latest/apple-pay-sdk.js") {
        appleScriptLoads++;
        if (blockAppleScript) return route.abort();
        return route.fulfill({ contentType: "text/javascript", body:
          'customElements.define("apple-pay-button", class extends HTMLElement { connectedCallback() { this.textContent = "Apple Pay"; } });' });
      }
      if (url.href === sdk) {
        loads++;
        return route.fulfill({ contentType: "text/javascript", body: "window.eligible=" + eligible + ";(" + mock.toString() + ")();" });
      }
      if (url.href === "https://pay.google.com/gp/p/js/pay.js") {
        return route.fulfill({ contentType: "text/javascript", body: `
          window.google = { payments: { api: { PaymentsClient: class {
            constructor({environment}) { window.previewMode = environment; }
            createButton(opts) {
              const b = document.createElement("button");
              b.type = "button";
              b.onclick = opts.onClick;
              return b;
            }
            async loadPaymentData(data) { window.demoRequest = data; }
          } } } };` });
      }
      if (![host, "http://localhost:4173", "https://localhost:4173"].includes(url.origin)) return route.abort();
      if (url.pathname.startsWith("/shop-api/")) {
        const name = url.searchParams.get("action");
        const item = { id: "p1", slug: "cablu", name: "Cablu", price: 99.99, sku: "TEST", currency: "RON", is_active: true, stock_mode: "unlimited" };
        const payments = { card_enabled: true, cash_on_delivery_enabled: true, google_pay_enabled: both || (!apple && enabled),
          apple_pay_enabled: both || (apple && enabled), stripe_publishable_key: "pk_test_isolated", ...orderSettings };
        const shipping_methods = [{ id: "a", name: "Curier", cost: 25, is_active: true }, { id: "b", name: "Ridicare", cost: 0, is_active: true }];
        const data = {
          customerMe: { customer: { email: "qa@example.invalid" }, last_payment_method: lastMethod },
          customerAddresses: [],
          publicProductsPage: [item], publicCheckoutProducts: [item],
          publicShopConfig: { payments, shipping_methods, company: {} },
          publicPromotionQuote: { subtotal: 99.99, discount_total: req.postDataJSON()?.coupon_code ? 10 : 0 },
          publicCatalogFilters: { categories: [], brands: [], manufacturers: [] },
        };
        if (name === "createPublicOrder") errors.push("Ordinary checkout used for " + label);
        if (name === (apple ? "createApplePayOrder" : "createGooglePayOrder")) {
          orders.push(req.postDataJSON());
          data[name] = fail ? { payment_status: "failed" } : action ? { payment_status: "requires_action", client_secret: "test" } : { payment_status: "paid" };
        }
        if (name === (apple ? "applePayStatus" : "googlePayStatus")) {
          assert.match(req.postDataJSON().reference, /^[0-9a-f]{64}$/);
          data[name] = receipt ? { payment_status: "paid", order: { orderNumber: "CS-1000", total: 89.99 } } : { payment_status: "pending" };
        }
        return route.fulfill({ json: data[name] || {} });
      }
      if (req.method() !== "GET") return route.abort();
      let name = url.pathname.substring(1);
      if (["plata-finalizata", "checkout"].includes(name)) name += ".html";
      const file = path.resolve(root, name);
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.abort();
      return route.fulfill({ path: file, ...(name.endsWith(".mjs") ? { contentType: "application/javascript" } : {}) });
    });
    const load = async (query = "") => {
      await page.goto(host + "/checkout" + query);
      await page.locator("[data-checkout-form]").waitFor();
    };
    const choices = page.locator("[data-payment-methods] label");
    const wallet = choices.filter({ hasText: label });
    const ordinary = page.locator("[data-checkout-submit]:visible");
    const chosen = () => page.locator("[name=payment_method]:checked").inputValue();
    await load();
    assert.equal(loads, 0);
    assert.equal(await choices.count(), 2);
    enabled = true;
    eligible = false;
    const customOrder = ["cash_on_delivery", "apple_pay", "card", "google_pay"];
    orderSettings = { method_order: customOrder, first_order_method: method };
    await load();
    await page.waitForFunction(() => window.qa?.buttons.length > 0);
    assert.equal(await choices.count(), 2);
    assert.equal(await chosen(), "cash_on_delivery");
    eligible = true;
    both = true;
    const before = loads;
    await load();
    await page.waitForFunction(() => document.querySelectorAll("[data-payment-methods] label").length === 4);
    assert.equal(loads - before, 1, "Stripe.js is shared");
    assert.equal(await chosen(), method);
    assert.deepEqual(await choices.locator("input").evaluateAll(nodes => nodes.map(n => n.value)), customOrder);
    lastMethod = "card";
    await load("?account");
    await wallet.waitFor();
    assert.equal(await chosen(), "card", "Returning authenticated customer");
    lastMethod = null;
    for (const [query, expected] of [["?account", method], ["?guest", method], ["?guest&remember", "card"], ["?account&guest&remember", method]]) {
      await load(query);
      await wallet.waitFor();
      assert.equal(await chosen(), expected, query);
    }
    for (const id of ["apple_pay", "google_pay", "apple_pay"]) {
      await page.locator('[data-payment-methods] label:has(input[value="' + id + '"])').click();
      assert.deepEqual(await page.locator("[data-wallet]:not([inert])").evaluateAll(nodes => nodes.map(n => n.dataset.wallet)), [id, id]);
      assert.equal(await ordinary.count(), 0);
    }
    if (apple) {
      const eligibility = available => page.evaluate(value => {
        qa.buttons.find(b => b.config.paymentMethods.applePay === "auto").availability(value);
      }, available);
      await eligibility(false);
      assert.equal(await page.locator("[name=payment_method]:checked").count(), 0, "Never silently change payment");
      assert.equal(await ordinary.count(), 0);
      const picker = page.locator(".cs-checkout-summary .cs-wallet__picker");
      await picker.locator("summary").click();
      await picker.locator("[data-switch-payment=card]").click();
      await eligibility(true);
      assert.equal(await chosen(), "card", "A new choice survives temporary ineligibility");
      assert.equal(await ordinary.count(), 1);
      assert.equal(await picker.count(), 0);
      assert.equal(orders.length, 0);
    }
    both = false;
    orderSettings = {};
    console.log("PASS independent selection of both wallets, testing", label);
    for (const width of [1400, 390, 320]) {
      await page.setViewportSize({ width, height: 870 });
      await load();
      await wallet.waitFor();
      const count = width > 900 ? 1 : 2;
      assert.equal(await ordinary.count(), count);
      await wallet.click();
      assert.equal(await ordinary.count(), 0);
      await page.locator(selector + " iframe").last().waitFor();
      assert.equal(await page.locator(selector + ":not([inert]) iframe:visible").count(), count);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.equal(await page.evaluate(apple => qa.buttons.every(b => b.kind === "expressCheckout"
        && (apple ? b.config.buttonType.applePay === "plain" : b.config.buttonType.googlePay === "pay")
        && b.config.paymentMethods[apple ? "googlePay" : "applePay"] === "never" && b.options.currency === "ron" && b.options.amount === 12499), apple), true);
      await page.evaluate(() => { qa.buttons[0].click(); document.querySelector("form[data-checkout-form]").requestSubmit(); });
      assert.equal(await page.evaluate(() => qa.rejected), 1);
      await choices.nth(1).click();
      assert.equal(await ordinary.count(), count);
      await choices.first().click();
      assert.match(await ordinary.first().innerText(), /Continuă/);
      console.log("PASS method, eligibility, form validity, controls and layout at", width);
    }
    await wallet.click();
    for (const [field, value] of Object.entries({ customer_name: "Client local", customer_phone: "0700000000", customer_email: "qa@example.invalid", address: "Test 1", city: "Test" })) {
      await page.fill("input[name=" + field + "]", value);
    }
    await page.locator("[name=accept_terms]").check({ force: true });
    await page.locator("[data-shipping-methods] label").last().click();
    await page.fill("#checkout-coupon", "TEST");
    await page.click("[data-coupon-apply]");
    await page.waitForFunction(() => qa.buttons.every(b => b.options.amount === 8999));
    await page.evaluate(() => { qa.buttons[1].click(); qa.buttons[1].cancel(); });
    assert.equal(orders.length, 0);
    fail = true;
    await page.evaluate(() => { qa.buttons[1].click(); return qa.buttons[1].confirm(); });
    assert.equal(await page.evaluate(() => qa.failed), 1);
    assert.equal(orders[0].amount_minor, 8999);
    assert.equal(orders[0].payment_method, method);
    assert.equal(orders[0].shipping_method_id, "b");
    assert.equal(orders[0].coupon_code, "TEST");
    assert.equal(orders[0].accept_terms, true);
    fail = false;
    action = true;
    await page.evaluate(() => { qa.buttons[0].click(); void qa.buttons[0].confirm(); void qa.buttons[0].confirm(); });
    await page.waitForURL(new RegExp("plata-finalizata.*" + method + "#"));
    await page.getByText("Așteptăm confirmarea plății").waitFor();
    assert.equal(orders.length, 2);
    const cart = () => page.evaluate(() => JSON.parse(localStorage.getItem("cubis-cart-products-v1") || "[]"));
    assert.equal((await cart()).length, 1);
    receipt = true;
    await page.getByRole("link", { name: "Verifică din nou" }).click();
    await page.getByText("Comanda ta este confirmată!").waitFor();
    assert.equal((await cart()).length, 0);
    assert.deepEqual(errors, []);
    console.log("PASS delivery, coupon, cancel, decline, 3DS, double confirm, pending and verified receipt");
    enabled = false;
    const stripeLoads = loads;
    const previewOrigin = apple ? "https://localhost:4173" : "http://localhost:4173";
    await page.goto(previewOrigin + "/checkout");
    await page.locator("[data-checkout-form]").waitFor();
    assert.equal(await wallet.count(), 0);
    await page.fill("input[name=city]", "Brașov");
    await choices.nth(1).click();
    orderSettings = { method_order: customOrder, first_order_method: method };
    enabled = true;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await wallet.waitFor();
    assert.equal(await chosen(), "cash_on_delivery", "Late wallet loading must preserve manual choice");
    await wallet.click();
    const demo = page.locator(apple ? "apple-pay-button" : ".cs-wallet__demo button").last();
    await demo.waitFor();
    assert.equal(await page.locator(".cs-wallet__notice:visible").count(), 0);
    await demo.click();
    if (apple) {
      assert.equal(await demo.getAttribute("type"), "plain");
      assert.equal(await page.locator(".cs-wallet__unavailable:visible").count(), 0);
      assert.match(await page.locator(".cs-wallet__notice").last().innerText(), /Nu s-a trimis/);
      await demo.evaluate(button => { button.hidden = true; });
      await page.locator(".cs-checkout-bottom .cs-wallet__unavailable").getByText(/Apple Wallet/).waitFor();
    } else {
      const preview = await page.evaluate(() => [window.previewMode, window.demoRequest]);
      assert.equal(preview[0], "TEST");
      assert.equal(preview[1].transactionInfo.totalPrice, "124.99");
      assert.equal(preview[1].allowedPaymentMethods[0].tokenizationSpecification.parameters.gateway, "example");
      assert.equal(JSON.stringify(preview[1]).includes("Brașov"), false);
    }
    enabled = false;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await wallet.waitFor({ state: "detached" });
    assert.equal(await page.inputValue("input[name=city]"), "Brașov");
    if (apple) {
      both = enabled = true;
      orderSettings.cash_on_delivery_label = "Plată la livrare";
      const appleLoads = appleScriptLoads;
      for (const [width, next] of [[1400, "card"], [390, "cash_on_delivery"], [320, "google_pay"]]) {
        await page.setViewportSize({ width, height: 870 });
        await page.goto("http://localhost:4173/checkout");
        const area = page.locator(width > 900 ? ".cs-checkout-summary" : ".cs-checkout-bottom");
        const picker = area.locator(".cs-wallet__picker");
        await picker.waitFor();
        await page.fill("input[name=city]", "Brașov");
        if (width === 1400) {
          await page.fill("#checkout-coupon", "TEST");
          await page.click("[data-coupon-apply]");
        } else {
          assert.equal(await page.inputValue("#checkout-coupon"), "TEST");
          assert.equal(await page.locator("[data-coupon-apply]").innerText(), "Elimină");
        }
        await page.locator("[data-checkout-discount-row]").waitFor();
        const total = await page.locator("[data-checkout-total]").textContent();
        assert.equal(await chosen(), "apple_pay");
        assert.equal(await page.locator(".cs-wallet__unavailable:visible").count(), width > 900 ? 1 : 2);
        assert.match(await area.locator(".cs-wallet__explanation").innerText(), /HTTPS/);
        assert.equal(await ordinary.count(), 0);
        await picker.locator("summary").click();
        const alternatives = picker.locator("button");
        assert.deepEqual(await alternatives.evaluateAll(nodes => nodes.map(n => n.dataset.switchPayment)), customOrder.filter(m => m !== method));
        assert.equal(await alternatives.first().innerText(), "Plată la livrare");
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        await picker.locator('[data-switch-payment="' + next + '"]').click();
        assert.equal(await chosen(), next);
        assert.equal(await page.locator(".cs-wallet__picker[open]").count(), 0);
        if (next === "google_pay") {
          await area.locator("[data-google-pay]:not([inert]) .cs-wallet__demo button").waitFor();
          assert.equal(await ordinary.count(), 0);
        } else {
          assert.equal(await ordinary.count(), width > 900 ? 1 : 2);
          assert.match(await ordinary.first().innerText(), next === "card" ? /Continuă/ : /Trimite comanda/);
        }
        assert.equal(await page.inputValue("input[name=city]"), "Brașov");
        assert.equal(await page.inputValue("#checkout-coupon"), "TEST");
        assert.equal(await page.locator("[data-checkout-total]").textContent(), total);
      }
      assert.equal(appleScriptLoads, appleLoads, "HTTP preview skips the Apple SDK");
      both = false;
      blockAppleScript = true;
      orderSettings.card_enabled = false;
      await page.goto(previewOrigin + "/checkout");
      const fallback = page.locator(".cs-checkout-bottom .cs-wallet__unavailable");
      await fallback.getByText(/nu s-a încărcat/).waitFor();
      await fallback.locator("summary").press("Enter");
      assert.equal(await fallback.locator("button:visible").count(), 1);
      orderSettings.cash_on_delivery_enabled = false;
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await fallback.locator("summary").waitFor({ state: "hidden" });
      assert.equal(await chosen(), "apple_pay");
      console.log("PASS Apple Pay fallback, admin choices, alternate payments, retained checkout data and layout");
    }
    assert.equal(orders.length, 2);
    assert.equal(loads, stripeLoads);
    assert.deepEqual(errors, []);
    console.log("PASS loopback preview follows admin switch, TEST only, no order or Stripe request");
  } finally { await browser.close(); }
}
run(false).then(() => run(true)).catch(error => { console.error(error); process.exitCode = 1; });
