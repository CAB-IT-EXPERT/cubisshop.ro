(() => {
  const panel = document.getElementById('tab-shop-social');
  const { networks, createEditor, request, profileUrl, filterNetworks } = window.cubisSocial;
  const field = key => panel.querySelector('[data-social="' + key + '"]');
  const picker = field('picker');
  const dialog = field('dialog');
  const search = field('search');
  const rows = field('rows');
  let editor;

  function glyph(net) {
    return `<svg class="social-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="${net.path}"/></svg>`;
  }
  function mark(net) {
    return `<span class="social-tile" style="--mark:${net.color}">${glyph(net)}</span>`;
  }
  function control(label, path, key) {
    return `<button type="button" data-act="${key}" aria-label="${label}" title="${label}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></button>`;
  }
  function filter() {
    const matches = filterNetworks(search.value);
    for (const button of picker.children) button.hidden = !matches.some(net => net.id === button.dataset.id);
    field('empty').hidden = matches.length > 0;
  }
  function choose(net) {
    if (dialog.open) dialog.close();
    editor.add(net.id);
    const input = field(net.id);
    input?.focus();
    input?.scrollIntoView({ block: 'nearest' });
  }
  networks.forEach((net, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.id = net.id;
    button.innerHTML = mark(net) + `<span>${net.label}<small>${net.host}</small></span>`;
    button.addEventListener('click', () => choose(net));
    picker.append(button);
    if (index < 5) {
      const shortcut = document.createElement('button');
      shortcut.type = 'button';
      shortcut.innerHTML = mark(net) + net.label;
      shortcut.addEventListener('click', () => choose(net));
      field('quick').append(shortcut);
    }
  });
  field('add').addEventListener('click', () => {
    search.value = '';
    filter();
    dialog.showModal();
    search.focus();
  });
  field('close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  search.addEventListener('input', filter);

  function buildRow(net) {
    const row = document.createElement('div');
    row.className = 'social-row';
    row.dataset.id = net.id;
    row.innerHTML = `
      <label for="profile-${net.id}">${mark(net)}${net.label}</label>
      <div class="social-url">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 15 6-6m-4-3 2-2a5 5 0 0 1 7 7l-3 3m-4 4-2 2a5 5 0 0 1-7-7l3-3"/></svg>
        <input id="profile-${net.id}" data-social="${net.id}" type="url" autocomplete="off" spellcheck="false"
          placeholder="https://${net.example}" aria-describedby="hint-${net.id}">
      </div>
      <div class="social-tools">
        ${control('Mută ' + net.label + ' mai sus', 'm6 15 6-6 6 6', 'up')}
        ${control('Mută ' + net.label + ' mai jos', 'm6 9 6 6 6-6', 'down')}
        ${control('Elimină ' + net.label, 'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7', 'delete')}
      </div>
      <small id="hint-${net.id}"></small>`;
    row.querySelector('input').addEventListener('input', e => editor.set(net.id, e.target.value));
    row.querySelector('[data-act=delete]').addEventListener('click', () => {
      editor.remove(net.id);
      field('add').focus();
    });
    row.querySelector('[data-act=up]').addEventListener('click', () => editor.move(net.id, -1));
    row.querySelector('[data-act=down]').addEventListener('click', () => editor.move(net.id, 1));
    rows.append(row);
    return row;
  }

  function render(state) {
    const { valid, busy, loaded, error, conflict, dirty, saved } = state;
    const locked = busy || conflict;
    field('form').hidden = !loaded;
    field('add').disabled = locked || state.rows.length === networks.length;
    field('quick').hidden = state.rows.length > 0 || locked;
    field('preview').innerHTML = valid.map(row => {
      const net = networks.find(n => n.id === row.network);
      return `<span title="${net.label}" aria-label="${net.label}" role="img">${glyph(net)}</span>`;
    }).join('') || (loaded ? 'Niciun profil de afișat' : '—');
    for (const button of picker.children) {
      const selected = state.rows.some(r => r.network === button.dataset.id);
      button.disabled = locked || selected;
      button.querySelector('small').textContent = selected ? 'Deja adăugat' : networks.find(n => n.id === button.dataset.id).host;
    }
    for (const row of [...rows.children]) {
      if (!state.rows.some(r => r.network === row.dataset.id)) row.remove();
    }
    for (const [index, { network, url }] of state.rows.entries()) {
      const net = networks.find(n => n.id === network);
      const row = field(network)?.closest('.social-row') || buildRow(net);
      if (rows.children[index] !== row) rows.insertBefore(row, rows.children[index]);
      const input = row.querySelector('input');
      if (input.value !== url) input.value = url;
      input.disabled = locked;
      row.querySelector('[data-act=delete]').disabled = locked;
      row.querySelector('[data-act=up]').disabled = locked || !index;
      row.querySelector('[data-act=down]').disabled = locked || index === state.rows.length - 1;
      const invalid = url && !profileUrl(network, url);
      input.setAttribute('aria-invalid', String(Boolean(invalid)));
      row.querySelector('small').textContent = profileUrl(network, url) ? '' :
        network === 'olx' ? 'Lipește linkul profilului OLX sau adresa mini-site-ului, de exemplu magazin.olx.ro.' :
        invalid ? 'Folosește adresa profilului, de exemplu ' + net.example : '';
    }
    const message = field('message');
    message.className = error ? 'is-error' : '';
    message.textContent = error || (busy ? (loaded ? 'Se salvează…' : 'Se încarcă…') :
      saved ? 'Profilurile au fost salvate.' : valid.length < state.rows.length ? 'Completează adresele pentru a salva.' :
      dirty ? 'Modificări nesalvate' : 'Doar profilurile salvate apar pe site.');
    field('retry').hidden = busy || !(conflict || (!loaded && error));
    field('save').disabled = !state.canSave;
    field('reset').hidden = !dirty || conflict;
    field('reset').disabled = busy;
  }
  field('save').addEventListener('click', () => editor?.save());
  field('reset').addEventListener('click', () => editor?.reset());
  field('retry').addEventListener('click', () => editor?.load());

  function init() {
    if (dialog.open) dialog.close();
    editor?.dispose();
    editor = null;
    rows.replaceChildren();
    if (!panel.classList.contains('active') || !window.AUTH?.isAdmin?.()) return;
    editor = createEditor(draft => request(window.AUTH.getToken(), draft), render);
    void editor.load();
  }
  window.addEventListener('tab-change', init);
  window.addEventListener('auth-change', init);
  init();
})();
