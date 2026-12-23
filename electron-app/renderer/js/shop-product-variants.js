// The first selected image is the cover. Use stable image keys until the gallery is saved.
window.createVariantEditor = function createVariantEditor(host, product, gallery, esc) {
  const warehouse = () => document.getElementById('shop-smartbill-product-warehouse').value;
  const inputValue = id => document.getElementById('shop-product-' + id)?.value || '';
  let attribute = product?.variants?.[0]?.attribute || '';
  const variants = (product?.variants || []).map(row => ({
    id: row.id, value: row.value, sku: row.sku || '', price: row.price ?? '', images: [...row.image_ids],
    color: row.color || '', mode: row.image_ids.length ? 'photos' : row.color ? 'color' : 'text',
  }));
  let active = 0;
  let expanded = variants.length > 0;
  const summary = () => variants.length
    ? (attribute.trim() || 'Atribut') + ' · ' + variants.length + (variants.length === 1 ? ' opțiune' : ' opțiuni')
    : 'Culoare, mărime sau configurația unui set';
  let timer;
  const palette = [["Negru","#20232B"],["Gri","#9FA9B7"],["Alb","#FFFFFF"],["Bej","#DDC8A8"],["Roșu","#E73942"],["Portocaliu","#FF821D"],["Galben","#FFD047"],["Verde","#169769"],["Turcoaz","#18BFC7"],["Albastru","#1671DE"],["Mov","#8358D4"],["Roz","#F18DAF"]];
  const paths = {
    photos: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m4 18 5-4 3 2 4-5 5 5"/>',
    color: '<path d="M12 3a9 9 0 1 0 0 18c4 0-1-5 3-5h2a5 5 0 0 0 4-5c0-4-4-8-9-8Z"/><circle cx="7" cy="11" r=".75"/><circle cx="11" cy="7" r=".75"/><circle cx="16" cy="9" r=".75"/>',
    text: '<path d="M5 8V5h14v3m-7-3v14m-4 0h8"/>',
    next: '<path d="m9 6 6 6-6 6"/>',
    layers: '<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
    plus: '<path d="M5 12h14M12 5v14"/>',
    remove: '<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    star: '<path d="m12 2 3.1 6.3 7 1-5 4.9 1.1 6.8-6.2-3.2L5.8 21 7 14.2 2 9.3l7-1z"/>',
    price: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="12" cy="12" r="3"/>',
    sku: '<path d="M5 8h16M3 16h16M10 3 6 21M18 3l-4 18"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
  };
  const icon = name => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
  const image = key => gallery().find(item => item.key === key);
  const title = (row, index) => row.value.trim() || 'Opțiunea ' + (index + 1);
  function lookup() {
    clearTimeout(timer);
    const status = host.querySelector('[data-lookup]');
    const row = variants[active];
    if (!status || !row) return;
    const sku = row.sku.trim();
    const warehouseId = warehouse();
    const show = (text, kind = '') => { status.textContent = text; status.className = kind; };
    if (!sku) return show('Fără SKU propriu se folosește SKU-ul produsului și același stoc.');
    if (!warehouseId) return show('Alege gestiunea SmartBill din partea de sus a formularului.', 'error');
    show('Se verifică în SmartBill…');
    timer = setTimeout(async () => {
      const current = () => status.isConnected && sku === row.sku.trim() && warehouse() === warehouseId;
      try {
        const result = await window.SHOP_API.lookupSmartBillSku(sku, warehouseId);
        if (!current()) return;
        if (result.status === 'verified' && result.match?.id && result.match.code === sku) {
          show(`SmartBill · ${result.match.name} · ${result.stock?.quantity ?? 0} buc. în stoc`, 'ok');
        } else show(result.status === 'ambiguous' ? 'Mai multe produse au acest SKU în SmartBill.' : 'SKU negăsit în SmartBill. Verifică literele și cifrele.', 'error');
      } catch {
        if (current()) show('SmartBill nu a răspuns. Verificarea se reia la salvare.', 'error');
      }
    }, 500);
  }
  function render() {
    const row = variants[active];
    for (const variant of variants) variant.images = variant.images.filter(key => image(key));
    const mode = row?.mode;
    const add = `<button type="button" class="pv-add" data-add-option ${variants.length >= 60 ? 'disabled' : ''}>${icon('plus')} Adaugă opțiune</button>`;
    host.innerHTML = `<div class="pv-heading">
      <button type="button" data-toggle aria-expanded="${expanded}"><i>${icon('layers')}</i><span>Opțiuni produs<small>${esc(summary())}</small></span>${row ? icon('down') : ''}</button>
      ${add}</div>
      ${expanded && row ? `<div class="pv-editor">
        <aside class="pv-side"><label><span class="pe-label">${icon('layers')}Atribut afișat în magazin</span><input data-attribute maxlength="48" value="${esc(attribute)}" placeholder="Ex. Configurație set"></label>
        <div class="pv-tabs">${variants.map((item, index) => {
          const photo = item.mode === 'photos' && image(item.images[0]);
          return `<button type="button" data-variant-tab="${index}" aria-pressed="${index === active}">${photo ? `<img alt="" src="${esc(photo.preview)}">` : item.mode === 'color' && item.color ? `<b style="background:${esc(item.color)}"></b>` : `<b>${index + 1}</b>`}<span>${esc(title(item, index))}</span>${icon('next')}</button>`;
        }).join('')}</div>
        </aside><div class="pv-detail"><div class="pv-fields">
          <label><span class="pe-label">${icon('text')}Denumire opțiune</span><input data-field="value" maxlength="96" value="${esc(row.value)}" placeholder="Ex. 2 acumulatori + încărcător"></label>
          <label><span class="pe-label">${icon('price')}Preț în lei · opțional</span><input data-field="price" inputmode="decimal" value="${esc(String(row.price))}" placeholder="${esc(inputValue('price') || 'Prețul produsului')}"></label>
          <label><span class="pe-label">${icon('sku')}SKU · opțional</span><input data-field="sku" maxlength="80" value="${esc(row.sku)}" placeholder="${esc(inputValue('sku') || 'SKU-ul produsului')}"></label>
          <button type="button" data-delete-option aria-label="Elimină opțiunea" title="Elimină opțiunea">${icon('remove')}</button>
        </div>
        <p data-lookup role="status"></p>
        <div class="pv-display"><strong>Afișare în magazin</strong><div class="pv-modes">
          ${[['photos','Fotografii'],['color','Culoare'],['text','Doar text']].map(([key,label]) => `<button type="button" data-mode="${key}" aria-pressed="${mode === key}">${icon(key)}${label}</button>`).join('')}
        </div></div>
        ${mode === 'color' ? `<div class="pv-palette">
          ${palette.map(([name,color])=>`<button type="button" data-color="${color}" style="background:${color}" title="${name}" aria-label="${name}" aria-pressed="${row.color === color}"></button>`).join('')}
          <label class="pv-custom"><input type="color" data-custom value="${esc(row.color || '#087FF5')}"><span>${esc(row.color || 'Personalizată')}</span></label>
        </div>` : mode === 'text' ? '<p>Se afișează doar denumirea opțiunii. Galeria produsului rămâne neschimbată.</p>' : `
        <div class="pv-photos-label">${row.images.length ? 'Steaua indică fotografia principală. Apasă pe altă stea pentru a o schimba.' : 'Selectează una sau mai multe fotografii din galerie.'}</div>
        <div class="pv-photos">${gallery().map((item, index) => {
          const picked = row.images.indexOf(item.key);
          return `<div data-picked="${picked >= 0}">
            <button type="button" data-photo="${index}" aria-pressed="${picked >= 0}" aria-label="Fotografia ${index + 1}"><img alt="" src="${esc(item.preview)}">${picked >= 0 ? icon('check') : ''}</button>
            ${picked >= 0 ? `<button type="button" data-cover="${index}" aria-label="Fotografia ${index + 1} principală" aria-pressed="${picked === 0}" title="Alege ca principală">${icon('star')}</button>` : ''}
          </div>`;
        }).join('') || '<span>Adaugă fotografii în galeria de mai sus.</span>'}</div>`}
      </div></div>` : ''}`;
    lookup();
  }
  host.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    const d = button.dataset;
    const row = variants[active];
    const adding = 'addOption' in d || ('toggle' in d && !row);
    if (adding) {
      variants.push({ value: '', sku: '', price: '', images: [], color: '', mode: /culoare|culori/i.test(attribute) ? 'color' : 'photos' });
      active = variants.length - 1;
      expanded = true;
    } else if ('toggle' in d) expanded = !expanded;
    else if ('variantTab' in d) active = Number(d.variantTab);
    else if ('mode' in d) row.mode = d.mode;
    else if ('color' in d) {
      const match = palette.find(([,hex]) => hex === d.color);
      if (!row.value || palette.some(([label]) => label === row.value)) row.value = match[0];
      row.color = d.color;
    } else if ('deleteOption' in d) {
      variants.splice(active, 1);
      active = Math.max(0, Math.min(active, variants.length - 1));
      if (!variants.length) attribute = '';
      expanded = variants.length > 0;
    } else if ('photo' in d || 'cover' in d) {
      const key = gallery()[Number(d.photo ?? d.cover)].key;
      if ('cover' in d) row.images = [key, ...row.images.filter(k => k !== key)];
      else row.images = row.images.includes(key) ? row.images.filter(k => k !== key) : [...row.images, key];
    }
    render();
    host.querySelector('[data-variant-tab][aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (adding) host.querySelector(attribute ? '[data-field="value"]' : '[data-attribute]').focus();
  };
  host.oninput = ({ target }) => {
    if ('custom' in target.dataset) {
      variants[active].color = target.value.toUpperCase();
      target.nextElementSibling.textContent = variants[active].color;
      host.querySelectorAll('[data-color]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.color === variants[active].color)));
      return;
    }
    if ('attribute' in target.dataset) {
      attribute = target.value;
      host.querySelector('[data-toggle] small').textContent = summary();
    }
    const field = target.dataset.field;
    if (!field) return;
    const row = variants[active];
    row[field] = target.value;
    if (field === 'value') host.querySelector('[data-variant-tab][aria-pressed=true] span').textContent = title(row, active);
    if (field === 'sku' || field === 'price') lookup();
  };
  host.onchange = event => { if ('custom' in event.target.dataset) render(); };
  function payload() {
    const used = new Set();
    return variants.map((row, i) => {
      const value = row.value.trim();
      const price = String(row.price).trim().replace(',', '.');
      function fail(message) {
        active = i;
        expanded = true;
        render();
        host.scrollIntoView({ block: 'center' });
        throw new Error(message);
      }
      if (!attribute.trim() || !value) fail('Completează atributul și denumirea fiecărei opțiuni.');
      if (used.has(value.toLowerCase())) fail('Fiecare opțiune trebuie să aibă o denumire distinctă.');
      used.add(value.toLowerCase());
      if (price && (!/^\d{1,10}(?:\.\d{1,2})?$/.test(price) || Number(price) <= 0)) fail('Completează un preț pozitiv, cu maximum două zecimale.');
      if (row.sku.trim() && !warehouse()) fail('Alege gestiunea SmartBill pentru SKU-ul opțiunii.');
      if (row.mode === 'color' && !row.color) fail('Alege culoarea opțiunii.');
      return { color: row.mode === 'color' ? row.color : null, id: row.id, attribute: attribute.trim(), value, price: price || null, sku: row.sku.trim() || null,
        image_indices: (row.mode === 'photos' ? row.images : []).map(key => gallery().findIndex(item => item.key === key)).filter(index => index >= 0) };
    });
  }
  return { render, payload, lookup };
};
