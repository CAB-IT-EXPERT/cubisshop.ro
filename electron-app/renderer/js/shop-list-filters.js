// Shared by the product list and the three catalog registries.
(function () {
  const { productChoices, productFilterLabel } = window.cubisCatalog;
  const paths = {
    filters: 'M3 7h3m4 0h11M3 17h11m4 0h3M6 7a2 2 0 1 1 4 0 2 2 0 1 1-4 0M14 17a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
    clear: 'M6 6l12 12M6 18 18 6', down: 'm6 9 6 6 6-6', check: 'M4 12l5 5L20 6',
    search: 'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0zM16 16l5 5',
  };
  const icon = name => `<svg class="pe-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
  function picker(group, selected, choose, wireInput) {
    const dialog = document.createElement('dialog');
    dialog.className = 'pm-picker';
    dialog.setAttribute('aria-label', group.label);
    dialog.innerHTML = `<header><strong></strong><button type="button" aria-label="Închide">${icon('clear')}</button></header>
      <label>${icon('search')}<input type="search" autocomplete="off" placeholder="Caută în listă" aria-label="Caută în listă" autofocus></label>
      <section></section>`;
    dialog.querySelector('strong').textContent = group.label;
    document.body.append(dialog);
    dialog.onclose = () => dialog.remove();
    dialog.querySelector('header button').onclick = () => dialog.close();
    const input = dialog.querySelector('input');
    const list = dialog.querySelector('section');
    const update = () => {
      const choices = productChoices(group.options, input.value);
      list.replaceChildren();
      for (const [value, name] of [['', 'Toate'], ...choices]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.choice = value;
        button.setAttribute('aria-pressed', String(selected === value));
        button.textContent = name;
        button.insertAdjacentHTML('beforeend', icon('check'));
        list.append(button);
      }
      if (!choices.length) list.insertAdjacentHTML('beforeend', '<p>Nicio opțiune găsită.</p>');
      list.scrollTop = 0;
    };
    list.onclick = event => {
      const button = event.target.closest('[data-choice]');
      if (!button) return;
      dialog.close();
      choose(button.dataset.choice);
    };
    input.oninput = update;
    wireInput?.(input);
    update();
    dialog.showModal();
  }

  window.renderShopListFilters = function ({ host, groups, filters, expanded, onChange, onToggle, wireInput }) {
    const panel = host.querySelector('.pm-filter-panel');
    const toggle = host.querySelector('.pm-toggle');
    const chips = host.querySelector('.pm-active');
    const active = groups.filter(group => filters[group.key]);
    const set = (key, value) => {
      const next = { ...filters };
      if (value) next[key] = value;
      else delete next[key];
      onChange(next);
    };
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.title = expanded ? 'Restrânge filtrele' : 'Extinde filtrele';
    toggle.innerHTML = `${icon('filters')}Filtre${active.length ? `<b>${active.length}</b>` : ''}${icon('down')}`;
    toggle.onclick = () => onToggle(!expanded);
    const priorField = panel.contains(document.activeElement) && document.activeElement.dataset.filter;
    panel.hidden = !expanded;
    panel.replaceChildren();
    if (expanded) {
      panel.style.setProperty('--pm-columns', String(groups.length === 6 ? 3 : Math.min(groups.length, 4)));
      for (const group of groups) {
        const label = document.createElement('label');
        const title = document.createElement('span');
        title.textContent = group.label;
        const searchable = group.options.length > 10;
        const field = document.createElement(searchable ? 'button' : 'select');
        const value = filters[group.key] || '';
        field.dataset.filter = group.key;
        field.setAttribute('aria-label', group.label);
        field.title = productFilterLabel(group, filters);
        field.classList.toggle('is-set', Boolean(value));
        if (searchable) {
          field.type = 'button';
          field.setAttribute('aria-haspopup', 'dialog');
          field.innerHTML = '<span></span>' + icon('down');
          field.querySelector('span').textContent = productFilterLabel(group, filters, true);
          field.onclick = () => picker(group, value, id => set(group.key, id), wireInput);
        } else {
          field.add(new Option('Toate', ''));
          for (const [id, name] of group.options) field.add(new Option(name, id));
          if (value && !group.options.some(([id]) => id === value)) field.add(new Option('Indisponibil', value));
          field.value = value;
          field.onchange = () => set(group.key, field.value);
        }
        label.append(title, field);
        panel.append(label);
        if (group.key === priorField) field.focus({ preventScroll: true });
      }
    }
    chips.hidden = !active.length;
    chips.replaceChildren();
    for (const group of active) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.remove = group.key;
      button.title = group.label + ' · ' + productFilterLabel(group, filters);
      button.setAttribute('aria-label', 'Elimină ' + button.title);
      button.innerHTML = '<span></span>' + icon('clear');
      button.querySelector('span').textContent = group.label + ' · ' + productFilterLabel(group, filters, true);
      button.onclick = () => set(group.key, '');
      chips.append(button);
    }
    if (active.length) {
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'pm-reset';
      reset.textContent = 'Șterge filtrele';
      reset.onclick = () => onChange({});
      chips.append(reset);
    }
  };
})();
