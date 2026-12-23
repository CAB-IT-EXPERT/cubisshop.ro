const api = 'https://cubisshop.ro/shop-api/';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function paintText(host, text, ranges = [], original = false) {
  const split = original ? text.indexOf('accesoriile') : -1;
  const points = new Set([0, text.length]);
  if (split > 0) points.add(split);
  if (!Array.isArray(ranges)) ranges = [];
  for (const r of ranges) {
    if (Number.isInteger(r?.start) && Number.isInteger(r.end) && r.start >= 0 && r.end <= text.length) {
      points.add(r.start); points.add(r.end);
    }
  }
  host.replaceChildren();
  const offsets = [...points].sort((a,b)=>a-b);
  for (let i=0; i<offsets.length-1; i++) {
    const start = offsets[i];
    if (start === split) host.append(document.createElement('br'));
    const range = ranges.find(r => r?.start <= start && r.end > start);
    const piece = text.slice(start,offsets[i+1]);
    if (!range && !(split > 0 && start >= split)) {
      host.append(piece);
      continue;
    }
    const node = document.createElement('span');
    node.className = 'cs-banner-text';
    node.textContent = piece;
    if (/^#[0-9a-f]{6}$/i.test(range?.color)) node.style.color = range.color;
    else if (split > 0 && start >= split) node.style.color = 'var(--cs-blue-600)';
    if (Number.isInteger(range?.size) && range.size>=60 && range.size<=200) node.style.fontSize = range.size + '%';
    host.append(node);
  }
}

// Animate entire slides. The navigation and benefits stay outside both moving layers.
function animateSlides(from, to, type, duration, direction) {
  if (!from || !to.animate || reduced.matches || type === 'none') return [];
  let incoming = [{opacity:0},{opacity:1}];
  let outgoing = [{opacity:1},{opacity:1}];
  if (type === 'slide' || type === 'vertical') {
    const move = n => ({transform:'translate' + (type === 'slide' ? 'X' : 'Y') + '(' + n * 100 + '%)',opacity:1});
    incoming = [move(direction),move(0)];
    outgoing = [move(0),move(-direction)];
  } else if (type === 'wipe') {
    incoming = [{clipPath:direction > 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}];
  } else if (type === 'zoom') {
    incoming = [{transform:'scale(1.13)', opacity:0},{transform:'scale(1)',opacity:1}];
  }
  const opts = {duration, easing:'cubic-bezier(.42,0,.2,1)'};
  return [from.animate(outgoing,opts),to.animate(incoming,opts)];
}

function displayCopy(section, copy, standard = true) {
  const title = section.querySelector('#home-title, .cs-hero__measure-title');
  const lead = section.querySelector('.cs-hero__lead');
  const actions = section.querySelector('.cs-hero__actions');
  paintText(title, copy.title, copy.styles?.title, standard && copy.title==='Tot ce ai nevoie pentru accesoriile și piesele tale.');
  paintText(lead, copy.description, copy.styles?.description);
  lead.hidden = !copy.description;
  const links = copy.buttons.slice(0, 2).flatMap(({ label, url, icon, iconPosition }) => {
    url = String(url).trim();
    if (!url || /[\s\\\u0000-\u001f\u007f]|%0[ad]/i.test(url)) return [];
    const external = /^https?:\/\/[^/?#@]+(?:[/?#]|$)/i.test(url);
    const phone = /^tel:\+?\d{7,15}$/i.test(url);
    const email = /^mailto:[a-z0-9_+.'-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(url);
    if (!/^\/(?!\/)/.test(url) && !phone && !email && !external) return [];
    const link = document.createElement('a');
    link.className = 'cs-button cs-button--primary';
    link.href = url;
    if (external && link.origin !== location.origin) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    link.textContent = label;
    if (icon !== 'none') {
      const marker = document.createElement('span');
      marker.setAttribute('aria-hidden', 'true');
      if (typeof icon === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(icon)) {
        marker.className = 'cs-action-icon';
        marker.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><use href="/assets/cubis-hero-icons.svg#'+icon+'"/></svg>';
      } else marker.textContent = '→';
      if (iconPosition === 'start') {
        marker.classList.add('cs-icon-start');
        link.prepend(marker);
      } else link.append(marker);
    }
    return [link];
  });
  actions.replaceChildren(...links);
  actions.hidden = !links.length;
}

function carousel(section, slides, common, autoplay, interval, transition, initial = 0, notify) {
  const grid = section.querySelector('.cs-hero__grid');
  const visual = section.querySelector('.cs-hero__visual');
  const copy = grid.querySelector('.cs-hero__copy');
  const original = grid.cloneNode(true);
  const stack = document.createElement('div');
  stack.className = 'cs-scenes';
  const type = transition?.type || 'fade';
  const ms = transition?.durationMs;
  const duration = Number.isInteger(ms) && ms>=100 && ms<=3000 ? ms : 550;
  // All scenes share one grid cell. Even the longest personalized text reserves
  // its space throughout the transition, without moving the benefits strip.
  const phone = matchMedia('(max-width: 768px)');
  const light = slide=>phone.matches && slide.mobileLayout ? slide.mobileLayout==='above' : slide.image==='original';
  const scenes = slides.map(slide=>{
    const scene = document.createElement('div');
    const standard = slide.image === 'original';
    scene.className = 'cs-slide';
    scene.classList.toggle('cs-stock-art',standard);
    scene.classList.toggle('cs-slide--original',light(slide));
    const block = copy.cloneNode(true);
    displayCopy(block, slide.copy || common, light(slide));
    const art = visual.cloneNode(standard);
    art.removeAttribute('data-hero-products');
    art.removeAttribute('aria-live');
    scene.append(block,art);
    stack.append(scene);
    return scene;
  });
  const controls = document.createElement('div');
  controls.className = 'cs-slides';
  controls.innerHTML = '<div class="cs-slides__dots"></div><div class="cs-slides__nav">' +
    ['Anterior','Următor'].map((name, i) =>
      '<button type="button" aria-label="'+name+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+
      ['m15 6-6 6 6 6','m9 6 6 6-6 6'][i]+'"/></svg></button>').join('') +
    '</div><span class="cs-slides__status" aria-live="polite"></span>';
  const [back, next] = controls.querySelectorAll('button');
  const dots = controls.firstElementChild;
  const controller = new AbortController();
  const on = (target, event, fn) => target.addEventListener(event, fn, {signal: controller.signal});
  let index = -1, timer, touch, hovering = false, focus = false, animations = [], pending = 0;
  let finish = 0, editing = false;
  const queue = () => {
    clearTimeout(timer);
    if (autoplay && !editing && !controls.hidden && !reduced.matches && !hovering && !focus && !document.hidden)
      timer = setTimeout(() => select(index + 1, false), interval * 1000 + Math.max(0,finish-performance.now()));
  };
  const photos = slides.map(({image}, i) => {
    const photo = document.createElement('img');
    photo.alt = '';
    photo.draggable = false;
    photo.fetchPriority = i === initial ? 'high' : 'auto';
    photo.src = image === 'original' ? '/assets/cubis-home-hero-desktop.png' :
      notify && image.startsWith('data:image/') ? image : api + 'uploads/hero/' + image + '.jpg';
    photo.onerror = () => {
      if (controller.signal.aborted) return;
      photo.dataset.failed = 'true';
      dots.children[i].hidden = true;
      controls.hidden = photos.filter(img=>!img.dataset.failed).length < 2;
      if (i===index) select(i+1,false);
    };
    scenes[i].querySelector('.cs-hero__visual').append(photo);
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.setAttribute('aria-label', 'Banner ' + (i + 1));
    dot.onclick = () => select(i);
    dots.append(dot);
    return photo;
  });
  const cancel = () => { animations.forEach(a=>a.cancel()); animations=[]; finish=0; };
  function select(n, user = true) {
    if (controller.signal.aborted) return;
    if (photos.every(img => img.dataset.failed)) return destroy();
    const direction = n < index ? -1 : 1;
    let target = (n + slides.length) % slides.length;
    while (photos[target].dataset.failed) target = (target + direction + slides.length) % slides.length;
    const run = ++pending;
    if (target === index) return queue();
    if (index >= 0 && !photos[target].complete && photos[target].decode) {
      clearTimeout(timer);
      const resume = () => { if (pending === run && (user || !editing)) select(n,user); };
      for (const event of ['load','error']) photos[target].addEventListener(event,resume,{once:true,signal:controller.signal});
      return;
    }
    const from = scenes[index];
    cancel();
    index = target;
    photos.forEach((photo,i)=>{
      const active = i === index;
      const scene = scenes[i];
      scene.classList.toggle('is-current',active);
      scene.inert = !active;
      const title = scene.querySelector('h1,.cs-hero__measure-title');
      if (active !== (title.tagName === 'H1')) {
        const heading = document.createElement(active?'h1':'div');
        if (active) heading.id = 'home-title';
        else heading.className = 'cs-hero__measure-title';
        heading.append(...title.childNodes);
        title.replaceWith(heading);
      }
      photo.classList.toggle('is-current',active);
      dots.children[i].setAttribute('aria-current',String(active));
    });
    controls.hidden = photos.filter(img=>!img.dataset.failed).length < 2;
    controls.classList.toggle('on-light',light(slides[index]));
    animations = animateSlides(from,scenes[index],type,duration,direction);
    if (animations.length) finish = performance.now() + duration;
    if (user) controls.lastElementChild.textContent = (slides[index].copy || common).title;
    notify?.(index,user);
    queue();
  }
  function destroy() {
    clearTimeout(timer);
    cancel();
    rail.disconnect();
    cancelAnimationFrame(railFrame);
    controller.abort();
    section.classList.remove('has-carousel');
    section.removeAttribute('aria-roledescription');
    grid.replaceWith(original);
  }
  copy.remove();
  visual.replaceWith(stack);
  grid.insertBefore(controls, grid.querySelector('[data-home-benefits]'));
  section.classList.add('has-carousel');
  if (slides.length > 1) section.setAttribute('aria-roledescription', 'carusel');
  back.onclick = () => select(index - 1);
  next.onclick = () => select(index + 1);
  on(phone,'change',()=>{
    cancel();
    scenes.forEach((scene,i)=>{
      const standard = light(slides[i]);
      scene.classList.toggle('cs-slide--original',standard);
      displayCopy(scene,slides[i].copy || common,standard);
    });
    controls.classList.toggle('on-light',light(slides[index]));
    queue();
  });
  on(reduced, 'change', ()=>{ cancel(); queue(); });
  on(document, 'visibilitychange', queue);
  on(grid, 'mouseenter', () => { hovering = true; queue(); });
  on(grid, 'mouseleave', () => { hovering = false; queue(); });
  on(grid, 'focusin', () => { focus = true; queue(); });
  on(grid, 'focusout', e => { focus = grid.contains(e.relatedTarget); queue(); });
  on(grid, 'keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      select(index + (e.key === 'ArrowRight' ? 1 : -1));
    }
  });
  on(grid, 'touchstart', e => { touch = e.touches.length === 1 ? e.touches[0] : null; });
  on(grid, 'touchend', e => {
    if (!touch) return;
    const dx = touch.clientX - e.changedTouches[0].clientX;
    const dy = touch.clientY - e.changedTouches[0].clientY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) select(index + Math.sign(dx));
    touch = null;
  });
  const benefits = grid.querySelector('[data-home-benefits]');
  const reserve = () => {
    const bottom = parseFloat(getComputedStyle(benefits).marginBottom) || 0;
    grid.style.setProperty('--cs-rail', (bottom + benefits.offsetHeight + controls.offsetHeight) + 'px');
  };
  // The preview also observes the hero. Finish measuring before changing its height.
  let railFrame;
  const rail = new ResizeObserver(() => {
    cancelAnimationFrame(railFrame);
    railFrame = requestAnimationFrame(reserve);
  });
  rail.observe(benefits);
  rail.observe(controls);
  select(initial, false);
  reserve();
  return { destroy, select, step:delta=>select(index+delta),
    setEditing(value) { if (editing !== value) { editing = value; queue(); } }
  };
}

