import { renderCategoryCard, data, commerce, safeUrl, previewUrl, escapeHtml, icon, initShell, productCard, PREVIEW_DEMO } from "./cubis-storefront.mjs?v=20261224-5";
import { startHero } from "./cubis-hero.mjs?v=20261223-2";
import { bindNewsletter } from "./cubis-newsletter.mjs";

const mode = new URLSearchParams(location.search).get('cubisPreview');
const preview = (mode === 'hero' || mode === 'page') && (parent !== window || !!window.ReactNativeWebView);
const heroOnly = preview && mode === 'hero';
const shellPromise = heroOnly ? null : initShell({ active: "home", preview });

// Drafts exist only in this embedded document. Never put them into the URL, storage or the public API.
function connectPreview(section, render, select, replay, stepSlide, setEditing) {
  let demo, pendingTest = 0, timeout, editing = false;
  const cancel = () => { pendingTest++; clearTimeout(timeout); cancelAnimationFrame(demo); };
  function turn(delta) {
    cancel();
    if (!heroOnly) window.scrollTo({top:0, behavior:'instant'});
    stepSlide(delta);
  }
  for (const type of ['wheel','touchstart','pointerdown','keydown']) {
    window.addEventListener(type, cancel, {passive:true});
  }
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  function demonstrate(action) {
    cancel();
    if (motion.matches) return;
    window.scrollTo({top:0, behavior:'instant'});
    if (action === 'replay') return replay();
    if (heroOnly) document.body.classList.add('cs-scroll-sample');
    // Scroll the actual page under its sticky header and return to the start.
    const distance = heroOnly ? Math.min(256,section.offsetHeight*.42) : Math.min(document.documentElement.scrollHeight - innerHeight,
      section.offsetTop + section.offsetHeight * .64 - (document.querySelector('[data-site-header]')?.offsetHeight || 0));
    const start = performance.now();
    function step(now) {
      const t = Math.min(1, (now - start) / 3600);
      window.scrollTo({top:distance * (.5 - .5 * Math.cos(2 * Math.PI * t)), behavior:'instant'});
      if (t < 1 && !motion.matches) demo = requestAnimationFrame(step);
    }
    demo = requestAnimationFrame(step);
  }
  const native = window.ReactNativeWebView;
  const send = payload => {
    const message = { source: 'cubis-preview', ...payload };
    if (native) native.postMessage(JSON.stringify(message));
    else parent.postMessage(message, '*');
  };
  document.documentElement.classList.add('cs-preview');
  if (heroOnly) document.body.classList.add('cs-only-hero');
  let hideDestination;
  const destination = document.createElement('output');
  destination.className = 'cs-link-preview';
  destination.hidden = true;
  section.append(destination);
  for (const type of ['click', 'auxclick', 'submit']) {
    document.addEventListener(type, event => {
      if (event.target.closest('.cs-slides')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const action = event.target.closest('.cs-hero__actions a');
      if (action) {
        const url = action.getAttribute('href');
        const text = url.replace(/^tel:/,'Apel către ').replace(/^mailto:/,'E-mail către ').replace(/^https:\/\/wa.me\/(\d+).*$/,'WhatsApp către +$1');
        destination.textContent = 'Previzualizare · ' + text;
        destination.hidden = false;
        clearTimeout(hideDestination);
        hideDestination = setTimeout(()=>destination.hidden=true,3200);
      }
    }, true);
  }
  const handle = event => {
    if (!native && event.source !== parent) return;
    let data = event.data;
    if (native && typeof data === 'string') {
      try { data = JSON.parse(data); } catch { return; }
    }
    if (data?.source !== 'cubis-editor') return;
    if (heroOnly && data.action === 'editing') {
      editing = data.value === true;
      return setEditing(editing);
    }
    if (data.action === 'previous' || data.action === 'next') return turn(data.action === 'next' ? 1 : -1);
    if (data.action === 'scroll' || data.action === 'replay') return demonstrate(data.action);
    if (!Number.isInteger(data.index) || data.index < 0 || data.index > 4) return;
    if (data.draft) {
      cancel();
      if (heroOnly) window.scrollTo({top:0,behavior:'instant'});
      render(data.draft, data.index, (index,user) => send({index,user}));
      if (editing) setEditing(true);
      if (data.testTransition && !heroOnly && !motion.matches) {
        const run = pendingTest;
        const images = section.querySelectorAll('.cs-hero__visual img');
        const ready = [images[data.index], images[(data.index+1)%images.length]].map(img=>img?.decode?.());
        Promise.allSettled(ready).then(()=>{
          if (run === pendingTest) timeout = setTimeout(()=>turn(1),750);
        });
      }
    } else { cancel(); window.scrollTo({top:0,behavior:'instant'}); select(data.index); }
  };
  window.addEventListener('message', handle);
  if (native) document.addEventListener('message', handle);
  new ResizeObserver(() => send({ height: section.offsetHeight })).observe(section);
  motion.addEventListener('change', () => send({reduced:motion.matches}));
  send({ready:true, reduced:motion.matches});
}

function renderIcons() {
  document.querySelectorAll("[data-icon]").forEach(node => { node.innerHTML = icon(node.dataset.icon); });
  document.querySelectorAll("[data-guide-icon]").forEach(node => { node.innerHTML = icon(node.dataset.guideIcon); });
  const newsletter = document.querySelector("[data-newsletter-icon]");
  if (newsletter) newsletter.innerHTML = icon("mail");
}

function renderHero() {
  const host = document.querySelector("[data-hero-products]");
  if (!host) return;
  host.innerHTML = `<svg class="cs-hero__mobile-art" viewBox="0 550 941 800" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><image href="/assets/cubis-home-hero-mobile.png" width="941" height="1672" /></svg>`;

  const benefitHost = document.querySelector("[data-home-benefits]");
  const benefits = [
    ["truck", "Livrare rapidă", "în toată România"],
    ["rotate", "Retur 14 zile", "fără bătăi de cap"],
    ["lock", "Plată securizată", "100% sigur"],
    ["headset", "Suport clienți", "Luni–Vineri · 09:00–18:00"],
  ];
  benefitHost.innerHTML = benefits.map(([name, title, detail]) => `<span>${icon(name)}<b>${title}</b><small>${detail}</small></span>`).join("");
  benefitHost.lastElementChild.querySelector("small").setAttribute("data-phone-hours", "");
}

function renderDepartments(categories, products) {
  const host = document.querySelector("[data-home-categories]");
  const roots = categories.filter(row => !row.parent_id);
  if (!roots.length) return;
  const byId = new Map(categories.flatMap(row => [row.id, row.slug].filter(Boolean).map(key => [String(key), row])));
  const fallback = new Map();
  for (const product of products) {
    if (!product.imageUrl) continue;
    for (const id of new Set([product.category_id || product.categorySlug, ...(product.category_ids || [])])) {
      let row = byId.get(String(id));
      const visited = new Set();
      while (row?.parent_id && !visited.has(row)) {
        visited.add(row);
        row = byId.get(String(row.parent_id));
      }
      if (row && !fallback.has(row)) fallback.set(row, product.imageUrl);
    }
  }
  host.innerHTML = roots.map(row => {
    const url = previewUrl("/magazin?category=" + encodeURIComponent(row.id || row.slug));
    const alternative = fallback.has(row) && safeUrl(fallback.get(row));
    return `<a href="${escapeHtml(url)}">
      <div data-category-card="${escapeHtml(row.id || row.slug)}" data-product-photo="${escapeHtml(alternative || "")}"></div>
      <strong>${escapeHtml(row.name)}</strong>${icon("chevron")}
    </a>`;
  }).join("");
  for (const card of host.querySelectorAll("[data-category-card]")) {
    renderCategoryCard(card, byId.get(card.dataset.categoryCard));
  }
  host.closest("section").hidden = false;
}

function renderProducts(products) {
  const orderBy = (rows, metric) => rows.map((product, index) => ({ product, index }))
    .sort((first, second) => {
      const left = metric(first.product);
      const right = metric(second.product);
      if (left === null && right === null) return first.index - second.index;
      if (left === null) return 1;
      if (right === null) return -1;
      return right - left || first.index - second.index;
    }).map(row => row.product);
  const featuredRows = orderBy(products, product => product.viewCount).slice(0, 20);
  const recentRows = orderBy(products, product => {
    const timestamp = Date.parse(String(product.createdAt || "").replace(" ", "T"));
    return Number.isFinite(timestamp) ? timestamp : null;
  }).slice(0, 20);
  const featuredHost = document.querySelector("[data-home-featured]");
  const newHost = document.querySelector("[data-home-new]");
  const empty = `<div class="cs-empty-state">${icon("package")}<strong>Catalogul nu conține încă produse publice</strong><p>Secțiunea se completează automat când produsele sunt activate în API.</p></div>`;
  featuredHost.innerHTML = featuredRows.length ? featuredRows.map(product => productCard(product)).join("") : empty;
  newHost.innerHTML = recentRows.length ? recentRows.map(product => productCard(product)).join("") : empty;
  document.querySelectorAll("[data-product-carousel]").forEach((section, index) => bindProductCarousel(section, index));
  commerce.sync();
}

function bindProductCarousel(section, carouselIndex = 0) {
  const AUTO_SCROLL_DURATION = 900;
  const MANUAL_SCROLL_DURATION = 450;
  const CAROUSEL_STAGGER = 1000;
  const AUTO_SCROLL_REST = 1100;
  const rail = section.querySelector(".cs-product-grid--carousel");
  const controls = section.querySelector(".cs-carousel-controls");
  const previous = section.querySelector("[data-carousel-prev]");
  const next = section.querySelector("[data-carousel-next]");
  const count = section.querySelector("[data-carousel-count]");
  const progress = section.querySelector("[data-carousel-progress]");
  const cards = [...rail.querySelectorAll(":scope > .cs-product-card")];
  const cardCount = cards.length;
  if (!cardCount) {
    controls.hidden = true;
    return;
  }
  cards.forEach(card => {
    const clone = card.cloneNode(true);
    clone.classList.add("is-carousel-clone");
    clone.setAttribute("aria-hidden", "true");
    clone.inert = true;
    clone.querySelectorAll("a, button, input, select, textarea, [tabindex]").forEach(control => control.setAttribute("tabindex", "-1"));
    rail.append(clone);
  });

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const paused = new Set();
  let autoTimer = 0;
  let resumeTimer = 0;
  let normalizeTimer = 0;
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
    const overflowing = hasOverflow();
    const index = logicalIndex();
    controls.hidden = !overflowing;
    count.textContent = `${String(index + 1).padStart(2, "0")} / ${String(cardCount).padStart(2, "0")}`;
    previous.disabled = !overflowing;
    next.disabled = !overflowing;
    progress.style.transform = `scaleX(${(index + 1) / cardCount})`;
  };

  const normalizeLoop = () => {
    const cycle = cycleWidth();
    if (!cycle) return;
    if (rail.scrollLeft >= cycle - 1) rail.scrollLeft %= cycle;
    update();
  };
  const cancelAnimation = () => {
    animationVersion += 1;
    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    rail.classList.remove("is-carousel-animating");
  };
  const animateTo = (target, duration) => {
    cancelAnimation();
    const version = animationVersion;
    const start = rail.scrollLeft;
    const distance = target - start;
    if (!distance || reducedMotion.matches || duration <= 0) {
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
        const eased = 1 - (1 - elapsed) ** 3;
        rail.scrollLeft = start + distance * eased;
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
  const move = async (direction, duration = AUTO_SCROLL_DURATION) => {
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
    const target = (rawIndex + direction) * unit;
    if (await animateTo(target, duration)) normalizeLoop();
  };

  const scheduleAuto = delay => {
    clearTimeout(autoTimer);
    if (reducedMotion.matches || paused.size || document.hidden || !hasOverflow()) return;
    autoTimer = setTimeout(async () => {
      if (paused.size || document.hidden) return;
      await move(1, AUTO_SCROLL_DURATION);
      scheduleAuto(AUTO_SCROLL_REST);
    }, delay);
  };
  const pause = reason => {
    paused.add(reason);
    clearTimeout(autoTimer);
    clearTimeout(resumeTimer);
    if (reason !== "visibility") cancelAnimation();
  };
  const resume = (reason, delay = AUTO_SCROLL_REST) => {
    paused.delete(reason);
    clearTimeout(resumeTimer);
    if (!paused.size) resumeTimer = setTimeout(() => scheduleAuto(delay), 220);
  };
  const manualMove = direction => {
    pause("manual");
    void move(direction, MANUAL_SCROLL_DURATION).finally(() => resume("manual", AUTO_SCROLL_REST));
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
  rail.addEventListener("touchend", () => resume("touch", AUTO_SCROLL_REST), { passive: true });
  rail.addEventListener("wheel", () => {
    pause("wheel");
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => resume("wheel", AUTO_SCROLL_REST), 1400);
  }, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause("visibility");
    else resume("visibility", 1000 + carouselIndex * CAROUSEL_STAGGER);
  });
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) pause("motion");
    else resume("motion", 1000 + carouselIndex * CAROUSEL_STAGGER);
  });
  new ResizeObserver(update).observe(rail);
  update();
  scheduleAuto(1000 + carouselIndex * CAROUSEL_STAGGER);
}

