// Account management uses the CRM API. The separate updater owns the version card.
(function () {
  const panel = document.getElementById('tab-settings');
  if (!panel || !window.cubisUsers) return;
  const { roles, platforms, statuses, draftFor, isPrimary, canRemove, prepareUser, userList, initials } = window.cubisUsers;
  const $ = id => document.getElementById(id);
  const dialog = $('user-dialog');
  const form = $('user-form');
  const list = $('users-list');
  const search = $('users-search');
  const ownerId = () => window.AUTH?.getUser?.()?.id;
  const token = () => window.AUTH?.getToken?.();
  const isAdmin = () => window.AUTH?.isAdmin?.() && token();
  const paths = {
    back: 'M20 12H4m7-7-7 7 7 7',
    users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8M17 3.2a4 4 0 0 1 0 7.6M22 21v-2a4 4 0 0 0-3-3.9',
    plus: 'M5 12h14M12 5v14', refresh: 'M20 4v6h-6m6 0a8 8 0 1 0-.5 6',
    search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6',
    sort: 'M7 4v16l-4-4m4 4 4-4M13 5h8M13 10h6M15 15h2',
    previous: 'm15 6-6 6 6 6', next: 'm9 6 6 6-6 6', close: 'M6 6l12 12M6 18 18 6',
    user: 'M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8M4 21a8 7 0 0 1 16 0',
    manager: 'M3 7h18v13H3zM9 7V4h6v3M3 12q9 3 18 0M12 12v3',
    admin: 'M12 2q4 3 9 4v6q0 6-9 10-9-4-9-10V6q5-1 9-4Zm-4 10 3 3 5-6',
    at: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm0-4v5c0 5 6 3 6-1a10 10 0 1 0-5 8.6',
    key: 'M9 12a6 6 0 1 1 3 3l-2 2H7v3H3v-4zM16 7h.01',
    eye: 'M2 12Q12 -3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    blind: 'M3 3l18 18M10 5q7-1 12 7l-3 4M6 6l-4 6q6 10 15 6M10 10a3 3 0 0 0 4 4',
    desktop: 'M2 4h20v13H2ZM12 17v3M7 20h10',
    mobile: 'M6 2h12v20H6ZM11 18h2',
    both: 'M11 16H2V4h16v3M8 16v4M5 20h6M14 10h8v11h-8zM18 18h.01',
    edit: 'M14 5l5 5M3 21l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L4 16z',
    remove: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
    check: 'm5 12 5 5L20 6',
  };
  const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
  const esc = text => String(text ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  panel.querySelectorAll('[data-account-icon]').forEach(node => node.insertAdjacentHTML('afterbegin', icon(node.dataset.accountIcon)));
  function choices(id, labels) {
    $(id).innerHTML = Object.entries(labels).map(([key, label]) => `<label>
      <input type="radio" name="${id}" value="${key}"/><span>${icon(key)}${key === 'both' ? 'Ambele' : label}</span>
    </label>`).join('');
  }
  choices('user-role', roles);
  choices('user-platform', platforms);

  let rows = [];
  let page = 1;
  let filter = 'all';
  let alphabetical = false;
  let request = 0;
  let loading = false;
  let failure = '';
  let editing = null;
  let deleting = false;
  let busy = false;

  function identity(row) {
    return `<span class="client-avatar">${esc(initials(row))}</span>
      <div class="account-name"><strong>${esc(row.display_name)}</strong>${row.id === ownerId() ? '<span>Tu</span>' : ''}
      <small>@${esc(row.username)}</small></div>`;
  }
  function userRow(row, index) {
    const locked = !canRemove(row, ownerId());
    const reason = row.id === ownerId() ? 'Nu îți poți șterge propriul cont.' : 'Contul principal este protejat.';
    const name = esc(row.display_name);
    return `<tr data-row="${index}">
      <th scope="row"><div class="account-who">${identity(row)}</div></th>
      <td><span class="account-detail">${icon(row.role)}${roles[row.role]}</span></td>
      <td><span class="account-detail">${icon(row.platform_access)}${platforms[row.platform_access]}</span></td>
      <td><span class="client-status${row.is_active ? ' active' : ''}">${row.is_active ? 'Activ' : 'Inactiv'}</span></td>
      <td><div class="account-actions">
        <button type="button" class="account-btn small" data-row-action="edit" aria-label="Editează ${name}" title="Editează">${icon('edit')}</button>
        <button type="button" class="account-btn small remove" data-row-action="remove" aria-label="Șterge ${name}" title="${locked ? reason : 'Șterge'}" ${locked ? 'disabled' : ''}>${icon('remove')}</button>
      </div></td>
    </tr>`;
  }
  function state(text, action, label) {
    list.innerHTML = `<div class="accounts-empty" role="status">${icon(action === 'retry' ? 'refresh' : 'users')}
      <strong>${esc(text)}</strong>${action ? `<button type="button" class="account-btn" data-state="${action}">${label}</button>` : ''}</div>`;
  }
  function render() {
    const result = userList(rows, search.value, filter, alphabetical, page, Number($('users-limit').value));
    page = result.current;
    $('users-refresh').disabled = loading;
    $('users-sort').setAttribute('aria-pressed', String(alphabetical));
    panel.querySelectorAll('[data-status-filter]').forEach(btn => {
      const key = btn.dataset.statusFilter;
      btn.setAttribute('aria-pressed', String(filter === key));
      btn.querySelector('span').textContent = loading && !rows.length ? '–' : result.totals[key];
    });
    $('users-pagination').hidden = !result.count || Boolean(failure);
    if (failure) return state(failure, 'retry', 'Încearcă din nou');
    if (!rows.length && loading) return state('Se încarcă utilizatorii…');
    if (!rows.length) return state('Nu există încă utilizatori.', 'create', 'Adaugă utilizator');
    if (!result.count) return state('Nu am găsit utilizatori.', 'clear', 'Șterge filtrele');
    list.innerHTML = `<table aria-label="Utilizatori"><thead><tr><th>Utilizator</th><th>Rol</th><th>Acces</th><th>Stare</th><th>Acțiuni</th></tr></thead>
      <tbody>${result.items.map(userRow).join('')}</tbody></table>`;
    $('users-summary-label').textContent = `${result.start + 1}–${result.start + result.items.length} din ${result.count}`;
    const start = Math.max(1, Math.min(page - 2, result.pages - 4));
    const numbers = Array.from({ length: Math.min(5, result.pages) }, (_, index) => index + start);
    $('users-pages').innerHTML = [[page - 1, 'previous'], ...numbers.map(n => [n]), [page + 1, 'next']].map(([n, direction]) => {
      const label = direction ? (direction === 'next' ? 'Pagina următoare' : 'Pagina anterioară') : `Pagina ${n}`;
      return `<button type="button" class="account-btn small" data-page="${n}" aria-label="${label}" ${n === page ? 'aria-current="page"' : ''}
        ${n < 1 || n > result.pages ? 'disabled' : ''}>${direction ? icon(direction) : n}</button>`;
    }).join('');
    list.querySelectorAll('[data-row-action]').forEach(btn => {
      const row = result.items[Number(btn.closest('tr').dataset.row)];
      btn.addEventListener('click', () => openDialog(row, btn.dataset.rowAction === 'remove'));
    });
  }
  function resetResults() {
    page = 1;
    render();
  }
  function clearSearch() {
    search.value = '';
    filter = 'all';
    resetResults();
  }
  async function loadUsers() {
    if (!isAdmin()) return;
    const seq = ++request;
    loading = true;
    failure = '';
    render();
    try {
      const result = await window.API.getUsers(token());
      if (seq === request) rows = result;
    } catch (error) {
      if (seq === request) failure = error.message || 'Lista nu a putut fi încărcată.';
    } finally {
      if (seq === request) {
        loading = false;
        render();
      }
    }
  }
  search.addEventListener('input', resetResults);
  $('users-limit').addEventListener('change', resetResults);
  $('users-sort').addEventListener('click', () => { alphabetical = !alphabetical; resetResults(); });
  panel.querySelectorAll('[data-status-filter]').forEach(btn => btn.addEventListener('click', () => {
    filter = btn.dataset.statusFilter;
    resetResults();
  }));
  $('users-pages').addEventListener('click', event => {
    const btn = event.target.closest('[data-page]');
    if (!btn) return;
    page = Number(btn.dataset.page);
    render();
    $('users-pages').querySelector('[aria-current]')?.focus({ preventScroll: true });
    panel.querySelector('.accounts-tools').scrollIntoView({ block: 'nearest' });
  });
  list.addEventListener('click', event => {
    const action = event.target.closest('button')?.dataset.state;
    if (action === 'clear') clearSearch();
    if (action === 'retry') void loadUsers();
    if (action === 'create') openDialog();
  });
  $('users-refresh').addEventListener('click', () => void loadUsers());
  $('user-add').addEventListener('click', () => openDialog());

  const role = form.elements.namedItem('user-role');
  const platform = form.elements.namedItem('user-platform');
  const active = $('user-active');
  const password = $('user-password');
  const submit = $('user-save-btn');
  function showPassword(visible) {
    password.type = visible ? 'text' : 'password';
    $('user-show-password').innerHTML = icon(visible ? 'blind' : 'eye');
    $('user-show-password').setAttribute('aria-label', visible ? 'Ascunde parola' : 'Arată parola');
  }
  function showError(text = '') {
    $('user-error').hidden = !text;
    $('user-error').textContent = text;
    if (text) $('user-error').scrollIntoView({ block: 'nearest' });
  }
  function updateAccess() {
    const primary = isPrimary(editing);
    const admin = role.value === 'admin';
    if (admin && platform.value === 'mobile') platform.value = 'both';
    $('user-username').disabled = primary;
    for (const input of role) input.disabled = primary;
    for (const input of platform) input.disabled = primary || (admin && input.value === 'mobile');
    active.disabled = primary;
    $('user-lock-hint').hidden = !admin;
    $('user-lock-hint').textContent = primary
      ? 'Contul principal rămâne activ pe ambele dispozitive. Poți modifica numele afișat și parola.'
      : 'Administratorii au nevoie de acces pe desktop.';
    $('user-active-hint').textContent = active.checked ? 'Utilizatorul se poate autentifica.' : 'Autentificarea este blocată.';
  }
  function setBusy(value) {
    busy = value;
    $('user-fields').disabled = value || deleting;
    dialog.querySelectorAll('button').forEach(button => { button.disabled = value; });
    const label = deleting ? 'Șterge contul' : editing ? 'Salvează modificările' : 'Creează contul';
    submit.innerHTML = value ? (deleting ? 'Se șterge…' : 'Se salvează…') : icon(deleting ? 'remove' : 'check') + label;
  }
  function openDialog(row = null, remove = false) {
    if (!isAdmin() || busy || (remove && !canRemove(row, ownerId()))) return;
    editing = row;
    deleting = remove;
    const draft = draftFor(row);
    dialog.classList.toggle('deleting', remove);
    $('user-title').textContent = remove ? 'Ștergi acest cont?' : row ? 'Editează utilizatorul' : 'Adaugă utilizator';
    $('user-subtitle').textContent = remove ? 'Acțiunea este definitivă.' : row ? `@${row.username}` : 'Stabilește datele de conectare și accesul în echipă.';
    $('user-glyph').innerHTML = icon(remove ? 'remove' : row ? 'edit' : 'user');
    $('user-fields').hidden = remove;
    $('user-removal').hidden = !remove;
    $('user-remove-name').innerHTML = remove ? identity(row) : '';
    $('user-display-name').value = draft.display_name;
    $('user-username').value = draft.username;
    $('user-pass-label').textContent = row ? 'Parolă nouă (opțional)' : 'Parolă';
    $('user-pass-hint').textContent = row ? 'Lasă câmpul gol pentru a păstra parola actuală.' : 'Folosește cel puțin 6 caractere.';
    password.value = '';
    password.placeholder = row ? 'Păstrează parola actuală' : 'Cel puțin 6 caractere';
    role.value = draft.role;
    platform.value = draft.platform_access;
    active.checked = draft.is_active;
    showPassword(false);
    updateAccess();
    showError();
    setBusy(false);
    dialog.showModal();
    dialog.querySelector('.account-body').scrollTop = 0;
    (remove ? dialog.querySelector('footer [data-user-close]') : $('user-display-name')).focus();
  }
  $('user-show-password').addEventListener('click', () => showPassword(password.type === 'password'));
  form.addEventListener('input', () => showError());
  form.addEventListener('change', updateAccess);
  dialog.querySelectorAll('[data-user-close]').forEach(button => button.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  dialog.addEventListener('close', () => {
    password.value = '';
    editing = null;
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !isAdmin() || !dialog.open) return;
    const session = token();
    const id = editing?.id;
    const remove = deleting;
    if (remove && !canRemove(editing, ownerId())) return;
    showError();
    try {
      if (remove) {
        setBusy(true);
        await window.API.deleteUser(session, id);
      } else {
        const payload = prepareUser({
          username: $('user-username').value,
          display_name: $('user-display-name').value,
          password: password.value,
          role: role.value,
          platform_access: platform.value,
          is_active: active.checked ? 1 : 0,
        }, Boolean(id));
        setBusy(true);
        if (id) await window.API.updateUser(session, id, payload);
        else await window.API.createUser(session, payload);
      }
      if (token() !== session) return;
      dialog.close();
      if (!id) clearSearch();
      window.BUSINESS_UI?.showToast?.(remove ? 'Contul a fost șters.' : id ? 'Modificările au fost salvate.' : 'Contul a fost creat.');
      void loadUsers();
    } catch (error) {
      if (token() === session) showError(error.message || 'Operația nu a reușit. Încearcă din nou.');
    } finally {
      if (token() === session) setBusy(false);
    }
  });

  window.addEventListener('auth-change', () => {
    ++request;
    rows = [];
    list.replaceChildren();
    $('users-pagination').hidden = true;
    search.value = '';
    failure = '';
    filter = 'all';
    alphabetical = false;
    page = 1;
    if (dialog.open) dialog.close();
    form.reset();
    $('user-remove-name').replaceChildren();
    $('user-subtitle').textContent = '';
    setBusy(false);
    if (panel.classList.contains('active')) void loadUsers();
  });
  window.addEventListener('tab-change', event => {
    if (event.detail === 'settings') void loadUsers();
    else if (dialog.open) dialog.close();
  });
  window.addEventListener('users-change', () => void loadUsers());
  window.SETTINGS = { loadUsers };
})();
