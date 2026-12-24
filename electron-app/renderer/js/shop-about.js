(() => {
  const panel = document.getElementById('tab-shop-about');
  let frame, owner, dirty = false;
  function clear() {
    frame?.remove();
    frame = owner = null;
    dirty = false;
  }
  function activate() {
    const token = window.AUTH?.isAdmin?.() && window.AUTH.getToken();
    if (!token || token !== owner) clear();
    if (!token) return;
    if (!panel.classList.contains('active')) {
      // Keep outstanding edits when using the sidebar, discard them on logout.
      if (!dirty) clear();
      return;
    }
    if (frame) return;
    owner = token;
    frame = document.createElement('iframe');
    frame.title = 'Editor Despre noi';
    frame.setAttribute('sandbox','allow-scripts');
    frame.referrerPolicy = 'no-referrer';
    frame.srcdoc = window.cubisAbout.html();
    panel.append(frame);
  }
  window.addEventListener('message', async event => {
    if (!frame || event.source !== frame.contentWindow || event.data?.source !== 'cubis-about-editor' ||
        !window.AUTH?.isAdmin?.() || owner !== window.AUTH.getToken()) return;
    const message = event.data;
    const target = frame;
    if (message.type === 'dirty') { dirty = !!message.value; return; }
    if (message.type === 'back') {
      clear();
      window.switchTab('shop-branding');
      return;
    }
    const api = window.cubisAbout;
    const reply = await api.respond(message, body => api.request(owner,body), () => window.SHOP_API.getCompanySettings());
    if (frame === target && reply && window.AUTH?.isAdmin?.() && owner === window.AUTH.getToken()) {
      frame.contentWindow.postMessage(reply,'*');
    }
  });
  window.addEventListener('tab-change', activate);
  window.addEventListener('auth-change', activate);
})();