function bindManufacturers() {
  const host = document.querySelector("[data-home-brands]");
  const section = host.closest("section");
  const manual = matchMedia("(pointer: coarse), (prefers-reduced-motion: reduce)");
  let makers = [];
  let last = "";
  const render = () => {
    const slot = parseFloat(getComputedStyle(host).getPropertyValue("--brand-slot")) || 180;
    const width = slot * makers.length;
    const moving = !manual.matches && width > host.clientWidth;
    const signature = JSON.stringify([moving, slot, makers.map(row => [row.id, row.name, row.logo_url])]);
    if (last === signature) return;
    last = signature;
    const group = copy => makers.map(row => {
      const url = previewUrl(`/magazin?manufacturer=${encodeURIComponent(row.id)}#catalog`);
      return `<a class="cs-brand-strip__logo" href="${escapeHtml(url)}" ${copy ? 'tabindex="-1"' : ""}><img src="${escapeHtml(safeUrl(row.logo_url))}" alt="${escapeHtml(row.name)}" width="130" height="52" decoding="async"></a>`;
    }).join("");
    host.innerHTML = makers.length ? `<div class="cs-brand-strip__track${moving ? " is-moving" : ""}" style="--brand-duration:${Math.round(width / 40)}s">
      <div class="cs-brand-strip__group">${group(false)}</div>
      ${moving ? `<div class="cs-brand-strip__group" aria-hidden="true">${group(true)}</div>` : ""}
    </div>` : "";
  };
  document.addEventListener("cubis:manufacturers", ({detail}) => {
    makers = detail;
    section.hidden = !makers.length;
    render();
  });
  manual.addEventListener("change", render);
  new ResizeObserver(render).observe(host);
}

async function initialize() {
  renderIcons();
  renderHero();
  startHero(preview ? connectPreview : undefined);
  if (heroOnly) {
    data.filters().then(filters=>renderDepartments(filters.categories || [],[])).catch(()=>{});
    return;
  }
  bindManufacturers();
  if (!preview) bindNewsletter({ previewDemo: PREVIEW_DEMO });
  try {
    const [{ filters }, products] = await Promise.all([shellPromise, data.catalog()]);
    renderDepartments(filters.categories || [], products);
    renderProducts(products);
    if (location.hash === "#brands-title") {
      await document.fonts.ready;
      requestAnimationFrame(() => document.getElementById("brands-title").scrollIntoView({ block: "center", behavior: "instant" }));
    }
  } catch (error) {
    document.querySelectorAll(".cs-loading-card").forEach(node => {
      node.className = "cs-empty-state";
      node.innerHTML = `${icon("info")}<strong>Catalogul nu a putut fi încărcat</strong><p>${escapeHtml(error.message)}</p><button type="button" onclick="location.reload()">Încearcă din nou</button>`;
    });
  }
}

initialize();
