(() => {
  'use strict';
  const model = window.cubisPayments;
  let revision = 0;

  async function load(root, icon, esc) {
    if (root.querySelector('[data-protected]')) return;
    const request = ++revision;
    const refresh = document.querySelector('[data-commerce-refresh="shop-payments-content"]');
    refresh.disabled = true;
    root.innerHTML = '<div class="pay-message" role="status">Se încarcă metodele de plată…</div>';
    try {
      const settings = await window.SHOP_API.getPaymentSettings();
      if (request === revision) render(root, settings, icon, esc, refresh);
    } catch (error) {
      if (request !== revision) return;
      refresh.disabled = false;
      root.innerHTML = `<div class="pay-message" role="alert">${esc(error.message || 'Metodele nu au putut fi încărcate.')}
        <button type="button" class="pay-btn">Reîncearcă</button></div>`;
      root.querySelector('button').onclick = () => load(root, icon, esc);
    }
  }

  function methodIcon({ svg, width, height }) {
    return `<span class="pay-symbol" aria-hidden="true"><img alt="" width="${width}" height="${height}"
      src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}"></span>`;
  }

  function render(root, settings, icon, esc, refresh, saved = false) {
    let busy = false;
    const stripe = model.stripe(settings);
    let input = model.draft(settings);
    const editableOrder = Array.isArray(input.method_order);
    const errors = Number(settings.stripe_sync_errors) || 0;
    root.innerHTML = `<form class="pay-workspace">
      <section class="pay-panel pay-options" aria-labelledby="pay-methods">
        <div class="pay-heading"><h2 id="pay-methods">${icon('wallet')}Metode disponibile</h2><span data-count></span></div>
        ${editableOrder ? '<p class="pay-help">Mută metodele cu săgețile. Steaua arată ce este selectat la prima comandă. Clientul poate alege oricând altă metodă.</p>' : ''}
        <div class="pay-list">${model.methods.map(method => `<div class="pay-method" data-method="${method.id}">
          <div class="pay-heading">
            ${methodIcon(method.icon)}
            <div class="pay-copy"><h3>${method.title}</h3>
              <p>${model.available(method, settings) ? method.hint : 'Indisponibilă până la configurarea Stripe.'}</p>
            </div>
            <label class="settings-toggle">
              <input id="shop-payment-${method.id}" type="checkbox" role="switch" name="${method.enabled}" aria-label="${method.title}">
              <span></span>
            </label>
          </div>
          ${method.label ? `<label class="pay-label" for="shop-payment-${method.id}-label">Denumire în magazin</label>
          <div class="pay-field">${icon('text')}<input id="shop-payment-${method.id}-label" aria-label="Denumire în magazin pentru ${method.title}"
            name="${method.label}" maxlength="120" type="text" autocomplete="off" placeholder="${method.title}"></div>` : ''}
          ${editableOrder ? `<div class="pay-tools">
            <button type="button" class="pay-default" data-default aria-label="Implicită pentru prima comandă – ${method.title}">
              ${icon('star')}<span></span>
            </button>
            <span class="pay-position"></span>
            <button type="button" data-move="-1" aria-label="Mută mai sus – ${method.title}" title="Mută mai sus">${icon('upArrow')}</button>
            <button type="button" data-move="1" aria-label="Mută mai jos – ${method.title}" title="Mută mai jos">${icon('downArrow')}</button>
          </div>` : ''}
        </div>`).join('')}</div>
        <div class="pay-footer">
          <div class="pay-notice" role="status"></div>
          <button type="button" class="pay-btn" data-undo>${icon('refund')}Resetează</button>
          <button type="submit" class="pay-btn primary">${icon('check')}Salvează</button>
        </div>
      </section>
      <aside class="pay-aside">
        <section class="pay-panel">
          <h2>${icon('eye')}Previzualizare</h2>
          <p>Prima comandă pe un dispozitiv compatibil</p>
          <div class="pay-preview"></div>
          ${editableOrder ? '<p class="pay-help">Dacă metoda implicită nu este disponibilă, se selectează prima metodă compatibilă din listă.</p>' : ''}
        </section>
        <section class="pay-panel">
          <div class="pay-heading">
            <h2><span class="pay-stripe">stripe</span> Catalog produse</h2>
            <span class="pay-state" data-mode="${stripe.mode}">${stripe.mode}</span>
          </div>
          ${stripe.note ? `<p class="pay-mode-note">${stripe.note}</p>` : ''}
          ${settings.stripe_configured ? `<div class="pay-numbers">
            <div><strong>${Number(settings.stripe_synced_products) || 0}</strong>Sincronizate</div>
            <div class="${errors ? 'has-issues' : ''}"><strong>${errors}</strong>Erori</div>
          </div>` : ''}
          <button type="button" data-stripe-sync class="pay-btn">${icon('sync')}Sincronizează catalogul</button>
        </section>
      </aside>
    </form>`;

    const form = root.querySelector('form');
    const sync = form.querySelector('[data-stripe-sync]');
    const submit = form.querySelector('[type=submit]');
    const undo = form.querySelector('[data-undo]');
    const notice = form.querySelector('.pay-notice');
    function update(message = '', failed = false) {
      const { visible, ordered, selected, changed, values, error } = model.checkout(settings, input);
      form.toggleAttribute('data-protected', busy || changed);
      refresh.disabled = busy || changed;
      sync.disabled = busy || changed || !settings.stripe_configured;
      sync.title = changed ? 'Salvează sau resetează modificările înainte de sincronizare.' : stripe.note;
      undo.disabled = busy || !changed;
      submit.disabled = busy || !changed || Boolean(error);
      notice.className = 'pay-notice' + (error || failed ? ' warning' : message ? ' saved' : '');
      notice.innerHTML = icon(error || failed ? 'alert' : message ? 'check' : 'info') +
        `<span>${esc(message || error || (changed ? 'Modificări nesalvate' : 'Denumirile apar în magazin după salvare.'))}</span>`;
      form.querySelector('[data-count]').textContent = `${visible.length} din ${model.methods.length} active`;
      const list = form.querySelector('.pay-list');
      ordered.forEach((method, index) => {
        const toggle = form.elements[method.enabled];
        toggle.checked = input[method.enabled];
        toggle.disabled = busy || (!model.available(method, settings) && !toggle.checked);
        if (method.label) form.elements[method.label].disabled = busy;
        const row = list.querySelector(`[data-method="${method.id}"]`);
        row.classList.toggle('is-on', visible.includes(method));
        if (!editableOrder) return;
        if (list.children[index] !== row) list.insertBefore(row, list.children[index]);
        const star = row.querySelector('[data-default]');
        star.disabled = busy || !visible.includes(method);
        star.title = method === selected ? 'Metodă implicită la prima comandă' : 'Setează ca metodă implicită la prima comandă';
        star.setAttribute('aria-pressed', String(method === selected));
        star.querySelector('span').textContent = method === selected ? 'Implicită' : 'Setează implicită';
        star.onclick = () => { input.first_order_method = method.value; update(); };
        row.querySelector('.pay-position').textContent = (index + 1) + ' / ' + ordered.length;
        for (const button of row.querySelectorAll('[data-move]')) {
          const delta = Number(button.dataset.move);
          button.disabled = busy || !ordered[index + delta];
          button.onclick = () => {
            input = model.move(input, method.value, delta);
            update();
            (button.disabled ? row.querySelector('[data-move]:enabled') : button)?.focus({ preventScroll: true });
            row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          };
        }
      });
      form.querySelector('.pay-preview').innerHTML = visible.map(method =>
        `<div class="pay-choice${method === selected ? ' is-selected' : ''}">${methodIcon(method.icon)}<div class="pay-copy">
          <strong>${esc(method.label ? values[method.label] : method.title)}</strong><p>${method.detail}</p></div>
          ${method === selected ? icon('check') : ''}</div>`
      ).join('') || '<p class="pay-empty">Nicio metodă disponibilă</p>';
    }

    function reset(message = '') {
      Object.assign(input, model.draft(settings));
      for (const method of model.methods) if (method.label) form.elements[method.label].value = input[method.label];
      update(message);
    }

    form.oninput = ({ target }) => {
      input[target.name] = target.type === 'checkbox' ? target.checked : target.value;
      update();
    };
    undo.onclick = () => reset();
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      busy = true;
      update('Se salvează…');
      try {
        const result = await window.SHOP_API.updatePaymentSettings(model.checkout(settings, input).values);
        render(root, result, icon, esc, refresh, true);
      } catch (error) {
        busy = false;
        update(error.message || 'Modificările nu au fost salvate.', true);
      }
    };
    sync.onclick = () => {
      form.setAttribute('data-protected', '');
      syncDialog(icon, esc, stripe, started => {
        form.removeAttribute('data-protected');
        if (started) load(root, icon, esc);
      });
    };
    reset(saved ? 'Modificări salvate' : '');
  }

  function syncDialog(icon, esc, stripe, reload) {
    const dialog = document.createElement('dialog');
    dialog.className = 'pay-dialog';
    dialog.setAttribute('aria-labelledby', 'pay-sync-title');
    dialog.innerHTML = `<div class="pay-heading">
        <h2 id="pay-sync-title" tabindex="-1" autofocus>${icon('sync')}Sincronizare Stripe</h2>
        <span class="pay-state" data-mode="${stripe.mode}">${stripe.mode}</span></div>
      <div role="status" class="pay-feedback"><p>Actualizezi produsele și prețurile din catalogul Stripe.
        Produsele retrase din magazin pot fi arhivate în Stripe.</p></div>
      <div class="pay-footer"><button class="pay-btn" data-close>Renunță</button>
        <button class="pay-btn primary" data-start>Sincronizează</button></div>`;
    const start = dialog.querySelector('[data-start]');
    const close = dialog.querySelector('[data-close]');
    const feedback = dialog.querySelector('.pay-feedback');
    let running = false;
    let started = false;
    dialog.oncancel = event => { if (running) event.preventDefault(); };
    close.onclick = () => dialog.close();
    dialog.onclose = () => {
      dialog.remove();
      reload(started);
    };
    start.onclick = async () => {
      if (running) return;
      running = started = true;
      start.hidden = true;
      close.disabled = true;
      close.textContent = 'Închide';
      feedback.innerHTML = `<div class="pay-heading"><strong>Se pregătește catalogul…</strong><time>00:00</time></div>
        <progress max="100" aria-label="Progresul sincronizării"></progress>`;
      const began = Date.now();
      const clock = setInterval(() => {
        feedback.querySelector('time').textContent = model.elapsed(Math.floor((Date.now() - began) / 1000));
      }, 1000);
      try {
        const result = await window.SHOP_API.syncStripeCatalog(next => {
          feedback.querySelector('strong').textContent = `${next.processed} din ${next.total} produse · ${next.percent}%`;
          feedback.querySelector('progress').value = next.percent;
        });
        feedback.innerHTML = `<strong>${result.errors.length ? 'Sincronizare cu erori' : 'Sincronizare finalizată'}</strong>
          <div class="pay-numbers">${[ ['Sincronizate', result.synced], ['Arhivate', result.archived],
            ['Omise', result.skipped], ['Erori', result.errors.length] ].map(([label, count]) =>
          `<div><strong>${Number(count)}</strong>${label}</div>`).join('')}</div>
          ${result.errors.map(issue => `<p class="has-issues">${esc(issue.product_id)} · ${esc(issue.error)}</p>`).join('')}`;
      } catch (error) {
        feedback.innerHTML = `<p class="has-issues" role="alert">${esc(error.message || 'Sincronizarea nu a reușit.')}</p>`;
        start.textContent = 'Reîncearcă';
        start.hidden = false;
      } finally {
        clearInterval(clock);
        running = false;
        close.disabled = false;
        close.focus({ preventScroll: true });
      }
    };
    document.body.append(dialog);
    dialog.showModal();
  }

  window.CubisPayView = { load };
})();
