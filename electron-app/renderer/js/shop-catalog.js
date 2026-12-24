(function () {
  const { definitions, sorting, statuses, indexCatalog, filterCatalog, deletionNote } = window.cubisCatalog;
  const byId = id => document.getElementById(id);
  const keys = Object.keys(definitions);
  const prefix = { categories: 'category', brands: 'brand', manufacturers: 'manufacturer' };
  const paths = {
    categories: 'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M3 10h18',
    brands: 'M3 4h9l9 9-8 8-10-10z M8 8h.1 M16 3l6 6',
    manufacturers: 'M3 21V9l6 3V9l6 3 1-9h4l1 18z M7 17h1m3 0h1m3 0h1',
    back:'m14 6-6 6 6 6', next:'m10 6 6 6-6 6', close:'M6 6l12 12M6 18 18 6',
    add:'M12 5v14M5 12h14', refresh:'M20 10a8 8 0 1 0 0 5M20 4v6h-6',
    search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0zM16 16l5 5',
    sort:'M7 4v16l-4-4M7 20l4-4M13 5h8M13 10h6M13 15h4',
    edit:'M13 20h8M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1z M14 6l4 4',
    delete:'M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
    check:'M4 12l5 5L20 6', web:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18',
    photo:'M3 4h18v16H3zM3 17l5-5 4 4 4-5 5 5M8 8h.01',
    tree:'M4 4h6v5H4zM7 9v8h6M13 14h7v6h-7z', text:'M4 5h16M4 10h16M4 15h10M4 20h7',
  };
  const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
  const options = choices => choices.map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
  const button = (action, label, content = icon(action)) => `<button type="button" class="rg-btn rg-${action}" title="${label}" aria-label="${label}">${content}</button>`;
  const toast = (msg, type = 'success') => window.BUSINESS_UI?.showToast?.(msg, type);
  const views = {};
  let categories = [], categoryById = new Map(), edit = null, loading = false, saving = false, revision = 0;
  const editor = byId('shop-catalog-editor');
  const confirm = byId('shop-delete-modal');

  for (const key of keys) {
    const meta = definitions[key], id = 'shop-' + prefix[key];
    const page = byId('tab-shop-' + key);
    const category = key === 'categories';
    page.innerHTML = `<div class="rg-page"><div class="rg-inner">
      <nav>${button('back','Panou SHOP')}<div class="rg-tabs">${keys.map(k => `<button data-shop-open="shop-${k}" ${k===key?'aria-current="page"':''}>${icon(k)}${definitions[k].title}</button>`).join('')}</div></nav>
      <header><i>${icon(key)}</i><div><small>CATALOG PRODUSE</small><h1>${meta.title}</h1><p>${meta.hint}</p></div>
        <div class="rg-tools">${button('refresh','Reîncarcă')}<button class="rg-btn rg-primary" id="${id}-add">${icon('add')} Adaugă ${meta.noun}</button></div>
      </header>
      <div class="rg-filter">
        <strong aria-live="polite" id="${id}-count"></strong>
        <label>${icon('search')}<input type="search" placeholder="${meta.search}" aria-label="Caută în ${meta.title}"></label>
        <select aria-label="Filtrează după stare">${options(statuses)}</select>
        <label>${icon('sort')}<select aria-label="Sortează">${options(sorting)}</select></label>
      </div>
      <div class="rg-panel">
        <div class="rg-state" id="${id}-state" role="status">Se încarcă…</div>
        <div class="rg-table" id="${id}-table-shell" hidden><table aria-label="${meta.title}"><thead><tr>
          <th>${category?'Categorie':key==='brands'?'Compatibilitate':'Producător'}</th><th>${category?'Categorie părinte':'Site web'}</th>
          <th>Stare</th><th>Acțiuni</th></tr></thead><tbody id="${id}-table-body"></tbody></table></div>
        <footer hidden></footer>
      </div>
    </div></div>`;
    const find = selector => page.querySelector(selector);
    const [status, order] = page.querySelectorAll('select');
    const view = views[key] = { key, rows: [], page: 1, size: 10, status, order, search: find('input'), count: find('strong'),
      body: find('tbody'), table: find('.rg-table'), message: find('.rg-state'), pager: find('footer'), inner: find('.rg-page') };
    find('.rg-back').dataset.shopOpen = 'shop-dashboard';
    find('.rg-refresh').onclick = () => loadCatalog();
    byId(id+'-add').onclick = () => openEditor(key);
    view.search.oninput = status.onchange = order.onchange = () => { view.page = 1; render(view); };
  }

  function protectedCategoryIndicator() {
    const locked = button('lock','Categorie protejată');
    return locked.replace('type="button"', 'type="button" disabled');
  }

  function render(view) {
    const {key, rows, status, order, search, pager, body, table, message, size} = view;
    const meta = definitions[key];
    const result = filterCatalog(rows, search.value, status.value, order.value);
    const total = result.length;
    const pages = Math.max(1, Math.ceil(total / size));
    view.page = Math.min(view.page, pages);
    const start = (view.page - 1) * size;
    view.count.textContent = total + (total !== rows.length ? ' din ' + rows.length : total === 1 ? ' rezultat' : ' rezultate');
    body.replaceChildren();
    message.hidden = total > 0;
    table.hidden = pager.hidden = !total;
    if (!total) {
      message.innerHTML = icon(key) + (rows.length
        ? `<b>Niciun rezultat</b><span>Încearcă alt termen sau schimbă filtrul de stare.</span><button>Resetează filtrele</button>`
        : `<b>Lista este goală</b><span>Folosește „Adaugă ${meta.noun}” pentru a începe.</span>`);
      if (rows.length) message.querySelector('button').onclick = () => {
        search.value = ''; status.value = 'all'; render(view); search.focus();
      };
      return;
    }
    for (const {item, path} of result.slice(start, start + size)) {
      const row = body.insertRow();
      const category = key === 'categories';
      const text = category ? path || 'Categorie principală' : item.website_url || '—';
      row.innerHTML = `<td><div class="rg-identity"><i>${icon(key)}</i><div><b></b><small></small></div></div></td>
        <td><span class="rg-meta"></span></td><td><span class="rg-status ${item.is_active?'on':''}">${item.is_active?'Activ':'Inactiv'}</span></td>
        <td><div class="rg-actions">${button('edit','Editează')}${item.is_protected?protectedCategoryIndicator():button('delete','Șterge')}</div></td>`;
      row.querySelector('b').textContent = item.name;
      row.querySelector('small').textContent = item.description || (item.slug ? '/' + item.slug : '');
      row.querySelector('.rg-meta').textContent = text;
      if (item.thumbnail_url) {
        const image = new Image();
        image.alt = '';
        image.onload = () => row.querySelector('i').replaceChildren(image);
        image.src = item.thumbnail_url;
      }
      row.onclick = e => { if (!e.target.closest('button')) openEditor(key,item); };
      row.querySelector('.rg-edit').onclick = () => openEditor(key,item);
      if (!item.is_protected) row.querySelector('.rg-delete').onclick = () => requestDelete(key,item);
    }
    pager.innerHTML = `<label>Rânduri pe pagină <select aria-label="Rânduri pe pagină">${options([10,25,50].map(n=>[n,n]))}</select></label>
      <span>${start+1}–${Math.min(start+size,total)} din ${total}</span><div>${button('back','Pagina anterioară')}${button('next','Pagina următoare')}</div>`;
    const changePage = page => {
      view.page = page; render(view);
      if (view.inner.scrollTop > 0) view.inner.scrollTop = 0;
    };
    const dropdown = pager.querySelector('select');
    dropdown.value = size;
    dropdown.onchange = () => { view.size = Number(dropdown.value); changePage(1); };
    const prev = pager.querySelector('.rg-back'), next = pager.querySelector('.rg-next');
    prev.disabled = view.page === 1; next.disabled = view.page === pages;
    prev.onclick = () => changePage(view.page-1);
    next.onclick = () => changePage(view.page+1);
    const first = Math.max(1, Math.min(view.page-2,pages-4));
    for (let n=first; n<=Math.min(first+4,pages) && pages>1; n++) {
      const link = document.createElement('button');
      link.textContent = n;
      link.setAttribute('aria-label', 'Pagina ' + n);
      if (view.page === n) link.setAttribute('aria-current','page');
      link.onclick = () => changePage(n);
      next.before(link);
    }
  }

  function secondHandCategoryFirst(items) {
    const priority = x => Number(x.system_key === 'second_hand_scooters');
    return items.slice().sort((a,b) => priority(b) - priority(a));
  }
  async function loadCatalog() {
    const ticket = ++revision;
    loading = true;
    document.querySelectorAll('.rg-refresh').forEach(el => el.disabled = true);
    try {
      const api = window.SHOP_API;
      const lists = await Promise.all([api.listCategories(), api.listBrands(), api.listManufacturers()]);
      if (ticket !== revision) return;
      categories = secondHandCategoryFirst(lists[0]);
      categoryById = new Map(categories.map(item => [item.id, item]));
      keys.forEach((key, i) => {
        views[key].rows = indexCatalog(i === 0 ? categories : lists[i]);
        render(views[key]);
      });
    } catch (error) {
      if (ticket !== revision) return;
      for (const view of Object.values(views)) {
        view.table.hidden = view.pager.hidden = true;
        view.message.hidden = false;
        view.message.textContent = error.message || 'Catalogul nu s-a putut încărca.';
      }
    } finally {
      if (ticket === revision) {
        loading = false;
        document.querySelectorAll('.rg-refresh').forEach(el => el.disabled = false);
      }
    }
  }

  function categoryPhoto(id, title, size) {
    return `<div class="rg-photo">
      <button type="button" class="rg-photo-preview" aria-label="Alege imagine pentru ${title}" id="${id}-preview">${icon('photo')}</button>
      <div><b>${title}</b><p>${size}</p>
        <button type="button" id="${id}-choose"></button>
        <button type="button" class="rg-photo-remove" id="${id}-remove" aria-label="Elimină imaginea pentru ${title}" title="Elimină" hidden>${icon('close')}</button>
      </div>
      <input type="file" id="${id}-input" accept="image/jpeg,image/png,image/webp" hidden>
    </div>`;
  }

  function openEditor(key, item = null) {
    if (saving || editor.open) return;
    edit = {key, item, photos:{}, pending:0};
    const id = 'shop-' + prefix[key], meta = definitions[key], category = key === 'categories';
    const title = item ? 'Editează ' + meta.edit : 'Adaugă ' + meta.noun;
    editor.innerHTML = `<form id="${id}-form">
      <header><i>${icon(key)}</i><div><small>CATALOG / ${meta.title}</small><h2 id="${id}-modal-title">${title}</h2></div>${button('close','Închide')}</header>
      <section>
        ${item?.is_protected ? `<aside>${icon('lock')}Categoria permanentă poate fi redenumită sau dezactivată, dar nu poate fi ștearsă.</aside>` : ''}
        ${category ? `<div class="rg-photos">
          ${categoryPhoto('shop-category-image', 'Miniatură', 'Pătrată · 1:1')}
          ${categoryPhoto('shop-category-menu', 'Imagine meniu', 'Recomandat 800 × 600')}
          <p>În Mega Menu apare imaginea de meniu sau, dacă lipsește, miniatura.<br>JPG, PNG sau WebP · maximum 5 MB per imagine.</p>
        </div>` : ''}
        <label>${icon(key)}Denumire <em>*</em><input id="${id}-name" autocomplete="off" maxlength="120" placeholder="Ex. ${meta.example}" required autofocus></label>
        ${category ? `<label>${icon('tree')}Categorie părinte<select id="shop-category-parent"></select></label>
          <label>${icon('text')}Descriere <small>Opțional</small><textarea id="shop-category-description" rows="3" placeholder="Ce produse se găsesc în această categorie?"></textarea></label>`
          : `<label>${icon('web')}Site web <small>Opțional</small><input type="url" id="${id}-website" maxlength="255" placeholder="https://exemplu.ro"></label>`}
        <label class="rg-toggle"><span><b>Activ în catalog</b><p>Poți modifica oricând această stare.</p></span><input type="checkbox" role="switch" id="${id}-active"></label>
        <p role="alert"></p>
      </section>
      <footer><button type="button" class="rg-btn rg-cancel">Renunță</button>
        <button id="${id}-save" class="rg-btn rg-primary">${icon('check')}Salvează</button></footer>
    </form>`;
    editor.setAttribute('aria-labelledby',id+'-modal-title');
    const name = byId(id+'-name');
    name.value = item?.name || '';
    byId(id+'-active').checked = item?.is_active ?? true;
    if (category) {
      byId('shop-category-description').value = item?.description || '';
      const select = byId('shop-category-parent');
      select.add(new Option('Fără părinte · categorie principală',''));
      for (const {item: candidate, path} of views.categories.rows) {
        if (item && isDescendant(candidate, item.id)) continue;
        select.add(new Option([path,candidate.name].filter(Boolean).join(' › '), candidate.id));
      }
      select.value = item?.parent_id || '';
      bindImage(edit, 'shop-category-image', 'thumbnail');
      bindImage(edit, 'shop-category-menu', 'menu_image');
    } else byId(id+'-website').value = item?.website_url || '';
    editor.querySelector('form').onsubmit = async event => {
      event.preventDefault();
      if (edit.pending || saving) return;
      if (!name.value.trim()) { name.focus(); return showError(editor,'Completează denumirea.'); }
      const payload = {name:name.value.trim(), is_active:byId(id+'-active').checked};
      if (category) {
        payload.parent_id = byId('shop-category-parent').value || null;
        payload.description = byId('shop-category-description').value.trim();
        Object.assign(payload,edit.photos);
      } else payload.website_url = byId(id+'-website').value.trim();
      await commit(editor,key,item,payload);
    };
    editor.showModal();
    name.focus({preventScroll:true});
  }
  function isDescendant(candidate, id) {
    const seen = new Set();
    while (candidate && !seen.has(candidate.id)) {
      if (candidate.id === id) return true;
      seen.add(candidate.id);
      candidate = categoryById.get(candidate.parent_id);
    }
    return false;
  }
  function showError(modal, text) {
    const alert = modal.querySelector('[role=alert]');
    alert.textContent = text;
    if (text) alert.scrollIntoView({block:'nearest'});
  }
  function bindImage(draft, id, field) {
    const file = byId(id+'-input'), preview = byId(id+'-preview');
    const choose = byId(id+'-choose'), remove = byId(id+'-remove');
    const paint = src => {
      preview.innerHTML = icon('photo');
      if (src) {
        const image = new Image(); image.alt = ''; image.src = src;
        preview.replaceChildren(image);
      }
      choose.textContent = src ? 'Schimbă' : 'Alege imagine';
      remove.hidden = !src;
    };
    paint(draft.item?.[field+'_url']);
    choose.onclick = preview.onclick = () => file.click();
    remove.onclick = () => {
      delete draft.photos[field+'_base64'];
      draft.photos[field+'_remove'] = true;
      paint(''); showError(editor,'');
    };
    file.onchange = () => {
      const photo = file.files?.[0]; file.value = '';
      if (!photo) return;
      if (!['image/jpeg','image/webp','image/png'].includes(photo.type) || photo.size > 5242880)
        return showError(editor,'Alege o imagine JPG, PNG sau WebP de maximum 5 MB.');
      const reader = new FileReader();
      const save = byId('shop-category-save');
      draft.pending++;
      save.disabled = choose.disabled = remove.disabled = preview.disabled = true;
      reader.onloadend = () => {
        if (draft !== edit) return;
        save.disabled = --draft.pending > 0;
        choose.disabled = remove.disabled = preview.disabled = false;
        if (!reader.result) return showError(editor,'Imaginea nu a putut fi citită.');
        draft.photos[field+'_base64'] = reader.result;
        delete draft.photos[field+'_remove'];
        paint(reader.result); showError(editor,'');
      };
      reader.readAsDataURL(photo);
    };
  }
  function requestDelete(key,item) {
    if (item?.is_protected || saving) return;
    confirm.innerHTML = `<header><i>${icon('delete')}</i><h2 id="shop-delete-title">Ștergi ${definitions[key].edit}?</h2>${button('close','Închide')}</header>
      <section><strong></strong><p id="shop-delete-message"></p><p role="alert"></p></section>
      <footer><button class="rg-btn rg-cancel" autofocus>Renunță</button><button class="rg-btn rg-danger" id="shop-delete-confirm">${icon('delete')}Șterge</button></footer>`;
    confirm.querySelector('strong').textContent = item.name;
    byId('shop-delete-message').textContent = deletionNote(key === 'categories' ? categories.filter(c => c.parent_id === item.id).length : 0);
    byId('shop-delete-confirm').onclick = () => commit(confirm,key,item,null);
    confirm.showModal();
  }
  async function commit(modal,key,item,payload) {
    if (saving || (!payload && item?.is_protected)) return;
    saving = true;
    const action = !payload ? 'delete' : item ? 'update' : 'create';
    const suffix = {categories:'Category',brands:'Brand',manufacturers:'Manufacturer'}[key];
    const button = modal.querySelector('footer button:last-child');
    const label = button.innerHTML;
    button.textContent = payload ? 'Se salvează…' : 'Se șterge…';
    modal.querySelectorAll('button,input,textarea,select').forEach(el => el.disabled = true);
    showError(modal,'');
    try {
      await window.SHOP_API[action + suffix](...(!payload ? [item.id] : item ? [item.id,payload] : [payload]));
      modal.close();
      toast(payload ? 'Modificările au fost salvate.' : 'Elementul a fost șters.');
      if (!item) {
        const v = views[key];
        v.search.value = ''; v.status.value = 'all'; v.order.value = 'recent'; v.page = 1;
      }
      await loadCatalog();
    } catch (error) {
      showError(modal,error.message || 'Operațiunea nu a reușit. Încearcă din nou.');
    } finally {
      saving = false;
      button.innerHTML = label;
      modal.querySelectorAll('button,input,textarea,select').forEach(el => el.disabled = false);
    }
  }
  for (const dialog of [editor,confirm]) {
    dialog.oncancel = e => { if (saving) e.preventDefault(); };
    dialog.onclick = e => {
      if (saving) return;
      const rect = dialog.getBoundingClientRect();
      if (e.target.closest('.rg-cancel,.rg-close') || (e.target === dialog &&
          (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom))) dialog.close();
    };
  }
  window.addEventListener('tab-change', event => {
    if (!loading && keys.includes(String(event.detail).replace(/^shop-/, ''))) loadCatalog();
  });
  window.SHOP_CATALOG = { load: loadCatalog, openCategory: item => openEditor('categories',item),
    openBrand: item => openEditor('brands',item), openManufacturer: item => openEditor('manufacturers',item) };
})();
