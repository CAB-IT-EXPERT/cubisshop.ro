(() => {
  const panel = document.getElementById('tab-shop-whatsapp');
  const find = id => panel.querySelector('#wa-' + id);
  const { createSettings, logoPath } = window.cubisWhatsApp;
  document.querySelectorAll('.branding-wa-logo path').forEach(path => path.setAttribute('d', logoPath));
  const toggle = find('toggle');
  const wrap = find('toggle-wrap');
  const errorBox = panel.querySelector('.wa-error');
  let controller, pageController;
  let refreshTimer;
  let main = { settings: null, busy: true, error: '' };
  let pages = { values: null, busy: false, error: '' };
  const renderDevices = window.mountFloatingDevices(find('options'), device => pageController?.choose(device));
  const renderPages = window.mountFloatingPages(find('pages'), key => pageController?.toggle(key));

  function render() {
    const { settings } = main;
    const busy = main.busy || pages.busy;
    const error = main.error || pages.error;
    renderDevices(pages.values ? pages.device : null, busy || !!pages.error);
    renderPages(pages.values, busy || !!pages.error, !!settings?.enabled);
    const enabled = !!settings?.enabled;
    const reason = settings?.reason || '';
    const status = find('status');
    status.textContent = busy ? (settings ? 'Se salvează…' : 'Se încarcă…') :
      !settings ? 'Indisponibil' : enabled ? 'Activ pe site' : 'Inactiv';
    status.classList.toggle('is-active', enabled);
    toggle.disabled = busy || !settings?.available;
    toggle.setAttribute('aria-checked', String(enabled));
    wrap.tabIndex = reason ? 0 : -1;
    wrap.title = reason;
    find('reason').hidden = !reason;
    find('reason').textContent = reason;
    if (reason) wrap.setAttribute('aria-describedby', 'wa-reason');
    else wrap.removeAttribute('aria-describedby');
    find('number').textContent = settings ? settings.phone || 'Necompletat' : '—';
    find('configure').disabled = busy;
    errorBox.hidden = !error;
    errorBox.querySelector('span').textContent = error;
  }

  function refresh() {
    if (!document.hidden) {
      void controller?.refresh();
      void pageController?.refresh();
    }
  }
  function syncPage() {
    clearInterval(refreshTimer);
    controller?.dispose();
    pageController?.dispose();
    controller = pageController = null;
    main = { settings: null, busy: true, error: '' };
    pages = { values: null, busy: false, error: '' };
    render();
    if (!panel.classList.contains('active') || !window.AUTH?.isAdmin?.()) return;
    controller = createSettings(window.SHOP_API, (settings, busy, error) => {
      main = { settings, busy, error };
      render();
    });
    pageController = window.cubisPhone.createWhatsAppPages(
      body => window.cubisPhone.request(window.AUTH.getToken(), body),
      state => { pages = state; render(); }
    );
    refresh();
    refreshTimer = setInterval(refresh, 30000);
  }
  toggle.addEventListener('click', () => void controller?.toggle());
  find('retry').addEventListener('click', refresh);
  window.addEventListener('tab-change', syncPage);
  window.addEventListener('auth-change', syncPage);
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', refresh);
})();