// Keep the copy, controls and benefits in the normal flow. Only the artwork moves.
function bannerEffects(section, effects = {}) {
  const { scroll, enter, intensity, duration } = effects || {};
  const speed = scroll === 'fixed' ? 1 : scroll === 'parallax' ?
    Math.max(1, Math.min(Number(intensity) || 40, 100)) * .008 : 0;
  const zoom = enter === 'zoom-in' || enter === 'zoom-out';
  if (!speed && !zoom) return;
  const header = document.querySelector('[data-site-header]');
  const mobile = matchMedia('(max-width: 768px)');
  const controller = new AbortController();
  const options = { passive:true, signal:controller.signal };
  let frame = 0;
  function paint() {
    frame = 0;
    const rect = section.getBoundingClientRect();
    const edge = Math.max(0, header?.getBoundingClientRect().bottom || 0);
    // Never expose a gap above the image, including when mobile copy is taller.
    const delta = Math.min(rect.height, Math.max(0, edge - rect.top));
    const art = mobile.matches ? section.querySelector('.cs-slide--original .cs-hero__visual, .cs-hero:not(.has-carousel) .cs-hero__visual') : null;
    const offset = art ? Math.max(0, edge - art.getBoundingClientRect().top) : delta;
    section.style.setProperty('--cs-bg-shift', delta * speed + 'px');
    section.style.setProperty('--cs-art-shift', Math.min(offset, rect.height) * speed + 'px');
  }
  function schedule() {
    if (!frame && !reduced.matches) frame = requestAnimationFrame(paint);
  }
  function replay() {
    section.removeAttribute('data-zoom');
    if (!zoom || reduced.matches || controller.signal.aborted) return;
    section.style.setProperty('--cs-zoom-time', Math.max(1, Math.min(Number(duration) || 5, 30)) + 's');
    void section.offsetWidth;
    section.dataset.zoom = enter;
  }
  function sync() {
    section.classList.toggle('cs-has-depth', !!speed && !reduced.matches);
    if (speed) schedule();
    const first = section.querySelector('.cs-hero__visual img.is-current');
    if (zoom && first && !first.complete) first.addEventListener('load', replay, {once:true,signal:controller.signal});
    else replay();
  }
  let sizes;
  if (speed) {
    window.addEventListener('scroll', schedule, options);
    window.addEventListener('resize', schedule, options);
    sizes = new ResizeObserver(schedule);
    sizes.observe(section);
    if (header) sizes.observe(header);
  }
  reduced.addEventListener('change', sync, options);
  sync();
  return { replay, destroy() {
    controller.abort();
    sizes?.disconnect();
    cancelAnimationFrame(frame);
    section.classList.remove('cs-has-depth');
    section.removeAttribute('data-zoom');
    for (const prop of ['--cs-bg-shift','--cs-art-shift','--cs-zoom-time']) section.style.removeProperty(prop);
  } };
}

