(() => {
  const pageSize = 6;
  const actions = {
    access: 'Pregătește copia datelor', portable: 'Pregătește exportul JSON', correct: 'Rectifică datele',
    erase: 'Gestionează ștergerea', restrict: 'Gestionează restricționarea', marketing: 'Gestionează dezabonarea',
  };
  const tabs = { all: 'Toate', new: 'Noi', working: 'În lucru', resolved: 'Finalizate' };
  const labels = { new: 'Nouă', working: 'În lucru', resolved: 'Finalizată' };
  const paths = {
    shield: 'M12 3 4 6v5c0 5 4 8.5 8 10 4-1.5 8-5 8-10V6z M8.7 12l2.2 2.2 4.5-4.6',
    next: 'm9 6 6 6-6 6', back: 'm15 6-6 6 6 6', close: 'M6 6l12 12M18 6 6 18',
    refresh: 'M20 5v5h-5 M4 19v-5h5 M4 10a8 8 0 0 1 15-2l1 2 M20 14a8 8 0 0 1-15 2l-1-2',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
    send: 'm21 3-7 18-3-8-8-3 18-7zM11 13 21 3',
    undo: 'm9 14-5-5 5-5M4 9h10a6 6 0 0 1 0 12h-2',
    json: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6M10 11c-2 0 0 4-3 4 3 0 1 4 3 4M14 11c2 0 0 4 3 4-3 0-1 4-3 4',
    down: 'm6 9 6 6 6-6',
    arrow: 'M4 12h16m-6-6 6 6-6 6',
    unsubscribe: 'M3 5h18v9M3 5v14h9M3 6l9 7 9-7M15 19h6',
    erase: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    correct: 'm4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1z M14 6l4 4',
    marketing: 'M4 6h16v12H4z M4 7l8 6 8-6',
    portable: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    restrict: 'M8 11V8a4 4 0 0 1 8 0v3M5 11h14v10H5zM12 15v2',
    access: 'M6 3h8l4 4v14H6z M14 3v5h4M9 12h6M9 16h4',
  };
  const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name] || paths.shield}"/></svg>`;
  const normalize = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  window.mountPrivacyInbox = (host, { esc, dateTime, reloadCustomers }) => {
    const drafts = new Map();
    let plan = null, changes = {}, reload = false;
    function resetAction() { plan = null; changes = {}; confirming = false; error = ''; }
    let rows = [], filter = 'all', query = '', page = 1, selected = null;
    let loading = false, saving = false, confirming = false, error = '';
    const active = () => dialog.isConnected && window.AUTH?.isAdmin?.();
    const status = row => `<span class="pr-state" data-state="${esc(row.status)}">${labels[row.status]}</span>`;
    const mark = row => `<span class="pr-mark" data-kind="${esc(row.kind)}">${icon(row.kind)}</span>`;
    const tool = (action, name, title) => `<button type="button" class="pr-tool" data-action="${action}" title="${title}" aria-label="${title}">${icon(name)}</button>`;
    host.innerHTML = `<button type="button" class="pr-launch" aria-haspopup="dialog"></button>
      <dialog class="pr-modal" aria-labelledby="pr-title"></dialog>`;
    const launch = host.querySelector('.pr-launch');
    const dialog = host.querySelector('dialog');
    const find = selector => dialog.querySelector(selector);
    function summary() {
      const open = rows.filter(row => row.status !== 'resolved').length;
      launch.innerHTML = `<span class="pr-emblem">${icon('shield')}</span>
        <strong>Solicitări GDPR</strong><span class="pr-count">${loading ? '…' : error && !rows.length ? 'Reîncearcă' : open === 1 ? '1 deschisă' : open + ' deschise'}</span>
        <span class="pr-link">${icon('next')}</span>`;
    }
    function renderList() {
      const needle = normalize(query);
      const matches = needle ? rows.filter(row => normalize(row.email + ' ' + row.label).includes(needle)) : rows;
      const filtered = matches.filter(row => filter === 'all' || row.status === filter);
      const total = filtered.length;
      const pages = Math.max(1, Math.ceil(total / pageSize));
      page = Math.min(page, pages);
      const start = (page - 1) * pageSize;
      find('.pr-filters').innerHTML = Object.entries(tabs).map(([key, title]) =>
        `<button type="button" data-filter="${key}" aria-pressed="${filter === key}">${title}<b>${key === 'all' ? matches.length : matches.filter(row => row.status === key).length}</b></button>`
      ).join('');
      const box = find('.pr-items');
      box.scrollTop = 0;
      box.innerHTML = total ? filtered.slice(start, start + pageSize).map(row => `
        <button type="button" class="pr-item" data-id="${esc(row.id)}">
          ${mark(row)}<span class="pr-copy"><strong>${esc(row.label)}</strong><small>${esc(row.email)}</small></span>
          <time>${esc(dateTime(row.created_at))}</time>${status(row)}${icon('next')}
        </button>`).join('') :
        `<div class="pr-empty">${icon('shield')}<b>${loading ? 'Se încarcă…' : error ? 'Lista nu este disponibilă' : !rows.length ? 'Nicio solicitare confirmată' : 'Niciun rezultat'}</b>
          ${!loading && !error && rows.length ? '<button data-action="reset">Resetează filtrele</button>' : ''}</div>`;
      const first = Math.max(1, Math.min(page - 2, pages - 4));
      find('.pr-pager').innerHTML = total ? `<small>${start + 1}–${Math.min(start + pageSize, total)} din ${total}</small>
        ${tool('prev', 'back', 'Pagina anterioară')}
        ${Array.from({ length: Math.min(5, pages) }, (_, i) => first + i).map(n => `<button type="button" class="pr-tool" data-page="${n}" aria-label="Pagina ${n}" aria-current="${page === n ? 'page' : 'false'}">${n}</button>`).join('')}
        ${tool('next', 'next', 'Pagina următoare')}` : '';
      if (total) {
        find('[data-action="prev"]').disabled = page === 1;
        find('[data-action="next"]').disabled = page === pages;
      }
    }
    async function prepare() {
      if (!active() || saving || selected?.status !== 'working') return;
      saving = true;
      dialog.querySelectorAll('button').forEach(button => { button.disabled = true; });
      find('[data-action="prepare"]').textContent = 'Se verifică datele…';
      try {
        plan = await window.SHOP_API.previewPrivacyRequest(selected.id);
        error = '';
      } catch (e) { error = e.message; }
      finally { saving = false; if (active()) render(); }
    }
    function attachment(kind, file) {
      const name = kind === 'access' ? 'cubis-date-personale.json' : 'cubis-portabilitate.json';
      const bytes = new TextEncoder().encode(file).length;
      const size = bytes < 1000 ? bytes + ' B' : (bytes / 1000).toLocaleString('ro-RO', { maximumFractionDigits: 1 }) + ' KB';
      return `<details class="pr-attachment">
        <summary>
          <span class="pr-doc">${icon('json')}</span>
          <span class="pr-filename"><strong>${name}</strong><small>Fișier JSON · ${size}</small></span>
          <span class="pr-preview"><span>Vezi fișierul</span><span>Ascunde</span>${icon('down')}</span>
        </summary>
        <pre tabindex="0" aria-label="Conținutul fișierului JSON">${esc(file)}</pre>
      </details>`;
    }
    function operationScope(kind) {
      const icons = {
        erase: ['erase', 'unsubscribe', 'shield'],
        marketing: ['unsubscribe', 'shield'],
        restrict: ['restrict', 'shield'],
      }[kind];
      // Keep the API's complete description, including any eligibility warnings.
      const lines = plan.scope.split('. ');
      if (!plan.available || !icons || lines.length !== icons.length) return `<p>${esc(plan.scope)}</p>`;
      return `<ul class="pr-effects">${lines.map((text, i) => `<li>
        <span class="pr-effect-icon">${icon(icons[i])}</span>
        <span>${esc(text)}${i < lines.length - 1 ? '.' : ''}</span>
      </li>`).join('')}</ul>`;
    }
    function correctionFields() {
      if (!plan.fields.length) return '';
      if (confirming) return `<dl class="pr-changes">${plan.fields.filter(f => f.key in changes).map(f => `
        <div><dt>${esc(f.label)}</dt><dd><span>${esc(f.value || 'Necompletat')}</span>
          ${icon('arrow')}<strong>${esc(changes[f.key])}</strong></dd></div>`).join('')}</dl>`;
      return `<div class="pr-fields">${plan.fields.map(f => `
        <label>${esc(f.label)}
          <input data-field="${esc(f.key)}" maxlength="${f.max}" value="${esc(changes[f.key] ?? f.value)}">
        </label>`).join('')}</div>`;
    }
    function actionPanel(row) {
      if (row.status !== 'working') return '';
      if (!plan) return confirming ? '<div class="pr-note">Se trimite doar răspunsul. Datele nu se modifică.</div>' :
        `<button type="button" class="pr-prepare" data-action="prepare">${icon(row.kind)}${actions[row.kind] || 'Verifică datele'}${icon('next')}</button>`;
      return `<section class="pr-operation" data-kind="${esc(row.kind)}" aria-labelledby="pr-operation-title">
        <div class="pr-operation-head">
          <span class="pr-action-icon">${icon(row.kind === 'access' ? 'send' : row.kind)}</span>
          <strong id="pr-operation-title">${esc(plan.title)}</strong>
          ${!confirming ? `<button type="button" data-action="discard" aria-label="Renunță la operațiune" title="Renunță la operațiune">${icon('undo')}Renunță</button>` : ''}
        </div>
        ${operationScope(row.kind)}
        ${plan.file ? attachment(row.kind, plan.file) : ''}
        ${correctionFields()}
      </section>`;
    }
    function canSubmit() {
      if (selected.status === 'new') return true;
      if (!plan) return !!drafts.get(selected.id)?.trim();
      return plan.available && (!plan.fields.length || Object.keys(changes).length > 0) &&
        (!confirming || !!find('[data-verified]')?.checked);
    }
    function details(row) {
      const draft = drafts.get(row.id) || '';
      const resolved = row.status === 'resolved';
      const action = row.status === 'new' ? 'Preia cererea' : plan
        ? (confirming ? (row.kind === 'erase' ? 'Șterge și trimite' : 'Aplică și trimite') : 'Verifică operațiunea')
        : (confirming ? 'Trimite și finalizează' : 'Doar răspuns');
      return `<div class="pr-content">
        <div class="pr-meta">${mark(row)}<div class="pr-copy"><strong>${esc(row.label)}</strong><small>${esc(dateTime(row.created_at))}</small></div>${status(row)}</div>
        <div class="pr-message"><small>${confirming ? 'Destinatar' : 'Solicitant'}</small><strong>${esc(row.email)}</strong>
          ${!confirming ? `<p>${esc(row.details || 'Fără detalii suplimentare.')}</p>` : ''}</div>
        ${actionPanel(row)}
        ${resolved || confirming ? `<div class="pr-message pr-reply"><small>${resolved ? 'Răspuns trimis' : 'Răspuns de trimis'}</small><p>${esc(resolved ? row.reply : [plan?.receipt, draft.trim()].filter(Boolean).join('\n\n'))}</p></div>` : ''}
        ${row.status === 'working' && !confirming ? `<label class="pr-editor">${plan ? 'Mesaj suplimentar (opțional)' : 'Răspuns către client'}<textarea rows="4" maxlength="2000" placeholder="Scrie răspunsul…">${esc(draft)}</textarea><small>${draft.length} / 2000</small></label>` : ''}
        ${plan && confirming ? '<label class="pr-verify"><input type="checkbox" data-verified> Am verificat identitatea, destinatarul și operațiunea descrisă.</label>' : ''}
        ${resolved ? '' : `<div class="pr-note">${icon('shield')}${confirming ? 'Vei trimite răspunsul prin e-mail și vei închide cererea.' : 'Verifică identitatea și datele clientului înainte de procesare.'}</div>`}
      </div>
      <footer class="pr-actions"><button type="button" data-action="back">${confirming ? 'Editează' : plan ? 'Înapoi' : 'Înapoi la listă'}</button>
        ${resolved ? '' : `<button type="button" class="pr-primary ${plan && confirming && row.kind === 'erase' ? 'pr-danger' : ''}" data-action="submit" ${canSubmit() ? '' : 'disabled'}>${icon(row.status === 'new' ? 'shield' : 'send')}${action}</button>`}</footer>`;
    }
    function render() {
      summary();
      dialog.classList.toggle('is-detail', !!selected);
      const title = confirming ? 'Confirmă trimiterea' : selected ? 'Detalii solicitare' : 'Solicitări GDPR';
      dialog.innerHTML = `<header class="pr-top">
        ${selected ? tool('back', 'back', 'Înapoi') : `<span class="pr-emblem">${icon('shield')}</span>`}
        <h2 tabindex="-1" id="pr-title">${title}</h2>
        ${!selected ? tool('refresh', 'refresh', 'Actualizează') : ''}${tool('close', 'close', 'Închide')}
      </header>
      ${error ? `<div class="pr-error" role="alert">${esc(error)}</div>` : ''}
      ${selected ? details(selected) : `<div class="pr-bar"><div class="pr-filters"></div>
        <label class="pr-search">${icon('search')}<input type="search" aria-label="Caută în solicitări" placeholder="E-mail sau tip de cerere" value="${esc(query)}"></label></div>
        <div class="pr-items"></div><footer class="pr-pager"></footer>`}`;
      if (!selected) {
        renderList();
        find('[data-action="refresh"]').disabled = loading;
      }
      if (dialog.open) find('h2').focus();
    }
    async function refresh() {
      if (loading || saving) return;
      loading = true;
      error = '';
      summary();
      if (dialog.open) render();
      try {
        const data = await window.SHOP_API.listPrivacyRequests();
        if (active()) rows = data;
      } catch (e) { error = e.message; }
      finally {
        loading = false;
        if (active()) dialog.open ? render() : summary();
      }
    }
    async function submit() {
      if (!active() || saving || !selected || selected.status === 'resolved') return;
      const row = selected;
      const reply = (drafts.get(row.id) || '').trim();
      if (row.status === 'working') {
        if (!canSubmit()) return;
        if (!confirming) { confirming = true; error = ''; render(); return; }
      }
      saving = true;
      dialog.querySelectorAll('button').forEach(button => { button.disabled = true; });
      find('[data-action="submit"]').textContent = 'Se salvează…';
      const next = row.status === 'new' ? 'working' : 'resolved';
      try {
        const result = plan
          ? await window.SHOP_API.executePrivacyRequest(row.id, row.kind, plan.revision, changes, reply)
          : await window.SHOP_API.updatePrivacyRequest(row.id, next, next === 'resolved' ? reply : '');
        if (!active()) return;
        row.status = next;
        if (next === 'resolved') {
          if (plan && ['correct','erase','restrict'].includes(row.kind)) reload = true;
          row.reply = result?.reply || reply;
          drafts.delete(row.id);
          resetAction();
        }
        error = '';
        confirming = false;
      } catch (e) { error = e.message; }
      finally { saving = false; if (active()) render(); }
    }
    function back() {
      if (saving) return;
      if (!selected) { dialog.close(); return; }
      if (confirming) confirming = false;
      else if (plan) resetAction();
      else selected = null;
      error = '';
      render();
    }
    launch.onclick = () => {
      if (!active()) return;
      selected = null;
      plan = null; changes = {}; confirming = false;
      render();
      dialog.showModal();
      if (error) void refresh();
    };
    dialog.onclose = () => {
      selected = null;
      plan = null;
      changes = {};
      dialog.replaceChildren();
      if (reload && active()) void reloadCustomers();
    };
    dialog.oncancel = event => { event.preventDefault(); back(); };
    dialog.oninput = event => {
      if (event.target.hasAttribute('data-verified') || event.target.hasAttribute('data-field')) {
        const key = event.target.dataset.field;
        if (key) {
          const value = event.target.value.trim();
          if (value === plan.fields.find(field => field.key === key).value) delete changes[key];
          else changes[key] = value;
        }
        find('[data-action="submit"]').disabled = !canSubmit();
      }
      if (event.target.type === 'search') { query = event.target.value; page = 1; renderList(); }
      if (event.target.tagName === 'TEXTAREA') {
        const value = event.target.value;
        drafts.set(selected.id, value);
        find('.pr-editor small').textContent = value.length + ' / 2000';
        find('[data-action="submit"]').disabled = !canSubmit();
      }
    };
    dialog.onclick = event => {
      if (saving) return;
      if (event.target === dialog) {
        const r = dialog.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
        return;
      }
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      const { action, filter: tab, page: target, id } = button.dataset;
      if (action === 'close') { dialog.close(); return; }
      if (action === 'refresh') { void refresh(); return; }
      if (action === 'back') { back(); return; }
      if (action === 'prepare') { void prepare(); return; }
      if (action === 'discard') { resetAction(); render(); return; }
      if (action === 'submit') { void submit(); return; }
      if (id && !loading) { selected = rows.find(row => row.id === id); resetAction(); render(); return; }
      if (tab) { filter = tab; page = 1; }
      if (target) page = Number(target);
      if (action === 'next') ++page;
      if (action === 'prev') --page;
      if (action === 'reset') { query = ''; filter = 'all'; page = 1; find('input').value = ''; }
      renderList();
    };
    void refresh();
  };
})();
