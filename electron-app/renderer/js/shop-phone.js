(() => {
  const panel = document.getElementById('tab-shop-phone');
  const get = name => panel.querySelector('#phone-' + name);
  const { days, placements, createEditor, request, validDay, placementPreview, todayLabel } = window.cubisPhone;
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
  const renderPages = window.mountFloatingPages(get('pages'), key => editor?.togglePage(key));
  const renderDevices = window.mountFloatingDevices(get('options'), value => editor?.choose('floatingDevice', value));
  const special = mountSpecialHours();

  function mountSpecialHours() {
    const { shortcuts, durations, lastDay, moveStart, specialPreset, specialPreview, romanianTime, periodLabel, hours } = window.cubisPhone;
    const { scheduleGroups, findScheduleIcons, periodIcon, scheduleIconSvg } = window.cubisPhone;
    const dialog = get('special'), form = dialog.querySelector('form');
    const preview = get('special-preview'), warning = get('special-error');
    const fields = ['start','end','from','to','special-label'].map(get);
    const [start, end, from, to, label] = fields;
    const submit = get('special-save');
    let draft, week, index, range, open, deleting, locked, previousStart, saving = false;
    const paths = [
      'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
      'M3 18h18M5 14a7 7 0 1 1 14 0M12 2v3M4 5l2 2m12 0 2-2M2 14h20',
      'M3 19h18M8 19l4-10M2 8a10 10 0 0 1 19 7L2 8ZM9 10c2-5 5-6 6-5s1 4-1 7',
      'M12 2 5 11h3l-5 7h18l-5-7h3L12 2ZM12 18v4',
      'm10 4 2.4 6.6L19 13l-6.6 2.4L10 22l-2.4-6.6L1 13l6.6-2.4ZM19 2v6m-3-3h6',
    ];
    const icon = path => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
    const picker = get('icon-picker'), trigger = get('icon-pick'), search = get('icon-search'), grid = get('icon-grid');
    let selected, group;
    function renderIcons() {
      for (const button of get('icon-groups').children) {
        button.setAttribute('aria-pressed', String(group === button.textContent));
      }
      grid.replaceChildren();
      for (const { id, name } of findScheduleIcons(search.value, group)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.innerHTML = scheduleIconSvg(id);
        button.append(name);
        button.setAttribute('aria-pressed', String(selected === id));
        button.onclick = () => chooseIcon(id);
        grid.append(button);
      }
      if (!grid.children.length) {
        const empty = document.createElement('p');
        empty.textContent = 'Niciun rezultat. Încearcă alt cuvânt sau alege „Toate”.';
        grid.append(empty);
      }
      grid.scrollTop = 0;
    }
    for (const name of scheduleGroups) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = name;
      button.onclick = () => { group = name; renderIcons(); };
      get('icon-groups').append(button);
    }
    function togglePicker(visible) {
      form.hidden = visible;
      picker.hidden = !visible;
      dialog.setAttribute('aria-labelledby', visible ? 'phone-icon-heading' : 'phone-special-heading');
      if (!visible) return trigger.focus();
      group = scheduleGroups[0];
      search.value = '';
      get('icon-auto').setAttribute('aria-pressed', String(!selected));
      get('icon-none').setAttribute('aria-pressed', String(selected === 'none'));
      renderIcons();
      search.focus();
      grid.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
    }
    function chooseIcon(id) {
      selected = id;
      update();
      togglePicker(false);
    }
    trigger.onclick = () => togglePicker(true);
    get('icon-back').onclick = () => togglePicker(false);
    get('icon-auto').onclick = () => chooseIcon(undefined);
    get('icon-none').onclick = () => chooseIcon('none');
    search.oninput = renderIcons;
    const shortcutsBar = get('shortcuts');
    shortcuts.forEach((name, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.innerHTML = icon(paths[i]);
      button.append(name);
      button.onclick = () => {
        const preset = specialPreset(name);
        const match = draft.specialHours.findIndex(p => p.start === preset.start && p.end === preset.end);
        show(match, draft.specialHours[match] || preset);
      };
      shortcutsBar.append(button);
    });
    const times = durations.map(duration => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = duration + ' zile';
      button.onclick = () => { end.value = lastDay(start.value, duration); update(); };
      get('durations').append(button);
      return button;
    });
    const read = () => ({
      start: start.value, end: range ? end.value : start.value, label: label.value.trim(), open, icon: selected,
      from: open ? from.value : '09:00', to: open ? to.value : '14:00',
    });
    function update(message = '') {
      const row = deleting ? draft.specialHours[index] : read();
      const view = deleting ? { details: periodLabel(row) + ' · ' + hours(row),
        note: 'În aceste zile se va aplica programul obișnuit.' } :
        specialPreview(week, draft.specialHours, index, row);
      get('start-title').textContent = range ? 'Prima zi' : 'Data';
      end.parentElement.hidden = !range;
      get('durations').hidden = !range;
      times.forEach((button, i) => button.setAttribute('aria-pressed', String(!!end.value && end.value === lastDay(start.value, durations[i]))));
      preview.querySelector('b').hidden = deleting;
      end.min = start.value;
      get('special-times').hidden = !open;
      for (const [key, active] of Object.entries({ single: !range, range, open, closed: !open })) {
        get(key).setAttribute('aria-pressed', String(active));
      }
      warning.textContent = message || view.error || '';
      warning.hidden = !warning.textContent;
      preview.hidden = !!view.error;
      const symbol = periodIcon(row);
      const art = scheduleIconSvg(symbol?.id);
      preview.querySelector('i').innerHTML = art;
      trigger.querySelector('i').innerHTML = art || get('icon-none').querySelector('svg').outerHTML;
      trigger.title = symbol ? (selected ? '' : 'Automat · ') + symbol.name : 'Fără iconiță';
      trigger.setAttribute('aria-label', 'Alege o iconiță · ' + trigger.title);
      preview.querySelector('strong').textContent = row.label || 'Program special';
      preview.querySelector('span').textContent = view.details;
      preview.querySelector('small').textContent = view.note;
      for (const el of form.elements) el.disabled = saving;
      submit.disabled = !!view.error || saving || locked;
      submit.textContent = saving ? 'Se salvează…' : deleting ? 'Șterge perioada' : 'Salvează perioada';
    }
    function show(i, row, remove = false) {
      index = i;
      deleting = remove;
      open = row.open;
      range = row.start !== row.end;
      start.value = row.start;
      previousStart = row.start;
      end.value = row.end;
      from.value = row.from;
      to.value = row.to;
      label.value = row.label;
      selected = row.icon;
      form.hidden = false;
      picker.hidden = true;
      dialog.setAttribute('aria-labelledby', 'phone-special-heading');
      get('special-heading').textContent = remove ? 'Ștergi această perioadă?' : i < 0 ? 'Program special nou' : 'Editează perioada';
      get('special-fields').hidden = remove;
      dialog.classList.toggle('is-removing', remove);
      update();
      dialog.showModal();
      (remove ? get('special-cancel') : label).focus();
    }
    get('add-special').onclick = () => show(-1, specialPreset());
    get('special-cancel').onclick = get('special-close').onclick = () => dialog.close();
    dialog.oncancel = event => {
      if (saving || !picker.hidden) event.preventDefault();
      if (!picker.hidden) togglePicker(false);
    };
    for (const el of fields) el.oninput = () => update();
    start.oninput = () => {
      if (start.value) {
        end.value = moveStart({ start: previousStart, end: end.value }, start.value).end;
        previousStart = start.value;
      }
      update();
    };
    get('range').onclick = () => {
      if (!range && end.value <= start.value) end.value = lastDay(start.value, 2);
      range = true;
      update();
    };
    get('single').onclick = () => { range = false; update(); };
    get('closed').onclick = () => { open = false; update(); };
    get('open').onclick = () => { open = true; update(); };
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      saving = true;
      update();
      const active = editor;
      const ok = await active.saveSpecial(index, deleting ? null : read());
      if (editor !== active) return;
      saving = false;
      if (ok || locked) dialog.close();
      else update(get('feedback').querySelector('span').textContent);
    };
    function periodRow(row, i, today) {
      const line = document.createElement('div');
      line.className = 'phone-period';
      const date = document.createElement('span'), name = document.createElement('span');
      const badge = document.createElement('em');
      date.textContent = periodLabel(row);
      name.textContent = row.label || 'Program special';
      name.insertAdjacentHTML('afterbegin', scheduleIconSvg(periodIcon(row)?.id));
      badge.textContent = hours(row);
      badge.className = row.open ? 'custom-hours' : 'closed-hours';
      if (row.start <= today && today <= row.end) {
        line.classList.add('active-period');
        date.prepend('Azi · ');
      }
      line.append(name, date, badge);
      for (const remove of [false, true]) {
        const action = document.createElement('button');
        action.type = 'button';
        action.innerHTML = icon(remove ? 'M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15M10 10v7m4-7v7' :
          'm4 16 12-12a2.83 2.83 0 0 1 4 4L8 20l-5 1ZM14 6l4 4M13 21h8');
        action.title = (remove ? 'Șterge' : 'Editează') + ' · ' + name.textContent + ' · ' + date.textContent;
        action.setAttribute('aria-label', action.title);
        action.onclick = () => show(i, row, remove);
        line.append(action);
      }
      return line;
    }
    let lastRows, renderedDate;
    return {
      close() { dialog.close(); saving = false; },
      render(value, disabled, publishedWeek) {
        draft = value;
        week = publishedWeek;
        locked = disabled;
        const today = romanianTime().date;
        if (lastRows !== draft.specialHours || renderedDate !== today) {
          lastRows = draft.specialHours;
          renderedDate = today;
          const current = get('periods'), past = get('past'), list = past.querySelector('div');
          current.replaceChildren();
          list.replaceChildren();
          lastRows.forEach((row, i) => {
            const line = periodRow(row, i, today);
            if (row.end < today) list.prepend(line);
            else current.append(line);
          });
          past.hidden = !list.childElementCount;
          past.querySelector('summary').textContent = 'Perioade trecute (' + list.childElementCount + ')';
        }
        for (const button of panel.querySelectorAll('.special-hours button:not(dialog button)')) button.disabled = locked;
      },
    };
  }

  function render({ draft, publishedWeek, phone, busy, error, saved, dirty, conflict, invalid }) {
    const locked = busy || conflict;
    get('feedback').hidden = !error && !!draft;
    get('feedback').querySelector('span').textContent = error || 'Se încarcă programul…';
    get('feedback').classList.toggle('has-error', !!error);
    get('retry').hidden = !error || (!!draft && !conflict);
    get('content').hidden = !draft;
    if (!draft) return;
    get('number').textContent = phone || 'Număr necompletat';
    get('today').querySelector('span').textContent = todayLabel(draft.week, new Date(), draft.specialHours);
    special.render(draft, locked, publishedWeek);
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
    renderDevices(draft.floating ? draft.floatingDevice : null, locked);
    renderPages(draft.phonePages, locked, draft.floating);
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
    if (error && (conflict || !get('special').open)) get('feedback').scrollIntoView({ block: 'nearest' });
  }

  function syncPage() {
    special.close();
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
