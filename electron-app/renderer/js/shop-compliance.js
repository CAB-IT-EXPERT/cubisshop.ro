(() => {
  const api = window.cubisCompliance;
  const $ = id => document.getElementById(id);
  const names = {
    manufacturer_address: 'manufacturer-address', manufacturer_email: 'manufacturer-email',
    eu_responsible_person_name: 'eu-name', eu_responsible_person_email: 'eu-email',
    eu_responsible_person_address: 'eu-address', product_model: 'model', product_identifier: 'identifier',
    safety_warnings_ro: 'safety-warnings', safety_documents: 'safety-documents', compliance_documents: 'compliance-documents',
  };
  const input = key => $('shop-product-' + names[key]);
  const paths = {
    shield: 'M12 3 4 6v5c0 5 4 8 8 10 4-2 8-5 8-10V6z M9 12l2 2 4-5',
    close: 'M6 6l12 12M6 18 18 6', check: 'm4 12 5 5L20 6',
    factory: 'M3 21V4h4l1 10 6-4v4l7-4v11z M7 17h1m4 0h1m4 0h1',
    person: 'M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0M5 20a7 7 0 0 1 14 0',
    file: 'M5 3h10l4 4v14H5z M14 3v5h5M9 12h6M9 16h4',
    box: 'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10',
  };
  const svg = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
  let editor;
  const send = async (id, body) => {
    try { return await api.request(window.AUTH.getToken(), id, body); }
    catch { return { error: 'Conexiunea cu magazinul nu este disponibilă.' }; }
  };

  function updateSummary() {
    const count = Object.keys(names).filter(key => input(key).value.trim()).length + Number(!!$('shop-product-ce').value);
    $('cp-summary').textContent = count ? (count === 1 ? 'Un câmp personalizat' : count + ' câmpuri personalizate') : 'Folosește datele generale';
  }

  async function start(id) {
    const state = editor = { id, enabled: true };
    const control = $('cp-legal');
    control.checked = true;
    control.disabled = !!id;
    const hint = $('cp-switch-info');
    const sync = () => {
      hint.textContent = control.checked ? 'Afișul UE apare pe pagina produsului.' : 'Ascuns doar pe pagina acestui produs.';
    };
    control.onchange = sync;
    sync();
    updateSummary();
    if (!id) return;
    hint.textContent = 'Se verifică afișarea…';
    const result = await send(id);
    if (state !== editor) return;
    if (result.error) {
      hint.textContent = 'Setare indisponibilă. Redeschide produsul.';
      return;
    }
    control.checked = state.enabled = result.showLegalNotice;
    control.disabled = false;
    sync();
  }

  async function saveNotice(id) {
    const control = $('cp-legal');
    if (!editor || control.disabled || editor.enabled === control.checked) return '';
    const enabled = control.checked;
    const result = await send('', { productId: id, showLegalNotice: enabled });
    if (result.showLegalNotice !== enabled) return 'Afișarea garanției nu s-a salvat. ' + (result.error || 'Verifică produsul.');
    editor.enabled = enabled;
    return '';
  }

  async function open(local) {
    if ($('cp-dialog')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'cp-dialog';
    dialog.setAttribute('aria-labelledby', 'cp-title');
    dialog.innerHTML = `<form novalidate>
      <header><span>${svg('shield')}</span><div><small>${local ? 'Produs individual' : 'Toate produsele'}</small>
        <h2 id="cp-title">${local ? 'Conformitate produs' : 'Conformitate generală'}</h2></div>
        <button type="button" aria-label="Închide" data-dismiss>${svg('close')}</button></header>
      <main><p class="cp-note">${local ? 'Completează doar ce diferă. Golește un câmp ca să revină la valoarea generală.' : 'Introdu doar date valabile pentru întregul catalog. Câmpurile completate în produs au prioritate.'}</p>
        <div class="cp-fields">Se încarcă…</div>
      </main>
      <div role="alert" hidden></div>
      <footer><button type="button" data-dismiss>Renunță</button>
        <button type="submit" disabled>${svg('check')}${local ? 'Aplică în produs' : 'Salvează'}</button>
      </footer></form>`;
    document.body.append(dialog);
    const form = dialog.querySelector('form');
    const submit = form.querySelector('[type=submit]');
    const error = form.querySelector('[role=alert]');
    const report = message => { error.hidden = !message; error.textContent = message; };
    dialog.querySelectorAll('[data-dismiss]').forEach(button => button.onclick = () => dialog.close());
    dialog.onclose = () => dialog.remove();
    dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
    dialog.onkeydown = e => e.stopPropagation();
    dialog.showModal();
    const config = await send('');
    if (!dialog.open) return;
    const host = dialog.querySelector('.cp-fields');
    host.textContent = '';
    if (config.error) {
      report(config.error);
      if (!local) return;
    }
    const defaults = config.defaults || {};
    api.sections.forEach(({ title, fields, local: localOnly }, index) => {
      if (!local && localOnly) return;
      const group = document.createElement('section');
      group.innerHTML = `<h3>${svg(['box','factory','person','file'][index])}${title}</h3>`;
      for (const field of fields) {
        const { key, label, type, max } = field;
        const row = document.createElement('label');
        if (field.wide) row.className = 'cp-full';
        row.innerHTML = `<span>${label}<small></small></span>`;
        const el = document.createElement(type === 'text' || type === 'links' ? 'textarea' : 'input');
        el.name = key;
        el.maxLength = max;
        el.value = local ? input(key).value : api.asText(defaults[key]);
        const inherited = local && api.asText(defaults[key]);
        el.placeholder = inherited || (type === 'links' ? 'https://…  ·  un link pe rând' : type === 'email' ? 'nume@exemplu.ro' : 'Completează dacă se aplică');
        el.oninput = () => {
          row.querySelector('small').textContent = !local ? '' : el.value.trim() ? 'Propriu' : inherited ? 'General' : '';
        };
        el.oninput();
        row.append(el);
        group.append(row);
      }
      if (localOnly) {
        group.insertAdjacentHTML('beforeend', '<label class="cp-full"><span>Marcaj CE</span><select name="ce"><option value="">Nespecificat</option><option value="yes">Aplicabil</option><option value="no">Nu se aplică</option></select></label>');
        group.querySelector('select').value = $('shop-product-ce').value;
      }
      host.append(group);
    });
    submit.disabled = false;
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      report('');
      try {
        const draft = api.prepare(Object.fromEntries(new FormData(form)), local);
        if (local) {
          for (const [key, value] of Object.entries(draft)) input(key).value = value;
          $('shop-product-ce').value = form.elements.ce.value;
          updateSummary();
        } else {
          submit.disabled = true;
          const result = await send('', { version: config.version, defaults: draft });
          if (result.error) return report(result.error);
          window.BUSINESS_UI?.showToast?.('Datele generale de conformitate au fost salvate.', 'success');
        }
        dialog.close();
      } catch (e) { report(e.message); }
      finally { submit.disabled = false; }
    };
  }

  document.addEventListener('click', event => {
    if (event.target.closest('[data-compliance-global]')) open(false);
    if (event.target.closest('[data-compliance-product]')) open(true);
  });
  window.SHOP_COMPLIANCE = { start, saveNotice };
})();
