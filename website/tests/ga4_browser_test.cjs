// Local application integration. All HTTP is intercepted, including every Google and Stripe request.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const site = "https://cubisshop.ro";
const root = path.resolve(__dirname, "..");
const one = { id:"p-1", sku:"CS-QA", name:"Cablu albastru", slug:"cablu", price:99.99, currency:"RON",
  is_active:true, stock_mode:"tracked", stock_quantity:2, images:[], variants:[] };
const orderItem = { product_id:one.id, quantity:1, product_name:one.name, line_total:99.99, discounted_line_total:89.99 };
const basket = { order_number:"CS-1000", total:114.99, shipping_cost:25, vat_total:19.96, items:[orderItem] };
const card = { orderNumber:"CS-1001", total:114.99, shippingCost:25, vatTotal:19.96,
  items:[{id:one.id, name:one.name, quantity:1, discountedLineTotal:89.99}] };

(async () => {
  // Optional integration with the official JS. Never allow a collection request
  // out of the isolated context. Only this public, read-only tag download is live.
  const liveTag = process.argv.includes("--verify-gtag");
  let script = "/* isolated tag */";
  if (liveTag) {
    const response = await fetch("https://www.googletagmanager.com/gtag/js?id=G-G53K8BVJED");
    assert.ok(response.ok);
    script = await response.text();
  }
  const b = await chromium.launch({channel:"chrome", headless:true, args:["--disable-gpu","--renderer-process-limit=2"]});
  try {
    const context = await b.newContext({ reducedMotion:"reduce", serviceWorkers:"block" });
    const page = await context.newPage();
    page.setDefaultTimeout(3900);page.setDefaultNavigationTimeout(5800);
    const errors = [], events = [], created = [], collected = [];
    let gaScripts = 0, allowContact = false, paid = false;
    page.on("pageerror", e => errors.push(e.message));
    await context.exposeBinding("reportEvent", (_, ...args) => { if (args[0] === "event") events.push(args.slice(1)); });
    await context.addInitScript(() => {
      const q = window.dataLayer = [];
      q.push = entry => { if (entry?.[0] === "event") window.reportEvent(...entry); return Array.prototype.push.call(q, entry); };
      document.addEventListener("click", e => {
        if (e.target.closest('a[href^="tel:"],a[href*="wa.me/"]')) e.preventDefault();
      }, true);
    });
    await context.route("**/*", async r => {
      const url = new URL(r.request().url()), name = url.searchParams.get("action");
      if (url.hostname === "www.googletagmanager.com") {
        assert.equal(url.searchParams.get("id"), "G-G53K8BVJED");
        gaScripts++;
        return r.fulfill({ contentType:"application/javascript",body:script });
      }
      if (liveTag && url.pathname.endsWith("/collect")) {
        for (const body of (r.request().postData() || "").split("\n")) {
          const packet = new URLSearchParams(url.search.slice(1) + "&" + body);
          if (packet.has("en")) collected.push(Object.fromEntries(packet));
        }
        return r.fulfill({status:204,headers:{"access-control-allow-origin":site}});
      }
      if (url.origin !== site) return r.abort();
      if (url.pathname.startsWith("/shop-api/")) {
        const responses = {
          publicProductsPage:{p:[one],total:1}, publicProduct:one, publicCheckoutProducts:[one], publicProductReviews:[],
          publicShopConfig:{payments:{card_enabled:true,cash_on_delivery_enabled:true},company:{phone:"+40700000000",whatsapp_number:"40700000000"},
            shipping_methods:[{id:"A",name:"Curier",cost:25,is_active:true}]},
          publicCatalogFilters:{categories:[],brands:[],manufacturers:[]}, publicFreeShippingBanners:[],
          publicPromotionQuote:{subtotal:99.99,discount_total:10},
          sendContactMessage:{ success:allowContact }, subscribePublicNewsletter:{success:true},
          stripeCheckoutStatus:{payment_status:paid?"paid":"unpaid",order:card},
          googlePayStatus:{payment_status:paid?"paid":"failed",order:{...card,orderNumber:"CS-1002"}},
          applePayStatus:{payment_status:paid?"paid":"failed",order:{...card,orderNumber:"CS-1003"}},
        };
        if (name === "createPublicOrder") {
          const method = r.request().postDataJSON().payment_method;
          created.push(method);
          responses[name] = method === "cash_on_delivery" ? {...basket,payment_method:method,payment_status:"pending"}
            : {...basket,order_number:"CS-1001",payment_method:method,stripe_checkout_url:site+"/plata-finalizata?session_id=cs_test_mock"};
        }
        return r.fulfill({json:responses[name] || {}});
      }
      assert.equal(r.request().method(),"GET");
      const route = url.pathname.replace(/^\/|\/$/g,"") || "index";
      const file = path.resolve(root,route.startsWith("magazin/produs/")?"produs.html":path.extname(route)?route:route+".html");
      if (!file.startsWith(root+path.sep) || !fs.existsSync(file)) return r.abort();
      return r.fulfill({path:file,...(file.endsWith(".mjs")?{contentType:"application/javascript"}:{})});
    });
    const goto = path => page.goto(site+path);
    const count = key => events.filter(([n])=>n===key).length;
    const event = key => events.find(([n])=>n===key)?.[1];
    const wait = async (name,n=1) => page.waitForFunction(([name,n])=>window.dataLayer?.filter(v=>v[1]===name).length>=n,[name,n]);
    const product = "/magazin/produs/cablu/";
    await goto(product+"?utm_source=newsletter&token=secret-private&srsltid=AfmBO_qa-1");
    await page.locator("#main [data-main-add]").waitFor();
    await page.click("[data-cookie-choice=reject]");
    await page.click("[data-main-favorite]");
    assert.equal(gaScripts,0);
    assert.deepEqual(events,[]);
    await page.evaluate(()=>window.dispatchEvent(new Event("cubis:open-consent")));
    await page.check("[name=cookie-analytics]",{force:true});
    await page.click("[data-cookie-choice=customize]");
    await wait("view_item");
    assert.equal(count("add_to_wishlist"),0);
    assert.equal(gaScripts,1);
    const pageUrl = await page.evaluate(()=>window.dataLayer.find(v=>v[0]==="config")[2].page_location);
    assert.equal(pageUrl,site+product+"?utm_source=newsletter&srsltid=AfmBO_qa-1");
    await page.click("[data-main-favorite]");
    await page.click("[data-main-favorite]");
    await page.click("[data-main-add]");
    await wait("add_to_cart");
    assert.equal(count("add_to_wishlist"),1);
    assert.equal(event("add_to_cart").items[0].item_id,one.id);
    assert.equal(event("add_to_cart").value,99.99);
    await goto("/cos");
    await wait("view_cart");
    await page.click("[data-cart-increase]");
    await page.click("[data-cart-decrease]");
    await wait("remove_from_cart");
    assert.equal(count("add_to_cart"),2);
    console.log("PASS opt-in, no retroactive click, clean campaign, product, favorites, cart quantity");
    const submit = async method => {
      await goto("/checkout");
      await wait("begin_checkout");
      await page.locator('[data-payment-methods] label:has(input[value="'+method+'"])').click();
      for (const [field,value] of Object.entries({customer_name:"Client local",customer_phone:"0700000000",customer_email:"qa@example.invalid",address:"Test 1",city:"Brașov"})) {
        await page.fill("input[name="+field+"]",value);
      }
      await page.locator("[name=accept_terms]").evaluate(el => {if (!el.checked) el.click()});
      await page.locator("[data-checkout-submit]:visible").first().click();
      await page.waitForURL(/plata-finalizata/);
    };
    await submit("cash_on_delivery");
    await page.getByText("CS-1000",{exact:false}).first().waitFor();
    assert.equal(count("purchase"),1);
    const cod = event("purchase");
    assert.equal(cod.transaction_id,"CS-1000");
    assert.equal(cod.order_total,114.99);
    assert.equal(Math.round((cod.value+cod.shipping+cod.tax)*100),11499);
    assert.equal(cod.items[0].price,cod.value);
    assert.equal(cod.payment_type,"cash_on_delivery");
    await page.reload();
    assert.equal(count("purchase"),1);
    await goto(product);
    await page.click("[data-main-add]");
    await wait("add_to_cart");
    await submit("card");
    await page.getByText("Așteptăm confirmarea plății").waitFor();
    assert.equal(count("purchase"),1);
    paid=true;
    await page.reload();
    await wait("purchase");
    assert.equal(count("purchase"),2);
    const confirmed = events.filter(([key])=>key==="purchase")[1][1];
    assert.equal(confirmed.payment_type,"card");
    assert.equal(confirmed.transaction_id,"CS-1001");
    assert.equal(confirmed.order_total,114.99);
    await page.reload();
    await page.getByText("Comanda ta este confirmată!").waitFor();
    assert.equal(count("purchase"),2);
    assert.deepEqual(created,["cash_on_delivery","card"]);
    for (const [i, method] of ["google_pay","apple_pay"].entries()) {
      const ref = (i ? "b" : "a").repeat(64);
      const receipt = "/plata-finalizata?metoda="+method+"#"+ref;
      await page.evaluate(([key,ref])=>sessionStorage.setItem("cubis-last-checkout-v1",
        JSON.stringify({payment_method:"card",[key+"_reference"]:ref})), [method,ref]);
      paid=false;
      await goto(receipt);
      await page.getByText("Plata nu a fost finalizată").first().waitFor();
      assert.equal(count("purchase"),2+i);
      paid=true;
      await page.reload();
      await wait("purchase");
      assert.equal(events.filter(([name])=>name==="purchase").at(-1)[1].payment_type, method);
      await page.reload();
      await page.getByText("Comanda ta este confirmată!").waitFor();
      assert.equal(count("purchase"),3+i);
    }
    console.log("PASS Google Pay and Apple Pay failed, confirmed, reload");
    if (liveTag) {
      const sales = collected.filter(p=>p.en==="purchase");
      assert.ok(collected.some(p=>p.en==="view_item" && p.dl===pageUrl));
      assert.equal(sales.length,4,JSON.stringify(collected.map(p=>p.en)));
      for (const [i,p] of sales.entries()) {
        assert.equal(p.tid,"G-G53K8BVJED");
        assert.equal(p["ep.transaction_id"],"CS-100"+i);
        assert.equal(p["ep.payment_type"],[...created,"google_pay","apple_pay"][i]);
        assert.equal(p.cu,"RON");
        assert.equal(Number(p["epn.order_total"]),114.99);
        assert.equal(Math.round((Number(p["epn.value"])+Number(p["epn.shipping"])+Number(p["epn.tax"]))*100),11499);
        assert.match(p.pr1,/idp-1/);
      }
      console.log("PASS intercepted official GA4 payloads for all four payment methods, no network upload");
    }
    assert.equal(count("add_payment_info"),2);
    assert.equal(count("add_shipping_info"),2);
    console.log("PASS COD immediately on acceptance, card on paid, no duplicates, VAT, discount, shipping, final RON values");
    await goto("/contact");
    await page.click("[data-direct-phone]");
    await page.click("[data-direct-whatsapp]");
    await page.fill("[name=full_name]","Client local");
    await page.fill(".cs-contact-field input[name=email]","qa@example.invalid");
    await page.selectOption("select[name=subject]",{index:1});
    await page.fill("[name=message]","secret-private: contact only");
    await page.click(".cs-contact-submit");
    await page.locator(".cs-contact-status.is-error").waitFor();
    assert.equal(count("contact_email"),0);
    allowContact=true;
    await page.click(".cs-contact-submit");
    await wait("contact_email");
    await page.locator('label:has([name=channel][value=whatsapp])').click();
    await page.fill("[name=full_name]","Client local");
    await page.selectOption("select[name=subject]",{index:1});
    await page.fill("[name=message]","secret-private: WhatsApp only");
    await page.click(".cs-contact-submit");
    await wait("contact_whatsapp");
    for (const key of ["contact_email","contact_whatsapp","phone_click","whatsapp_click"]) assert.equal(count(key),1,key);
    await goto("/");
    await page.fill("#newsletter-email","qa@example.invalid");
    await page.click("[data-newsletter-form] button[type=submit]");
    await wait("newsletter_signup");
    assert.doesNotMatch(JSON.stringify(events),/secret-private|qa@example|07000000|cs_test_mock|Client local/);
    await goto(product);
    await wait("view_item");
    await page.evaluate(()=>window.dispatchEvent(new Event("cubis:open-consent")));
    await page.click("[data-cookie-choice=reject]");
    const before = events.length;
    await page.click("[data-main-favorite]");
    assert.equal(await page.evaluate(()=>window["ga-disable-G-G53K8BVJED"]),true);
    assert.equal(events.length,before);
    assert.deepEqual(errors,[]);
    if (liveTag) assert.deepEqual(collected.flatMap(p => Object.entries(p).filter(([,v])=>/secret-private|qa@example|07000000|cs_test_mock|Client local|[ab]{64}/.test(v)).map(([k,v])=>[p.en,k,v])), []);
    console.log("PASS contact success/error, direct actions, newsletter, privacy, withdrawal", [...new Set(events.map(([k])=>k))]);
  } finally { await b.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
