(() => {
  const panel = document.getElementById('tab-shop-whatsapp');
  const find = id => panel.querySelector('#wa-' + id);
  const { createSettings, logoPath } = window.cubisWhatsApp;
  document.querySelectorAll('.branding-wa-logo path').forEach(path => path.setAttribute('d', logoPath));
  const toggle = find('toggle');
  const wrap = find('toggle-wrap');
  const errorBox = panel.querySelector('.wa-error');
  let controller;
  let refreshTimer;

  function render(settings, busy, error) {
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
    if (!document.hidden) void controller?.refresh();
  }
  function syncPage() {
    clearInterval(refreshTimer);
    controller?.dispose();
    controller = null;
    if (!panel.classList.contains('active') || !window.AUTH?.isAdmin?.()) {
      render(null, true, '');
      return;
    }
    controller = createSettings(window.SHOP_API, render);
    void controller.refresh();
    refreshTimer = setInterval(refresh, 30000);
  }
  toggle.addEventListener('click', () => void controller?.toggle());
  find('retry').addEventListener('click', refresh);
  window.addEventListener('tab-change', syncPage);
  window.addEventListener('auth-change', syncPage);
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', refresh);
})();
