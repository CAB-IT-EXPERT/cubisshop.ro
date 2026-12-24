(() => {
  const panel = document.getElementById('tab-shop-delivery');
  const form = panel.querySelector('form');
  const { fields, changes, shippingText, request, preview: productTab } = window.cubisDelivery;
  const { categoryIconDraft } = window.cubisCatalog;
  const status = form.querySelector('[role=status]');
  const save = form.querySelector('[type=submit]');
  const reload = form.querySelector('[data-guide-reload]');
  const undo = form.querySelector('[data-guide-undo]');
  const toggle = form.querySelector('[data-guide-toggle]');
  const editor = form.querySelector('[data-guide-fields]');
  const preview = form.querySelector('#guide-preview');
  const previewLabel = toggle.innerHTML;
  const symbols = {
    ...Object.fromEntries(fields.map(({ key, glyph }) => [key, glyph])),
    edit: '<path d="M13 20h8M3 21l1-5L16.5 3.5a2.8 2.8 0 0 1 4 4L8 20l-5 1ZM14 6l4 4"/>',
    hide: '<path d="M3 3l18 18M10 5a12 12 0 0 1 12 7 19 19 0 0 1-3 4m-3 2c-6 3-11-1-14-6l4-5m4 3a3 3 0 0 0 4 4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.25"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    reset: '<path d="M3 4v6h6M3 10a9 9 0 1 1 2 8"/>',
    none: '<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
    error: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5m0 4v.25"/>',
  };
  const glyph = name => '<svg viewBox="0 0 24 24" aria-hidden="true">' + symbols[name] + '</svg>';
  let saved, draft, pending, busy, shipping, generation = 0;

  function drawIcon(host, key, symbol) {
    if (!symbol.uri) {
      host.innerHTML = glyph(symbol.cleared ? 'none' : key);
      return;
    }
    const image = new Image();
    image.alt = '';
    image.src = symbol.uri;
    if (symbol.key) image.className = 'guide-library-icon';
    host.replaceChildren(image);
  }

  const rows = fields.map(({ key, title, hint }) => {
    const row = document.createElement('div');
    row.className = 'guide-row';
    row.dataset.guide = key;
    row.innerHTML = `
      <div class="guide-symbol">
        <button type="button" class="guide-pick" aria-label="Alege iconița pentru ${title}" title="Alege iconița pentru ${title}">
          <span>${glyph(key)}</span><i>${glyph('edit')}</i>
        </button>
        <button type="button" class="guide-reset" aria-label="Revino la iconița implicită pentru ${title}" title="Revino la iconița implicită" hidden>${glyph('reset')}</button>
        <input type="file" accept="image/png,image/webp" hidden>
      </div>
      <input type="text" name="${key}_title" aria-label="Titlu pentru ${title}" placeholder="${title}" maxlength="60" autocomplete="off">
      <div class="guide-copy">
        <textarea name="${key}" aria-label="Descriere pentru ${title}" maxlength="300" rows="2"></textarea>
        <small aria-hidden="true"></small>
      </div>`;
    editor.append(row);
    const input = row.querySelector('textarea');
    const heading = row.querySelector('[type=text]');
    const pick = row.querySelector('.guide-pick');
    const file = row.querySelector('[type=file]');
    const reset = row.querySelector('.guide-reset');
    const counter = row.querySelector('small');
    input.placeholder = hint;
    function paint() {
      const symbol = draft.icons[key];
      drawIcon(pick.querySelector('span'), key, symbol);
      reset.hidden = !symbol.uri && !symbol.cleared;
    }
    function choose(symbol) {
      draft.icons[key] = symbol;
      paint();
      render();
    }
    pick.onclick = () => {
      const id = generation;
      window.SHOP_CATALOG.browseIcons(draft.icons[key], next => {
        if (id === generation) choose(next);
      }, file, draft.titles[key].trim() || title);
    };
    reset.onclick = () => { choose(categoryIconDraft()); pick.focus(); };
    file.onchange = async () => {
      const photo = file.files?.[0];
      file.value = '';
      if (!photo || !draft) return;
      const id = generation;
      busy = true;
      render('Se verifică imaginea…');
      try {
        const symbol = await window.SHOP_CATALOG.readIconFile(photo);
        if (id !== generation) return;
        busy = false;
        choose(symbol);
      } catch (error) {
        if (id !== generation) return;
        busy = false;
        render(error.message, 'error');
      }
    };
    heading.oninput = () => { draft.titles[key] = heading.value; render(); };
    input.oninput = () => { draft[key] = input.value; render(); };
    return { key, title, input, heading, pick, reset, counter, paint };
  });

  const screen = preview.querySelector('.guide-screen');
  const devices = preview.querySelectorAll('[data-guide-device]');
  const zoom = preview.querySelector('[data-guide-zoom]');
  let device = 'desktop', frame, actualSize = false;

  function updatePreview() {
    if (!frame || !draft) return;
    frame.contentWindow.postMessage(productTab.previewData(draft, shipping, device === 'desktop'), '*');
  }

  window.addEventListener('message', event => {
    if (!frame || event.source !== frame.contentWindow || event.data?.source !== 'delivery-height') return;
    const height = event.data.height;
    if (Number.isFinite(height) && height > 0 && height < 5000) frame.style.height = height + 'px';
  });

  function resizePreview() {
    const label = actualSize ? 'Încadrează' : 'Mărește la dimensiunea reală';
    zoom.setAttribute('aria-pressed', String(actualSize));
    zoom.setAttribute('aria-label', label);
    zoom.title = label;
    screen.scrollLeft = 0;
    frame.style.width = actualSize ? productTab.widths[device] + 'px' : '100%';
    devices.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.guideDevice === device)));
    updatePreview();
  }
  devices.forEach(button => {
    button.onclick = () => {
      device = button.dataset.guideDevice;
      actualSize = false;
      resizePreview();
    };
  });
  zoom.onclick = () => { actualSize = !actualSize; resizePreview(); };

  function showPreview(visible) {
    preview.hidden = !visible;
    toggle.setAttribute('aria-expanded', String(visible));
    toggle.innerHTML = visible ? glyph('hide') + 'Ascunde' : previewLabel;
    if (!visible) {
      screen.replaceChildren();
      frame = null;
      return;
    }
    frame = document.createElement('iframe');
    frame.title = 'Livrare și retur pe pagina de produs';
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.referrerPolicy = 'no-referrer';
    frame.onload = updatePreview;
    frame.srcdoc = productTab.html;
    screen.replaceChildren(frame);
    actualSize = false;
    resizePreview();
  }

  function render(message, state = '') {
    pending = saved && changes(saved, draft);
    updatePreview();
    for (const { input, heading, pick, reset, counter } of rows) {
      input.disabled = heading.disabled = pick.disabled = reset.disabled = busy || !saved;
      counter.textContent = input.value.length + ' / 300';
    }
    toggle.disabled = busy || !saved;
    save.disabled = busy || !pending;
    undo.hidden = busy || !pending;
    reload.hidden = state !== 'retry';
    status.dataset.state = state;
    status.innerHTML = glyph(state === 'success' ? 'check' : state ? 'error' : 'info');
    status.append(message || (pending ? 'Modificări nesalvate' : 'Câmpurile goale folosesc valorile implicite.'));
  }

  function restore() {
    draft = structuredClone(saved);
    for (const { key, input, heading, paint } of rows) {
      input.value = draft[key];
      heading.value = draft.titles[key];
      paint();
    }
  }

  async function sync(body) {
    const id = ++generation;
    busy = true;
    render(body ? 'Se salvează…' : 'Se încarcă…');
    try {
      const result = await request(window.AUTH.getToken(), body);
      if (id !== generation) return;
      saved = result;
      restore();
      busy = false;
      render(body ? 'Modificările au fost salvate.' : '', body ? 'success' : '');
    } catch (error) {
      if (id !== generation) return;
      busy = false;
      if (error.message.includes("No handler registered for 'delivery:request'")) {
        render('Închide complet Cubis Shop CRM și redeschide aplicația pentru a activa editorul.', 'error');
      } else {
        render(error.message.split('Error: ').pop(), 'retry');
      }
    }
  }

  toggle.onclick = () => showPreview(preview.hidden);
  undo.onclick = () => { restore(); render(); };
  form.onsubmit = event => {
    event.preventDefault();
    if (!save.disabled) void sync(pending);
  };
  reload.onclick = () => sync();
  function activate() {
    generation++;
    saved = draft = shipping = null;
    form.reset();
    device = 'desktop';
    rows[0].input.placeholder = fields[0].hint;
    showPreview(false);
    if (!panel.classList.contains('active') || !window.AUTH?.isAdmin?.()) return;
    void sync();
    const id = generation;
    window.SHOP_API.listShippingMethods().then(methods => {
      if (id !== generation) return;
      shipping = shippingText(methods);
      rows[0].input.placeholder = shipping;
      updatePreview();
    }).catch(() => { /* Keep the automatic shipping hint when the rates are unavailable. */ });
  }
  window.addEventListener('tab-change', activate);
  window.addEventListener('auth-change', activate);
})();
