(() => {
  const panel = document.getElementById('tab-shop-phone');
  const get = name => panel.querySelector('#phone-' + name);
  const { days, placements, options, createEditor, request, validDay, placementPreview, todayLabel } = window.cubisPhone;
  const symbols = {
    desktop: '<rect x="2" y="3" width="20" height="14" rx="3"/><path d="M12 17v4m-5 0h10"/>',
    mobile: '<rect x="5.5" y="2" width="13" height="20" rx="3"/><path d="M11 18.5h2"/>',
    both: '<rect x="14" y="9" width="8" height="13" rx="2"/><path d="M10 16H4q-2 0-2-2V5q0-2 2-2h14q2 0 2 2v1M8 16v4m-3 0h6"/>',
    home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2Z"/>',
    all: '<path d="m3 7 9-4 9 4-9 4zm0 5 9 4 9-4m-18 5 9 4 9-4"/>',
  };
  let editor;
  const dayRows = days.map((name, i) => {
    const row = document.createElement('div');
    row.className = 'phone-day';
    row.innerHTML = '<button type="button" class="phone-switch" role="switch" aria-label="Deschis ' + name.toLowerCase() +
      '"><i></i>' + name + '</button><span>Închis</span><div><input type="time" aria-label="' + name +
      ' – deschidere"><em>–</em><input type="time" aria-label="' + name + ' – închidere"></div>';
    const button = row.querySelector('button');
    const inputs = row.querySelectorAll('input');
    button.onclick = () => editor.day(i, { open: button.getAttribute('aria-checked') !== 'true' });
    inputs[0].oninput = () => editor.day(i, { from: inputs[0].value });
    inputs[1].oninput = () => editor.day(i, { to: inputs[1].value });
    get('days').append(row);
    return { row, button, inputs };
  });
  const placeRows = placements.map(({ key, name, hint }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('role', 'switch');
    button.className = 'phone-switch';
    button.setAttribute('aria-label', name);
    button.innerHTML = '<span class="phone-preview" aria-hidden="true"></span><span>' + name + '<small>' + hint + '</small></span><i></i>';
    if (key === 'floating') button.setAttribute('aria-controls', 'phone-options');
    button.onclick = () => editor.toggle(key);
    get('places').append(button);
    return { button, key };
  });
  const choiceRows = options.flatMap(({ key, name, choices }) => {
    const group = document.createElement('div');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', name);
    const label = document.createElement('span');
    label.className = 'phone-option-label';
    label.textContent = key === 'floatingDevice' ? 'Dispozitive cu buton flotant' : 'Pagini cu buton flotant';
    get('options').append(label, group);
    return Object.entries(choices).map(([value, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24">' + symbols[value] + '</svg>' + label;
      button.onclick = () => editor.choose(key, value);
      group.append(button);
      return { button, key, value };
    });
  });

  function render({ draft, phone, busy, error, saved, dirty, conflict, invalid }) {
    const locked = busy || conflict;
    get('feedback').hidden = !error && !!draft;
    get('feedback').querySelector('span').textContent = error || 'Se încarcă programul…';
    get('feedback').classList.toggle('has-error', !!error);
    get('retry').hidden = !error || (!!draft && !conflict);
    get('content').hidden = !draft;
    if (!draft) return;
    get('number').textContent = phone || 'Număr necompletat';
    get('today').querySelector('span').textContent = todayLabel(draft.week);
    const count = placements.filter(p => draft[p.key]).length;
    get('count').textContent = count + ' din ' + placements.length + ' active';
    get('note').hidden = window.cubisWhatsApp.validPhone(phone);
    get('configure').querySelector('span').textContent = phone ? 'Modifică' : 'Adaugă număr';
    get('configure').disabled = busy || dirty;
    get('configure').title = dirty ? 'Salvează sau anulează modificările înainte de a deschide Datele firmei.' : 'Deschide Datele firmei';
    placeRows.forEach(({ button, key }) => {
      button.disabled = locked;
      if (button.getAttribute('aria-checked') !== String(draft[key])) {
        button.setAttribute('aria-checked', String(draft[key]));
        button.querySelector('.phone-preview').innerHTML = placementPreview(key, draft[key]);
      }
    });
    get('options').hidden = !draft.floating;
    choiceRows.forEach(({ button, key, value }) => {
      button.disabled = locked;
      button.setAttribute('aria-pressed', String(draft[key] === value));
    });
    dayRows.forEach(({ row, button, inputs }, i) => {
      const day = draft.week[i];
      button.disabled = locked;
      button.setAttribute('aria-checked', String(day.open));
      row.querySelector('span').hidden = day.open;
      row.querySelector('div').hidden = !day.open;
      inputs.forEach((input, index) => {
        const value = index ? day.to : day.from;
        if (input.value !== value) input.value = value;
        input.disabled = locked || !day.open;
        input.setAttribute('aria-invalid', String(!validDay(day)));
      });
    });
    get('weekdays').disabled = locked || !validDay(draft.week[0]);
    get('reset').hidden = !dirty || conflict;
    get('reset').disabled = busy;
    get('save').disabled = locked || invalid >= 0 || !dirty;
    get('save').querySelector('span').textContent = busy ? 'Se salvează…' : 'Salvează';
    get('status').classList.toggle('has-error', invalid >= 0);
    get('status').textContent = invalid >= 0 ? days[invalid] + ' · Alege ora de închidere după ora de deschidere.' :
      saved ? 'Programul și afișarea au fost salvate.' : dirty ? 'Modificări nesalvate' : 'Clienții te pot suna și în afara programului.';
    if (error) get('feedback').scrollIntoView({ block: 'nearest' });
  }

  function syncPage() {
    editor?.dispose();
    editor = null;
    if (!panel.classList.contains('active') || !window.AUTH?.isAdmin?.()) {
      get('content').hidden = true;
      get('number').textContent = '';
      return;
    }
    editor = createEditor({
      settings: body => request(window.AUTH.getToken(), body),
      company: () => window.SHOP_API.getCompanySettings(),
    }, render);
    void editor.load();
  }

  get('save').onclick = () => editor.save();
  get('retry').onclick = () => editor.load();
  get('weekdays').onclick = () => editor.weekdays();
  get('reset').onclick = () => editor.reset();
  window.addEventListener('tab-change', syncPage);
  window.addEventListener('auth-change', syncPage);
})();