export function startHero(preview) {
  const section = document.querySelector('.cs-hero');
  if (!section) return;
  const original = section.querySelector('.cs-hero__copy').cloneNode(true);
  let active, motion, version, loading = false;
  const valid = c => c && typeof c.title === 'string' && typeof c.description === 'string' &&
    Array.isArray(c.buttons) && c.buttons.every(b => typeof b?.label === 'string' && typeof b.url === 'string');
  function render({ common, slides, autoplay, interval, effects, transition }, initial = 0, notify) {
    if (!valid(common) || !Array.isArray(slides) || slides.length > 5 ||
        !slides.every(s => typeof s?.image === 'string' && (s.image === 'original' || /^[a-f0-9]{32}$/.test(s.image) ||
          (notify && /^data:image\/(?:png|jpeg|webp);base64,/.test(s.image))) && (s.copy === null || valid(s.copy)))) return;
    motion?.destroy();
    active?.destroy();
    active = null;
    section.querySelector('.cs-hero__copy').replaceWith(original.cloneNode(true));
    if (slides.length && !(slides.length === 1 && slides[0].image === 'original' && slides[0].mobileLayout !== 'overlay')) {
      active = carousel(section, slides, common, autoplay === true,
        Number.isInteger(interval*10) && interval >= 1 && interval <= 3600 ? interval : 7, transition, initial, notify);
    } else displayCopy(section, slides[0]?.copy || common);
    motion = bannerEffects(section, effects);
  }
  if (preview) {
    preview(section, render, index => active?.select(index), () => motion?.replay(),
      delta => active?.step(delta), value => active?.setEditing(value));
    return;
  }
  async function refresh() {
    if (loading) return;
    loading = true;
    try {
      const response = await fetch(api + 'hero-api.php', { cache:'no-store', credentials:'omit', signal:globalThis.AbortSignal?.timeout?.(8000) });
      if (!response.ok) return;
      const { common, slides, autoplay, interval, effects, transition, version: next } = await response.json();
      if (!next || next === version) return;
      render({ common, slides, autoplay, interval, effects, transition });
      version = next;
    } catch { /* The original hero stays usable when offline. */ }
    finally { loading = false; }
  }
  refresh();
  window.addEventListener('pageshow', e => { if (e.persisted) refresh(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
}
