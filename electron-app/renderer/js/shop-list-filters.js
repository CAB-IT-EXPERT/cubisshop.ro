// Shared by the product list and the three catalog registries.
(function () {
  const { productChoices, productFilterLabel, initialBranches, visibleBranches, partialBranches, branchGuides, branchSelection } = window.cubisCatalog;
  const paths = {
    all: 'm12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
    folder: 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
    folderOpen: 'M3 18V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2M3 18l3-7h16l-3 9H5a2 2 0 0 1-2-2Z',
    leaf: 'M8 5h8l5 5-10 10-8-8V5h5ZM8 9h.01',
    filters: 'M3 7h3m4 0h11M3 17h11m4 0h3M6 7a2 2 0 1 1 4 0 2 2 0 1 1-4 0M14 17a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
    clear: 'M6 6l12 12M6 18 18 6', down: 'm6 9 6 6 6-6', check: 'M4 12l5 5L20 6',
    search: 'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0zM16 16l5 5',
  };
  const icon = name => `<svg class="pe-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
  let currentPicker;
  function picker(field, group, selected, choose, wireInput) {
    if (currentPicker?.field === field) return currentPicker.close(true);
    currentPicker?.close();
    const tree = group.tree;
    const role = tree ? 'tree' : 'listbox';
    const expanded = initialBranches(tree || [], selected);
    const popup = document.createElement('div');
    popup.className = 'pm-picker';
    popup.popover = 'manual';
    popup.id = 'pm-picker';
    popup.innerHTML = `<label class="pm-find">${icon('search')}<input type="search" autocomplete="off" spellcheck="false"
        role="combobox" aria-controls="pm-options" aria-expanded="true" aria-haspopup="${role}" aria-autocomplete="list"
        placeholder="${tree ? 'Caută în categorii…' : 'Caută în listă…'}"></label>
      <div class="pm-tree-tools" hidden><button type="button" data-expand>${icon('all')}<span></span></button>
        <button type="button" data-reset>Resetează</button></div>
      <section id="pm-options" role="${role}"></section>
      <div class="pm-tree-footer" hidden><span aria-live="polite"></span><button type="button">${icon('check')}Aplică</button></div>`;
    const input = popup.querySelector('input');
    const list = popup.querySelector('section');
    const footer = popup.querySelector('.pm-tree-footer');
    const expandAll = popup.querySelector('[data-expand]');
    input.setAttribute('aria-label', 'Caută în ' + group.label);
    list.setAttribute('aria-label', group.label);
    field.setAttribute('aria-expanded', 'true');
    field.setAttribute('aria-controls', popup.id);
    document.body.append(popup);

    // Keep the popup in the top layer so scroll containers cannot clip the tree.
    const listeners = new AbortController();
    const { signal } = listeners;
    const observer = new ResizeObserver(position);
    function close(restoreFocus = false) {
      if (signal.aborted) return;
      listeners.abort();
      observer.disconnect();
      currentPicker = null;
      field.setAttribute('aria-expanded', 'false');
      field.removeAttribute('aria-controls');
      popup.remove();
      if (restoreFocus && field.isConnected) field.focus({ preventScroll: true });
    }
    function position() {
      const rect = field.getBoundingClientRect();
      if (!field.isConnected || !rect.width || rect.top >= innerHeight || rect.bottom <= 0) return close();
      const gap = 6, edge = 10;
      const width = Math.min(innerWidth - 2 * edge, Math.max(rect.width, tree ? 382 : 290));
      const below = innerHeight - edge - rect.bottom - gap;
      const above = rect.top - edge - gap;
      const up = below < 280 && above > below;
      popup.dataset.side = up ? 'above' : 'below';
      Object.assign(popup.style, {
        left: Math.max(edge, Math.min(rect.left, innerWidth - width - edge)) + 'px',
        width: width + 'px', maxHeight: Math.min(462, up ? above : below) + 'px',
        top: up ? 'auto' : rect.bottom + gap + 'px',
        bottom: up ? innerHeight - rect.top + gap + 'px' : 'auto',
      });
    }
    currentPicker = { field, close };
    function dismiss(event) {
      if (!popup.contains(event.target) && !field.contains(event.target)) close();
    }
    document.addEventListener('pointerdown', dismiss, { capture: true, signal });
    document.addEventListener('focusin', dismiss, { signal });
    window.addEventListener('resize', position, { signal });
    window.addEventListener('scroll', event => { if (!popup.contains(event.target)) position(); }, { signal, capture: true });
    for (const event of ['tab-change', 'auth-change']) window.addEventListener(event, () => close(), { signal });
    observer.observe(field);

    let active, choices = [];
    function highlight(button, reveal) {
      active?.classList.remove('pm-cursor');
      active = button;
      if (!active) return input.removeAttribute('aria-activedescendant');
      active.classList.add('pm-cursor');
      input.setAttribute('aria-activedescendant', active.id);
      if (reveal) active.scrollIntoView({ block: 'nearest' });
    }
    const toolbar = popup.querySelector('.pm-tree-tools');
    const summary = footer.querySelector('span');
    const reset = toolbar.querySelector('[data-reset]');
    const apply = footer.querySelector('button');
    let draft = new Set(Array.isArray(selected) ? selected : selected ? [selected] : []);
    if (tree) {
      list.setAttribute('aria-multiselectable', 'true');
      toolbar.hidden = footer.hidden = false;
    }
    function syncChecks() {
      const partial = partialBranches(tree, draft);
      for (const row of choices) {
        const checkbox = row.querySelector('input');
        const id = row.dataset.choice;
        checkbox.checked = draft.has(id);
        checkbox.indeterminate = partial.has(id);
        row.setAttribute('aria-checked', checkbox.indeterminate ? 'mixed' : String(checkbox.checked));
      }
      summary.textContent = draft.size === 0 ? 'Toate categoriile'
        : draft.size === 1 ? '1 categorie bifată' : draft.size + ' categorii bifate';
      reset.disabled = !draft.size;
    }
    function update(focusId) {
      const search = input.value.trim();
      const rows = tree ? visibleBranches(tree, expanded, search)
        : productChoices(group.options, search).map(([id, name]) => ({ id, name }));
      if (!tree && !search) rows.unshift({ id: '', name: 'Toate' });
      const guides = tree ? branchGuides(rows) : [];
      const fragment = document.createDocumentFragment();
      choices = [];
      for (const [index, node] of rows.entries()) {
        const { id, name, ancestors = [], count } = node;
        const open = !!count && (!!search || expanded.has(id));
        const row = document.createElement('div');
        row.className = 'pm-choice-row';
        if (tree) {
          const depth = Math.min(ancestors.length, 7);
          row.style.setProperty('--level', depth);
          guides[index].slice(-depth).forEach((continues, i) => {
            if (!continues && i !== depth - 1) return;
            const line = document.createElement('i');
            line.className = 'pm-guide' + (i === depth - 1 ? ' pm-elbow' : '') + (continues ? ' pm-through' : '');
            line.style.setProperty('--column', i);
            row.append(line);
          });
        }
        if (count) {
          const toggle = document.createElement('button');
          toggle.type = 'button';
          toggle.tabIndex = -1;
          toggle.className = 'pm-branch';
          toggle.dataset.branch = id;
          toggle.setAttribute('aria-label', (open ? 'Restrânge ' : 'Extinde ') + name);
          toggle.setAttribute('aria-expanded', String(open));
          toggle.disabled = !!search;
          toggle.innerHTML = icon('down');
          row.append(toggle);
        }
        const button = document.createElement(tree ? 'label' : 'button');
        button.id = 'pm-node-' + index;
        button.tabIndex = -1;
        button.dataset.choice = id;
        button.setAttribute('role', tree ? 'treeitem' : 'option');
        if (tree) {
          button.setAttribute('aria-level', String(ancestors.length + 1));
          if (count) button.setAttribute('aria-expanded', String(open));
          if (!count) row.classList.add('pm-leaf');
          button.innerHTML = '<input type="checkbox" tabindex="-1">' + icon(count ? (open ? 'folderOpen' : 'folder') : 'leaf');
        } else {
          button.type = 'button';
          button.setAttribute('aria-selected', String(selected === id));
        }
        const text = document.createElement('span');
        text.textContent = name;
        button.append(text);
        button.title = node.label || name;
        if (count) {
          const badge = document.createElement('small');
          badge.textContent = count;
          badge.setAttribute('aria-hidden', 'true');
          button.append(badge);
        }
        if (!tree && selected === id) button.insertAdjacentHTML('beforeend', icon('check'));
        choices.push(button);
        row.append(button);
        fragment.append(row);
      }
      if (!rows.length) {
        const empty = document.createElement('p');
        empty.setAttribute('role', 'status');
        empty.textContent = tree ? 'Nicio categorie găsită.' : 'Nicio opțiune găsită.';
        fragment.append(empty);
      }
      list.replaceChildren(fragment);
      if (tree) {
        syncChecks();
        expandAll.disabled = !!search || !tree.some(node => node.count);
        expandAll.querySelector('span').textContent = tree.some(node => node.count && !expanded.has(node.id)) ? 'Extinde tot' : 'Restrânge tot';
      }
      if (focusId === undefined) list.scrollTop = 0;
      // The first visible row can be an ancestor shown only for context.
      // Enter should toggle the search result, not the entire branch above it.
      const focusValue = focusId ?? (tree && search
        ? productChoices(rows.map(node => [node.id, node.label]), search)[0]?.[0]
        : tree ? draft.values().next().value : selected);
      const focus = choices.find(button => button.dataset.choice === focusValue);
      highlight(focus || choices[0], !!focus);
    }
    function toggleBranch(id) {
      if (input.value.trim()) return;
      if (expanded.has(id)) expanded.delete(id);
      else expanded.add(id);
      update(id);
      input.focus({ preventScroll: true });
    }
    reset.onclick = () => { draft.clear(); syncChecks(); input.focus({ preventScroll: true }); };
    apply.onclick = () => {
      const ids = tree.filter(node => draft.has(node.id)).map(node => node.id);
      close(true);
      choose(ids.length ? ids : '');
    };
    expandAll.onclick = () => {
      const expand = tree.some(node => node.count && !expanded.has(node.id));
      expanded.clear();
      if (expand) for (const node of tree) if (node.count) expanded.add(node.id);
      update();
      input.focus({ preventScroll: true });
    };
    list.onchange = event => {
      const row = event.target.closest('[data-choice]');
      if (!row || !tree) return;
      draft = branchSelection(tree, draft, row.dataset.choice, event.target.checked);
      syncChecks();
      highlight(row, false);
      input.focus({ preventScroll: true });
    };
    list.onclick = event => {
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      if (button.dataset.branch) return toggleBranch(button.dataset.branch);
      const id = button.dataset.choice;
      close(true);
      if (id !== selected) choose(id);
    };
    popup.onkeydown = event => {
      if (event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      } else if (event.target === input && active) {
        const index = choices.indexOf(active);
        if (event.key === 'Enter' || (tree && event.key === ' ' && !input.value)) {
          event.preventDefault();
          if (tree && event.ctrlKey) apply.click();
          else active.click();
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          const next = index + (event.key === 'ArrowDown' ? 1 : -1);
          highlight(choices[Math.max(0, Math.min(choices.length - 1, next))], true);
        } else if (tree && !input.value && ['ArrowRight','ArrowLeft'].includes(event.key)) {
          event.preventDefault();
          const node = tree.find(row => row.id === active.dataset.choice);
          if (!node) return;
          const right = event.key === 'ArrowRight';
          if (node.count && expanded.has(node.id) !== right) toggleBranch(node.id);
          else if (!right) highlight(choices.find(b => b.dataset.choice === node.ancestors.at(-1)) || active, true);
          else if (+choices[index + 1]?.getAttribute('aria-level') > +active.getAttribute('aria-level')) highlight(choices[index + 1], true);
        }
      }
    };
    input.oninput = () => update();
    wireInput?.(input);
    position();
    popup.showPopover();
    update();
    input.focus({ preventScroll: true });
  }

  window.renderShopListFilters = function ({ host, groups, filters, expanded, onChange, onToggle, wireInput }) {
    const panel = host.querySelector('.pm-filter-panel');
    if (currentPicker && panel.contains(currentPicker.field)) currentPicker.close();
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
        const searchable = !!group.tree || group.options.length > 10;
        const field = document.createElement(searchable ? 'button' : 'select');
        const value = filters[group.key] || '';
        field.dataset.filter = group.key;
        field.setAttribute('aria-label', group.label);
        field.title = productFilterLabel(group, filters);
        field.classList.toggle('is-set', Boolean(value));
        if (searchable) {
          field.type = 'button';
          field.setAttribute('aria-haspopup', group.tree ? 'tree' : 'listbox');
          field.setAttribute('aria-expanded', 'false');
          field.innerHTML = '<span></span>' + icon('down');
          field.querySelector('span').textContent = productFilterLabel(group, filters, true);
          field.onclick = () => picker(field, group, value, id => set(group.key, id), wireInput);
          field.onkeydown = event => {
            if (event.key !== 'ArrowDown') return;
            event.preventDefault();
            field.click();
          };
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
