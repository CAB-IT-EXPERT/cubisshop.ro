(function () {
  const { definitions, catalogSorts, catalogFilterGroups, indexCatalog, filterCatalog, deletionNote } = window.cubisCatalog;
  const { iconMotionTriggers, iconMotionTargets, iconMotionHelp, iconMotionPlacement } = window.cubisCatalog;
  const opposite = { asc: 'desc', detail_asc: 'detail_desc', active: 'inactive' };
  const { iconGroups, iconMotions, iconColors, iconLabel, iconSearchQuery, iconName, categoryIconDraft, categoryIconChanges, homeImageOptions, homeImageChoice, menuImageOptions, menuImageChoice, menuImagePreference, menuImageHelp } = window.cubisCatalog;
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
    down:'m6 9 6 6 6-6', asc:'M12 20V4m-6 6 6-6 6 6', desc:'M12 4v16m-6-6 6 6 6-6',
    edit:'M13 20h8M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1z M14 6l4 4',
    delete:'M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
    check:'M4 12l5 5L20 6', web:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18',
    photo:'M3 4h18v16H3zM3 17l5-5 4 4 4-5 5 5M8 8h.01',
    tree:'M4 4h6v5H4zM7 9v8h6M13 14h7v6h-7z', text:'M4 5h16M4 10h16M4 15h10M4 20h7',
    library:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    blank:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M5 5l14 14',
    truck:'M2 5h12v11H8m-4 0H2V5m12 4h4l4 4v3h-2m-4 0h-2M8 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0m12 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
    upload:'M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M12 16V3m-5 5 5-5 5 5',
    swap:'M3 8h17l-4-4M21 16H4l4 4', none:'M4 4h16v16H4z',
    float:'M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4',
    auto:'M6 4v16l13-8z', hover:'M3 3l18 7-8 3-3 8z',
    both:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
    navbar:'M3 4h18v16H3zM3 10h18M6 7h3m3 0h2m3 0h1', mega:'M3 4h18v16H3zM3 9h18M9 9v11M12 13h6m-6 3h4',
    pulse:'M2 12h5l3-8 4 16 3-8h5', swing:'M5 10a7 7 0 1 1 14 0M3 7l2 3 3-2M12 4l4 12m-4 2a3.5 3.5 0 1 0 7 0 3.5 3.5 0 0 0-7 0',
  };
  const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
  const options = choices => choices.map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
  const button = (action, label, content = icon(action)) => `<button type="button" class="rg-btn rg-${action}" title="${label}" aria-label="${label}">${content}</button>`;
  const toast = (msg, type = 'success') => window.BUSINESS_UI?.showToast?.(msg, type);
  const views = {};
  let categories = [], categoryById = new Map(), edit = null, loading = false, saving = false, revision = 0;
  const editor = byId('shop-catalog-editor');
  const confirm = byId('shop-delete-modal');
  const blueInk = iconColors.find(color => color.id === 'blue').hex;
  // Only library icons can be tinted. Uploaded artwork keeps its own colors.
  const iconTone = (key, color) => key ? (color === 'blue' ? 'blue' : 'black') : 'original';
  editor.insertAdjacentHTML('beforebegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
    <defs><filter id="rg-icon-blue" color-interpolation-filters="sRGB">
      <feFlood flood-color="${blueInk}"/><feComposite in2="SourceAlpha" operator="in"/>
    </filter></defs></svg>`);

  for (const key of keys) {
    const meta = definitions[key], id = 'shop-' + prefix[key];
    const page = byId('tab-shop-' + key);
    const category = key === 'categories';
    page.innerHTML = `<div class="rg-page"><div class="rg-inner">
      <nav>${button('back','Panou SHOP')}<div class="rg-tabs">${keys.map(k => `<button data-shop-open="shop-${k}" ${k===key?'aria-current="page"':''}>${icon(k)}${definitions[k].title}</button>`).join('')}</div></nav>
      <header><i>${icon(key)}</i><div><small>CATALOG PRODUSE</small><h1>${meta.title}</h1><p>${meta.hint}</p></div>
        <div class="rg-tools">${button('refresh','Reîncarcă')}<button class="rg-btn rg-primary" id="${id}-add">${icon('add')} Adaugă ${meta.noun}</button></div>
      </header>
      <section class="pm-tools" aria-label="Instrumente ${meta.title}">
        <div class="pm-bar">
          <div class="pm-total" aria-live="polite">${icon(key)}<strong id="${id}-count"></strong></div>
          <label class="pm-query">${icon('search')}<input type="search" autocomplete="off" spellcheck="false" placeholder="${meta.search}" aria-label="Caută în ${meta.title}"></label>
          <label class="pm-order">${icon('sort')}<select aria-label="Sortează">${options(catalogSorts(key))}</select>${icon('down')}</label>
          <button type="button" class="pm-toggle" aria-controls="${id}-filters" aria-expanded="false"></button>
        </div>
        <div id="${id}-filters" class="pm-filter-panel" hidden></div><div class="pm-active" hidden></div>
      </section>
      <div class="rg-panel">
        <div class="rg-state" id="${id}-state" role="status">Se încarcă…</div>
        <div class="rg-table" id="${id}-table-shell" hidden><table aria-label="${meta.title}"><thead><tr>
          <th><button type="button" class="pm-heading" data-order="asc">${category?'Categorie':key==='brands'?'Compatibilitate':'Producător'}</button></th>
          <th><button type="button" class="pm-heading" data-order="detail_asc">${category?'Categorie părinte':'Site web'}</button></th>
          <th><button type="button" class="pm-heading" data-order="active">Stare</button></th><th>Acțiuni</th></tr></thead><tbody id="${id}-table-body"></tbody></table></div>
        <footer hidden></footer>
      </div>
    </div></div>`;
    const find = selector => page.querySelector(selector);
    const view = views[key] = { key, rows: [], page: 1, size: 10, groups: [], filters: {}, expanded: false,
      host: find('.pm-tools'), order: find('.pm-order select'), search: find('input'), count: find('strong'),
      headings: page.querySelectorAll('[data-order]'),
      body: find('tbody'), table: find('.rg-table'), message: find('.rg-state'), pager: find('footer'), inner: find('.rg-page') };
    find('.rg-back').dataset.shopOpen = 'shop-dashboard';
    find('.rg-refresh').onclick = () => loadCatalog();
    byId(id+'-add').onclick = () => openEditor(key);
    view.search.oninput = view.order.onchange = () => { view.page = 1; render(view); };
    for (const heading of view.headings) {
      heading.onclick = () => {
        const first = heading.dataset.order;
        view.order.value = view.order.value === first ? opposite[first] : first;
        view.order.onchange();
      };
    }
    renderFilters(view);
  }

  function renderFilters(view) {
    window.renderShopListFilters({
      host: view.host, groups: view.groups, filters: view.filters, expanded: view.expanded,
      onToggle: open => { view.expanded = open; renderFilters(view); },
      onChange: filters => {
        if (filters.domain !== view.filters.domain) view.groups = catalogFilterGroups(view.key, view.rows, filters.domain);
        view.filters = filters;
        view.page = 1;
        renderFilters(view);
        render(view);
      },
    });
  }

  function protectedCategoryIndicator() {
    const locked = button('lock','Categorie protejată');
    return locked.replace('type="button"', 'type="button" disabled');
  }

  function render(view) {
    const {key, rows, filters, order, search, pager, body, table, message, size} = view;
    const meta = definitions[key];
    order.options[0].text = search.value.trim() ? 'Relevanță' : 'Ordinea din catalog';
    for (const heading of view.headings) {
      const first = heading.dataset.order;
      const direction = order.value === first ? 'asc' : order.value === opposite[first] ? 'desc' : null;
      heading.parentElement.setAttribute('aria-sort', direction ? (direction === 'asc' ? 'ascending' : 'descending') : 'none');
      heading.querySelector('svg')?.remove();
      heading.insertAdjacentHTML('beforeend', icon(direction || 'sort'));
    }
    const result = filterCatalog(rows, search.value, filters, order.value);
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
        ? `<b>Niciun rezultat</b><span>Încearcă alt termen sau elimină un filtru.</span><button>Resetează căutarea și filtrele</button>`
        : `<b>Lista este goală</b><span>Folosește „Adaugă ${meta.noun}” pentru a începe.</span>`);
      if (rows.length) message.querySelector('button').onclick = () => {
        search.value = ''; view.filters = {}; view.page = 1; renderFilters(view); render(view); search.focus();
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
      const imageUrl = key === 'manufacturers' ? item.logo_url : item.icon_url || item.thumbnail_url;
      if (category && item.icon_url) row.querySelector('i').dataset.iconColor = iconTone(item.icon_key, item.icon_color);
      if (key === 'manufacturers') row.querySelector('i').classList.add('rg-logo-tile');
      if (imageUrl) {
        const image = new Image();
        image.alt = '';
        image.onload = () => row.querySelector('i').replaceChildren(image);
        image.src = imageUrl;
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
        const view = views[key];
        view.rows = indexCatalog(i === 0 ? categories : lists[i]);
        view.groups = catalogFilterGroups(key, view.rows, view.filters.domain);
        renderFilters(view);
        render(view);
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

  function catalogPhoto(id, title, size) {
    return `<div class="rg-photo">
      <button type="button" class="rg-photo-preview" aria-label="Alege imagine pentru ${title}" id="${id}-preview">${icon('photo')}</button>
      <div><b>${title}</b><p>${size}</p>
        <button type="button" id="${id}-choose"></button>
        <button type="button" class="rg-photo-remove" id="${id}-remove" aria-label="Elimină imaginea pentru ${title}" title="Elimină" hidden>${icon('close')}</button>
      </div>
      <input type="file" id="${id}-input" accept="image/jpeg,image/png,image/webp" hidden>
    </div>`;
  }

  function browseIcons(draft, onPick, uploadFile, guideTitle, shipping = false) {
    const chooser = document.createElement('dialog');
    chooser.className = 'rg-dialog rg-browser';
    chooser.setAttribute('aria-labelledby','rg-icon-title');
    chooser.innerHTML = `<header><i>${icon('library')}</i><h2 id="rg-icon-title">Alege o iconiță</h2>
      <small aria-live="polite"></small>${button('close','Închide biblioteca')}</header>
      <section>
        <div class="rg-icon-search"><label>${icon('search')}<input type="search" aria-label="Caută iconițe" maxlength="100" placeholder="Caută ceasuri, camere foto, baterii…" autofocus></label>
        <select aria-label="Grup de iconițe">${options(shipping ? [['shipping', 'Livrare și curieri'], ...iconGroups] : iconGroups)}</select></div>
        <div class="rg-icon-grid"></div>
        <div class="rg-icon-paging">
          <div class="rg-icon-sample"><i></i><div><b>Previzualizare</b><p>Treci peste o iconiță</p></div></div>
          ${button('back','Pagina anterioară')}<span></span>${button('next','Pagina următoare')}
        </div>
      </section>
      <footer><p>PNG sau WebP transparent · max. 512 KB<br>Culori originale · recomandat 256 × 256 px</p>
        <button class="rg-no-icon" type="button" title="Elimină iconița la salvare">${icon('blank')}Fără iconiță</button>
        <button class="rg-upload" type="button">${icon('upload')}Încarcă iconița ta</button></footer>`;
    document.body.append(chooser);
    const get = selector => chooser.querySelector(selector);
    const query = get('input'), group = get('select'), prev = get('.rg-back'), next = get('.rg-next');
    const grid = get('.rg-icon-grid'), status = get('header small');
    const sample = get('.rg-icon-sample');
    if (guideTitle) {
      chooser.classList.add('guide-library');
      query.placeholder = 'Caută colet, camion, card…';
      const context = document.createElement('span');
      context.textContent = guideTitle;
      get('h2').append(context);
    }
    if (shipping) {
      chooser.classList.add('shipping-library');
      query.placeholder = 'Caută un curier, locker, colet…';
      const reset = get('.rg-no-icon');
      reset.title = 'Revino la camioneta implicită';
      reset.innerHTML = icon('truck') + 'Camioneta implicită';
    }
    let revision = 0, page = 1, timer;
    function load(target, delay=0) {
      const current = ++revision;
      clearTimeout(timer);
      prev.disabled = next.disabled = true;
      status.textContent = 'Se încarcă…';
      sample.hidden = true;
      get('.rg-icon-paging span').textContent = '';
      grid.replaceChildren();
      timer = setTimeout(async () => {
        try {
          const carriers = group.value === 'shipping';
          grid.classList.toggle('shipping-symbols', carriers);
          const term = carriers ? query.value.trim() : iconSearchQuery(query.value, !!guideTitle);
          const data = await window.SHOP_API.listCategoryIcons(term,group.value,target);
          if (current !== revision || !chooser.open) return;
          page = data.page;
          prev.disabled = page <= 1;
          next.disabled = page >= data.pages;
          status.textContent = data.total.toLocaleString('ro-RO');
          get('.rg-icon-paging span').textContent = data.total ? page+' / '+data.pages : '';
          if (!data.total) {
            grid.innerHTML = '<p>Nu am găsit iconițe. Încearcă alt cuvânt sau alege „Toate”.</p>';
            sample.hidden = true;
          }
          if (shipping && data.total && !draft.key && !draft.uri) {
            sample.hidden = false;
            sample.querySelector('i').innerHTML = icon('truck');
            sample.querySelector('b').textContent = 'Camioneta implicită';
            sample.querySelector('p').textContent = 'Treci peste o iconiță pentru a o vedea aici.';
          }
          data.items.forEach((entry,index) => {
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.setAttribute('aria-label',iconLabel(entry));
            tile.setAttribute('aria-pressed',String(draft.key===entry.key));
            const picture = new Image();
            picture.alt = '';
            if (carriers) picture.className = 'shipping-symbol';
            picture.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(entry.svg);
            tile.append(picture);
            if (carriers) {
              const label = document.createElement('span');
              label.textContent = entry.label;
              tile.append(label);
            }
            const preview = () => {
              sample.hidden = false;
              sample.querySelector('i').replaceChildren(picture.cloneNode());
              sample.querySelector('b').textContent = iconName(entry);
              sample.querySelector('p').textContent = carriers ? 'Livrare și curieri' : guideTitle ? 'Colecția ' + entry.key.split(':')[0] : entry.key.split(':').reverse().join('  ·  ').replaceAll('-',' ');
            };
            tile.onpointerenter = tile.onfocus = preview;
            tile.onclick = () => {
              onPick({key:entry.key,uri:picture.src,label:iconName(entry)});
              chooser.close();
            };
            grid.append(tile);
            if (draft.key === entry.key || (!index && (!shipping || draft.key || draft.uri))) preview();
          });
        } catch (error) {
          if (current !== revision || !chooser.open) return;
          status.textContent = 'Biblioteca nu a putut fi încărcată';
          grid.innerHTML = '<button type="button">Încearcă din nou</button>';
          grid.firstChild.onclick = () => load(target);
          sample.hidden = true;
        }
      }, delay);
    }
    query.oninput = () => load(1,180);
    group.onchange = () => load(1);
    prev.onclick = () => load(page-1);
    next.onclick = () => load(page+1);
    get('.rg-close').onclick = () => chooser.close();
    get('.rg-no-icon').onclick = () => {chooser.close(); onPick({...categoryIconDraft(), cleared:true});};
    get('.rg-upload').onclick = () => {chooser.close(); uploadFile.click();};
    chooser.onclick = event => {
      if (event.target !== chooser) return;
      const rect = chooser.getBoundingClientRect();
      if (event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom) chooser.close();
    };
    chooser.onclose = () => {clearTimeout(timer); chooser.remove();};
    chooser.showModal();
    load(1);
  }

  function imageChoiceRow(menu) {
    const title = menu ? 'Mega Menu' : 'Pagina principală';
    const group = menu ? 'Lângă denumire în Mega Menu' : 'Imagine pe cardul categoriei';
    return `<div class="rg-media-choice ${menu?'rg-menu-image':'rg-home-image'}" role="group" aria-label="${group}">
      <div><b>${title}</b><small></small></div>
      ${(menu ? menuImageOptions : homeImageOptions).map(([source,name])=>`<button type="button" data-source="${source}" aria-label="${name}${menu?' în Mega Menu':''}"><i></i>${name}<span>${icon('check')}</span></button>`).join('')}
    </div>`;
  }

  function bindImageChoices(draft, parent) {
    draft.homeSource = draft.item?.home_image_source || 'icon';
    draft.menuSource = draft.item?.menu_icon_source ?? null;
    const menu = editor.querySelector('.rg-menu-image');
    const card = editor.querySelector('.rg-home-image');
    function paintRow(field, selected, help) {
      field.hidden = field === card && !selected;
      if (field.hidden) return;
      const {uri, key, color} = draft.symbol;
      field.querySelector('small').textContent = help;
      for (const option of field.querySelectorAll('button')) {
        const source = option.dataset.source;
        const isIcon = source === 'icon';
        const blank = source === 'none';
        const src = isIcon ? uri : blank ? '' : draft.thumbnail;
        const preview = option.querySelector('i');
        option.disabled = !blank && !src;
        option.title = blank ? 'Ascunde imaginea doar în meniu' : src ? '' : isIcon ? 'Alege mai întâi o iconiță' : 'Adaugă mai întâi o miniatură';
        option.setAttribute('aria-pressed',String(selected===source));
        if (isIcon) preview.dataset.iconColor = iconTone(key, color);
        if (!src) preview.innerHTML = icon(blank ? 'blank' : isIcon ? 'library' : 'photo');
        else if (preview.firstChild?.getAttribute('src') !== src) {
          const picture = new Image();
          picture.alt = ''; picture.src = src;
          preview.replaceChildren(picture);
        }
      }
    }
    function paint() {
      const thumb = !!draft.thumbnail, symbol = !!draft.symbol.uri;
      const selected = menuImageChoice(menuImagePreference(draft.menuSource, draft.symbol), thumb, symbol);
      editor.querySelector('[data-motion-help="target"]').textContent =
        iconMotionPlacement(draft.symbol.target, !!parent.value, selected);
      paintRow(menu, selected, menuImageHelp(selected));
      paintRow(card, homeImageChoice(draft.homeSource, thumb, symbol),
        parent.value ? 'Dacă devine categorie principală.' : 'Pe cardul din secțiunea „Categorii”.');
    }
    for (const field of [menu, card]) {
      for (const option of field.querySelectorAll('button')) {
        option.onclick = () => {
          if (field === menu) draft.menuSource = option.dataset.source;
          else draft.homeSource = option.dataset.source;
          paint();
        };
      }
    }
    parent.onchange = draft.paintImageChoices = paint;
    paint();
  }

  async function readIconFile(photo) {
    if (!['image/png','image/webp'].includes(photo.type) || photo.size > 524288)
      throw new Error('Alege o iconiță PNG sau WebP de maximum 512 KB.');
    const uri = await new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(photo);
    });
    const image = new Image();
    image.src = uri;
    await image.decode();
    if (Math.max(image.naturalWidth,image.naturalHeight)>1024)
      throw new Error('Iconița poate avea cel mult 1024 × 1024 px.');
    return {key:'',uri};
  }

  function motionOptions(field, label, choices) {
    return `<div class="rg-motion-row" role="group" aria-label="${label}">
      <strong>${label}</strong>
      <div>${choices.map(([value, name]) =>
        `<button type="button" data-motion-field="${field}" data-choice="${value}">${icon(value)}${name}</button>`
      ).join('')}</div>
      <small data-motion-help="${field}" aria-live="polite"></small>
    </div>`;
  }

  function bindCategoryIcon(draft) {
    draft.symbol = categoryIconDraft(draft.item);
    const row = editor.querySelector('.rg-icon-field');
    const pick = row.querySelector('.rg-icon-pick'), remove = row.querySelector('.rg-delete');
    const change = row.querySelector('.rg-icon-change'), colors = row.querySelector('.rg-colors');
    const file = row.querySelector('input'), motion = row.querySelector('.rg-effects');
    const options = row.querySelector('.rg-motion-options');
    const choices = options.querySelectorAll('button');
    function paintMotion() {
      options.hidden = !draft.symbol.uri || draft.symbol.motion === 'none';
      for (const option of choices) {
        option.setAttribute('aria-pressed',String(option.dataset.choice === draft.symbol[option.dataset.motionField]));
      }
      options.querySelector('[data-motion-help="trigger"]').textContent = iconMotionHelp(draft.symbol.trigger);
    }
    for (const option of choices) {
      option.onclick = () => {
        draft.symbol[option.dataset.motionField] = option.dataset.choice;
        paintMotion();
        draft.paintImageChoices();
      };
    }
    const paintColor = () => {
      pick.querySelector('i').dataset.iconColor = iconTone(draft.symbol.key, draft.symbol.color);
      for (const option of colors.querySelectorAll('button'))
        option.setAttribute('aria-pressed',String(option.dataset.color === draft.symbol.color));
      draft.paintImageChoices?.();
    };
    for (const option of colors.querySelectorAll('button')) {
      option.onclick = () => { draft.symbol.color = option.dataset.color; paintColor(); };
    }
    const paint = () => {
      const {uri,motion:effect,label,key} = draft.symbol;
      const tile = pick.querySelector('i');
      tile.innerHTML = icon('categories');
      if (uri) {
        const image = new Image();
        image.src = uri; image.alt = '';
        image.dataset.motion = effect;
        tile.replaceChildren(image);
      }
      motion.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed',String(effect===button.dataset.effect)));
      pick.querySelector('small').textContent = uri ? label || (key?key.split(':')[1].replaceAll('-',' '):'Fișier propriu') : 'Fără iconiță';
      change.innerHTML = icon(uri?'swap':'library')+(uri?'Schimbă':'Alege');
      colors.hidden = !draft.symbol.key;
      motion.hidden = remove.hidden = !uri;
      paintMotion();
      paintColor();
    };
    const choose = next => {
      const {motion,trigger,target,color} = draft.symbol;
      draft.symbol = next.uri ? {...next,motion,trigger,target,color} : {...categoryIconDraft(),cleared:true};
      paint(); showError(editor,'');
    };
    change.onclick = pick.onclick = () => browseIcons(draft.symbol,choose,file);
    remove.onclick = () => choose(categoryIconDraft());
    for (const option of motion.querySelectorAll('button')) {
      const preview = effect => {const image = pick.querySelector('img'); if (image) image.dataset.motion = effect;};
      option.onpointerenter = option.onfocus = () => preview(option.dataset.effect);
      option.onpointerleave = option.onblur = () => preview(draft.symbol.motion);
      option.onclick = () => {draft.symbol.motion=option.dataset.effect;paint();};
    }
    file.onchange = async () => {
      const photo = file.files?.[0]; file.value = '';
      if (!photo) return;
      const save = byId('shop-category-save');
      draft.pending++;
      save.disabled = change.disabled = pick.disabled = remove.disabled = true;
      try {
        const selected = await readIconFile(photo);
        if (draft === edit) choose(selected);
      } catch (error) {
        if (draft === edit) showError(editor,error.message || 'Nu am putut citi iconița. Încearcă alt fișier.');
      } finally {
        save.disabled = --draft.pending > 0;
        change.disabled = pick.disabled = remove.disabled = false;
      }
    };
    paint();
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
          ${catalogPhoto('shop-category-image', 'Miniatură', 'Pătrată · 1:1')}
          ${catalogPhoto('shop-category-menu', 'Imagine meniu', 'Recomandat 800 × 600')}
          <p>În dreapta meniului apare imaginea mare sau, dacă lipsește, miniatura.<br>JPG, PNG sau WebP · maximum 5 MB per imagine.</p>
        </div>
        <div class="rg-icon-field">
          <button type="button" class="rg-icon-pick" aria-label="Alege iconița categoriei"><i></i><span><b>Iconiță</b><small></small></span></button>
          <div class="rg-colors" role="group" aria-label="Culoarea iconiței">
            ${iconColors.map(({id,name,hex})=>`<button type="button" data-color="${id}"><span style="background:${hex}">${icon('check')}</span>${name}</button>`).join('')}
          </div>
          <button type="button" class="rg-icon-change"></button>
          ${button('delete','Elimină iconița')}<input type="file" accept="image/png,image/webp" hidden>
          <div class="rg-effects" role="group" aria-label="Animație iconiță"><span>Animație</span>
            ${iconMotions.map(([effect,name])=>`<button type="button" data-effect="${effect}">${icon(effect)}${name}</button>`).join('')}
          </div>
          <div class="rg-motion-options" hidden>
            ${motionOptions('trigger','Când pornește?',iconMotionTriggers)}
            ${motionOptions('target','Unde se animă?',iconMotionTargets)}
          </div>
          ${imageChoiceRow(true)}
          ${imageChoiceRow(false)}
        </div>` : key === 'manufacturers' ? `<div class="rg-photos">
          ${catalogPhoto('shop-manufacturer-logo', 'Logo producător', '600 × 240 px recomandat<br>PNG, JPG sau WebP · maximum 2 MB')}
          <p>Logo-ul apare pe prima pagină, în filtre și pe pagina produsului.</p>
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
      bindCategoryIcon(edit);
      bindImageChoices(edit,select);
    } else {
      byId(id+'-website').value = item?.website_url || '';
      if (key === 'manufacturers') bindImage(edit, 'shop-manufacturer-logo', 'logo');
    }
    editor.querySelector('form').onsubmit = async event => {
      event.preventDefault();
      if (edit.pending || saving) return;
      if (!name.value.trim()) { name.focus(); return showError(editor,'Completează denumirea.'); }
      const payload = {name:name.value.trim(), is_active:byId(id+'-active').checked};
      if (category) {
        payload.parent_id = byId('shop-category-parent').value || null;
        payload.description = byId('shop-category-description').value.trim();
        const menuSource = menuImagePreference(edit.menuSource, edit.symbol);
        if (menuSource !== (item?.menu_icon_source ?? null)) payload.menu_icon_source = menuSource;
        if (edit.homeSource !== (item?.home_image_source || 'icon')) payload.home_image_source = edit.homeSource;
        Object.assign(payload,categoryIconChanges(item,edit.symbol));
        const motionError = window.cubisCatalog.iconMotionSaveError(item || categories[0], payload);
        if (motionError) return showError(editor, motionError);
      } else payload.website_url = byId(id+'-website').value.trim();
      Object.assign(payload,edit.photos);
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
      if (field === 'thumbnail') { draft.thumbnail = src; draft.paintImageChoices?.(); }
      preview.innerHTML = icon('photo');
      if (src) {
        const image = new Image(); image.alt = ''; image.src = src;
        preview.replaceChildren(image);
      }
      choose.textContent = src ? 'Schimbă' : field === 'logo' ? 'Încarcă logo' : 'Alege imagine';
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
      const maxMB = field === 'logo' ? 2 : 5;
      if (!['image/jpeg','image/webp','image/png'].includes(photo.type) || photo.size > maxMB * 1024 * 1024)
        return showError(editor,'Alege o imagine JPG, PNG sau WebP de maximum ' + maxMB + ' MB.');
      const reader = new FileReader();
      const save = byId('shop-' + prefix[draft.key] + '-save');
      draft.pending++;
      save.disabled = choose.disabled = remove.disabled = preview.disabled = true;
      reader.onloadend = async () => {
        try {
          if (!reader.result) throw new Error();
          const probe = new Image();
          probe.src = reader.result;
          await probe.decode();
          if (draft !== edit) return;
          const { naturalWidth:w, naturalHeight:h } = probe;
          if (field === 'logo' && (w > 4096 || h > 4096 || w*h > 8000000))
            return showError(editor,'Imaginea este prea mare. Recomandăm 600 × 240 px.');
          draft.photos[field+'_base64'] = reader.result;
          delete draft.photos[field+'_remove'];
          paint(reader.result); showError(editor,'');
        } catch {
          if (draft === edit) showError(editor,'Imaginea nu poate fi citită. Încearcă alt fișier.');
        } finally {
          save.disabled = --draft.pending > 0;
          choose.disabled = remove.disabled = preview.disabled = false;
        }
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
        v.search.value = ''; v.filters = {}; v.order.value = 'recent'; v.page = 1;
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
  window.SHOP_CATALOG = { browseIcons, readIconFile, load: loadCatalog, openCategory: item => openEditor('categories',item),
    openBrand: item => openEditor('brands',item), openManufacturer: item => openEditor('manufacturers',item) };
})();
