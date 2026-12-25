(() => {
  const panel = document.getElementById('tab-shop-filters');
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = 'image/png,image/webp';
  file.hidden = true;
  panel.append(file);
  let frame, owner, dirty = false;
  function clear() {
    file.onchange = null;
    file.value = '';
    frame?.remove();
    frame = owner = null;
    dirty = false;
  }
  function activate() {
    const token = window.AUTH?.isAdmin?.() && window.AUTH.getToken();
    if (!token || token !== owner) clear();
    if (!token || !panel.classList.contains('active')) {
      if (!dirty) clear();
      return;
    }
    if (frame) return sync();
    owner = token;
    frame = document.createElement('iframe');
    frame.title = 'Filtre produse';
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.referrerPolicy = 'no-referrer';
    frame.srcdoc = window.cubisFilters.html();
    panel.append(frame);
  }
  window.addEventListener('message', async event => {
    const message = event.data;
    if (!frame || event.source !== frame.contentWindow || message?.source !== 'cubis-filters' ||
        !window.AUTH?.isAdmin?.() || owner !== window.AUTH.getToken()) return;
    if (message.type === 'dirty') { dirty = !!message.value; return; }
    if (message.type === 'back') {
      clear();
      window.switchTab('shop-branding');
      return;
    }
    const target = frame;
    if (message.type === 'pickIcon') {
      const pick = (symbol, error) => {
        if (target !== frame || owner !== window.AUTH.getToken()) return;
        target.contentWindow.postMessage({ source:'cubis-filters-app', type:'icon', ticket:message.ticket, symbol, error }, '*');
      };
      file.value = '';
      file.onchange = async () => {
        if (!file.files[0]) return;
        try { pick(await window.SHOP_CATALOG.readIconFile(file.files[0])); }
        catch (error) { pick(null, error.message); }
      };
      window.SHOP_CATALOG.browseIcons({key:message.key}, pick, file);
      return;
    }
    const reply = await window.cubisFilters.request(owner, message).catch(() => ({
      source:'cubis-filters-app', type:message.type, error:'Serviciul de filtre nu este disponibil.',
    }));
    if (reply && target === frame && window.AUTH?.isAdmin?.() && owner === window.AUTH.getToken()) {
      target.contentWindow.postMessage(reply, '*');
    }
  });
  function sync() {
    if (panel.classList.contains('active')) {
      frame?.contentWindow.postMessage({ source:'cubis-filters-app', type:'sync' }, '*');
    }
  }
  window.addEventListener('focus', sync);
  window.addEventListener('tab-change', activate);
  window.addEventListener('auth-change', activate);
  activate();
})();
