// Local browser test. The browser never contacts the store or sends analytics.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
const host = "https://favorites.invalid";
const store = "cubis-favorite-products-v1";
const products = [
  ["a1", "cauciuc-tubeless", "CS-232", "Cauciuc tubeless 10 Inch 60/70-6.5 pentru trotinete electrice", "Cauciucuri tubeless", "anvelopa.jpg"],
  ["b2", "disc-de-frana", "CS-002", "Disc de frână pentru trotinetă electrică", "Discuri de frână", "real-disc-frana-140.jpg"],
  ["c3", "etrier", "CS-003", "Etrier de frână pentru trotinetă electrică", "Frâne", "real-etrier-kukirin.jpg"],
].map(([id, slug, sku, name, category_name, img], i) => ({
  id, slug, sku, name, category_name, price: 99.99 + i * 10, stock_quantity: 4,
  images: [{ url: host + "/" + img }],
}));
async function run(browser, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 852 }, hasTouch: width < 600, reducedMotion:"reduce" });
  const errors = [];
  let catalog = products.slice(0, 2), unavailable = false;
  await ctx.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== host) return route.abort();
    const action = url.searchParams.get("action");
    if (action) {
      if (action === "publicCatalogFilters") return route.fulfill({ json: { categories:[], brands:[], manufacturers:[
        {id:"m1",name:"KuKirin",is_active:1,logo_url:host+"/logo.svg"},{id:"m2",name:"Alternative",is_active:1}
      ] } });
      if (action === "publicProduct") return route.fulfill({json:catalog.find(row=>row.slug===url.searchParams.get("slug"))});
      if (action === "publicShopConfig") return route.fulfill({ json: { company:{}, shipping_methods:[], payments:{} } });
      if (action === "publicProductsPage") return route.fulfill({ json: { p: catalog, total: catalog.length, page_size:200 } });
      if (action === "publicCheckoutProducts") {
        if (unavailable) return route.fulfill({ status:503, json:{error:"offline"} });
        const ids = req.postDataJSON().ids;
        return route.fulfill({ json: products.filter(p => ids.includes(p.id) || ids.includes(p.slug)) });
      }
      return route.fulfill({ json: [] });
    }
    if(url.pathname==="/logo.svg") return route.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="32"><text x="0" y="23">KuKirin</text></svg>'});
    const filename = ({"/favorite":"favorite.html","/magazin":"magazin.html"})[url.pathname] || url.pathname.slice(1);
    const file = products.some(p=>p.images[0].url===url.href) ? path.join(root,"../shop-api/pdf-assets/invoice-products", filename) : path.join(root, filename);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({status:404});
    return route.fulfill({ path:file, ...(file.endsWith(".mjs") ? {contentType:"text/javascript"} : {}) });
  });
  const p = await ctx.newPage(), tab = await ctx.newPage();
  p.setDefaultTimeout(4000);
  p.on("pageerror", e=>errors.push(e.message));
  const page = host+"/favorite";
  await tab.goto(page);
  await tab.locator("[data-cookie-choice=reject]").click({timeout:4000});
  const seed = ids=>tab.evaluate(([k,arr])=>localStorage.setItem(k,JSON.stringify(arr)),[store,ids]);
  const check = async (count, label)=>{
    await p.waitForFunction(n=>document.querySelector("[data-favorite-count]")?.textContent === String(n) &&
      document.querySelectorAll("[data-favorite-card]").length === n &&
      (n ? document.querySelector("[data-favorites-summary]").textContent.startsWith("Ai "+n+" produs") : !document.querySelector("[data-favorites-empty]").hidden),
      count, {timeout:2600}).catch(async()=>{
        throw Error(label+" "+width+"px "+JSON.stringify(await p.evaluate(()=>[document.querySelector("[data-favorite-count]")?.textContent, document.querySelector("[data-favorites-summary]")?.textContent,document.querySelectorAll("[data-favorite-card]").length]))+" "+errors.join());
      });
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1), "horizontal overflow "+width);
    console.log("PASS",width,label);
  };
  await seed(["cauciuc-tubeless","b2"]);
  await p.goto(page);
  await check(2,"legacy database ID plus slug");
  await p.locator('[data-favorite-card="disc-de-frana"]').waitFor();
  await p.evaluate(()=>document.fonts.ready);
  const benefitCards = p.locator(".cs-catalog-trust > [role=listitem]");
  const benefitLayout = () => benefitCards.evaluateAll(cards => cards.map(card => {
    const icon = card.querySelector("i");
    const label = getComputedStyle(card.querySelector("b"));
    const bounds = card.getBoundingClientRect();
    const strip = card.parentElement.getBoundingClientRect();
    return {
      text: card.textContent,
      icon: icon.innerHTML,
      background: getComputedStyle(icon).backgroundImage,
      font: [label.fontSize, label.fontWeight],
      box: [bounds.x - strip.x, bounds.y - strip.y, bounds.width, bounds.height],
    };
  }));
  const favoritesBenefits = await benefitLayout();
  assert.equal(favoritesBenefits.length, 5);
  assert.equal(await benefitCards.locator("svg.cs-icon").count(), 5);
  assert.equal(await benefitCards.locator("small").count(), 0);
  if(process.env.CUBIS_TEST_SCREENSHOTS) await p.screenshot({path:path.join(process.env.CUBIS_TEST_SCREENSHOTS,"favorite-"+width+".png")});
  const first = p.locator('[data-favorite-card]').first();
  assert.equal(await first.locator('.cs-favorite-card__details').count(),0);
  assert.equal(await first.locator('.cs-favorite-card__price .cs-favorite-card__stock').innerText(),'În stoc');
  assert.equal(await first.locator('.cs-favorite-card__media a').getAttribute('href'),await first.locator('.cs-favorite-card__title').getAttribute('href'));
  const choice=first.locator('.cs-favorite-card__media .cs-favorite-card__select');
  await choice.click();
  assert.ok(await first.locator('[data-favorite-select]').isChecked());
  assert.ok(await p.locator('[data-add-selected]').isVisible() && await p.locator('[data-add-selected]').isEnabled());
  assert.equal(await p.locator('[data-selected-count]').innerText(),'1');
  assert.equal(await p.locator('[data-add-all-favorites]').isVisible(),false);
  if(process.env.CUBIS_TEST_SCREENSHOTS) await p.screenshot({path:path.join(process.env.CUBIS_TEST_SCREENSHOTS,"select-"+width+".png")});
  await p.locator('.cs-favorites-select-all').click();
  assert.equal(await p.locator('[data-favorite-select]:checked').count(),2);
  await p.locator('.cs-favorites-select-all').click();
  assert.equal(await p.locator('[data-favorite-select]:checked').count(),0);
  assert.equal(await p.locator('[data-add-all-favorites]').isVisible(),width<=600);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));
  await seed(["CS-232","a1","cauciuc-tubeless"]);
  await check(1,"cross-tab change and alias deduplication");
  await seed(["b2","cauciuc-tubeless"]);
  await check(2,"two items after second tab update");
  await p.locator('[data-favorite-remove="disc-de-frana"]').click();
  await check(1,"remove by resolved ID");
  await p.locator('[data-product-favorite="disc-de-frana"]').click();
  await check(2,"save through recommendations");
  catalog = [products[0],{...products[1],slug:"disc-nou"}];
  await p.reload();
  await check(2,"renamed slug after reload");
  await p.locator('[data-favorite-card="disc-nou"]').waitFor();
  await seed(["cauciuc-tubeless","etrier"]);
  await p.locator('[data-favorite-card="etrier"] .cs-favorite-card__price').waitFor();
  await check(2,"recover an item missing from cached catalog");
  await seed(["cauciuc-tubeless","retired"]);
  await p.locator('[data-favorite-card="retired"] [data-favorite-remove]').waitFor();
  await check(2,"unlisted favorite remains removable");
  assert.equal(await p.locator('[data-favorite-card="retired"] [data-product-add]').count(),0);
  await p.locator('[data-favorite-remove="retired"]').click();
  await check(1,"only the removed item disappears");
  unavailable = true;
  await seed(["cauciuc-tubeless","c3"]);
  await p.reload();
  await p.locator("[data-favorite-retry]").waitFor();
  await check(2,"network failure keeps both favorites");
  unavailable = false;
  await p.locator("[data-favorite-retry]").click();
  await p.locator('[data-favorite-card="etrier"] .cs-favorite-card__price').waitFor();
  await check(2,"retry recovers the product");
  await p.evaluate(k=>{localStorage.removeItem(k);window.dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true}));},store);
  await check(0,"back from cache");
  assert.deepEqual(await benefitLayout(), favoritesBenefits, "empty favorites keep the same benefits");
  await tab.close();
  await p.bringToFront();
  assert.equal(await p.locator("[data-add-all-favorites]").isVisible(),false);
  catalog=products.map((row,i)=>({...row,category_id:i===2?"other":"similar",
    manufacturer_id:i===1?"m2":"m1",manufacturer_name:i===1?"Alternative":"KuKirin",brands:[{name:"KuKirin"}]}));
  await p.goto(host+"/produs.html?slug=cauciuc-tubeless");
  const media=p.locator("[data-related-grid] .cs-product-card__media");
  await media.waitFor();
  const trail = p.locator("main .cs-breadcrumb");
  const trailStyles = () => trail.locator("a").evaluateAll(links => links.map(link => {
    const style = getComputedStyle(link);
    return [style.fontSize, style.fontWeight, style.color, getComputedStyle(link, "::before").content];
  }));
  const productTrailStyles = await trailStyles();
  assert.ok(await trail.isVisible());
  assert.equal(productTrailStyles.length, 2);
  assert.notEqual(productTrailStyles[0][2], productTrailStyles[1][2]);
  const benefits = p.locator(".cs-product-actions + [data-product-benefits] > [role=listitem]");
  const benefitLabels = await benefits.locator("b").allTextContents();
  assert.deepEqual(benefitLabels, [
    "Livrare în 24–48h", "Plată card / ramburs", "Retur în 14 zile", "Suport dedicat"
  ]);
  assert.equal(await benefits.locator("svg.cs-icon").count(), 4);
  const typography = await benefits.locator("b").evaluateAll(labels => labels.map(label => {
    const style = getComputedStyle(label);
    return [style.fontSize, style.fontWeight];
  }));
  assert.deepEqual(typography, Array(4).fill([width <= 520 ? "12px" : "14px", "700"]));
  const boxes = await benefits.evaluateAll(items => items.map(el => ({
    x: el.offsetLeft, y: el.offsetTop, height: el.offsetHeight, overflow: el.scrollWidth > el.clientWidth
  })));
  assert.equal(boxes[0].y, boxes[1].y);
  assert.equal(boxes[0].x, boxes[2].x);
  assert.equal(boxes[2].y, boxes[3].y);
  assert.ok(boxes[0].x < boxes[1].x && boxes[0].y < boxes[2].y);
  assert.ok(boxes.every(box => box.height === 54 && !box.overflow), `compact benefits at ${width}px`);
  assert.deepEqual(await media.evaluate(el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).backgroundImage,getComputedStyle(el.querySelector("a")).mixBlendMode]),["rgb(255, 255, 255)","none","normal"]);
  const brand=p.locator("[data-product-brand] a");
  assert.equal(await brand.getAttribute("href"),"/magazin?manufacturer=m1");
  await brand.locator("img").click({timeout:18000});
  await p.waitForURL(host+"/magazin?manufacturer=m1");
  const titles=p.locator("[data-catalog-grid] .cs-product-card__title");
  await titles.first().waitFor();
  assert.ok(await trail.isVisible(), `catalog navigation visible at ${width}px`);
  assert.deepEqual(await trailStyles(), productTrailStyles);
  assert.deepEqual((await titles.allTextContents()).map(s=>s.trim()).sort(),[products[0].name,products[2].name].sort());
  assert.deepEqual(await benefitLayout(), favoritesBenefits, `favorites and catalog benefits at ${width}px`);
  assert.deepEqual(await benefitCards.locator("b").allTextContents(), ["Produse verificate", ...benefitLabels]);
  assert.equal(await benefitCards.locator("svg.cs-icon").count(), 5);
  assert.equal(await p.locator(".cs-catalog-trust small, main [data-legal-notice]").count(), 0);
  assert.ok(await benefitCards.evaluateAll(items => items.every(item =>
    item.scrollWidth <= item.clientWidth && item.scrollHeight <= item.clientHeight
  )), `catalog benefits fit at ${width}px`);
  console.log("PASS",width,"white related photo and manufacturer across categories, excluding compatibility alone");
  assert.deepEqual(errors,[]);
  await ctx.close();
}
(async()=>{
  const browser=await chromium.launch({channel:"chrome",headless:true,args:["--disable-gpu","--renderer-process-limit=2"]});
  try { for(const w of [390,1440,320]) await run(browser,w); } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
