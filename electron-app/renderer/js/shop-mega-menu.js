(() => {
  const panel = document.getElementById('tab-shop-mega-menu');
  let frame, owner, dirty = false;
  const session = () => window.AUTH?.isAdmin?.() && window.AUTH.getToken();
  function clear() {
    frame?.remove();
    frame = owner = null;
    dirty = false;
  }
  function activate() {
    const token = session();
    if (!token || token !== owner) clear();
    if (!token || !panel.classList.contains('active')) {
      if (!dirty) clear();
      return;
    }
    if (frame) return;
    owner = token;
    frame = document.createElement('iframe');
    frame.title = 'Mega Menu';
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.referrerPolicy = 'no-referrer';
    frame.srcdoc = window.cubisMegaMenu.editorHtml();
    panel.append(frame);
  }
  window.addEventListener('message', async event => {
    const message = event.data;
    if (!frame || event.source !== frame.contentWindow || message?.source !== 'cubis-mega' || owner !== session()) return;
    if (message.type === 'dirty') { dirty = !!message.value; return; }
    if (message.type === 'back') {
      clear();
      window.switchTab('shop-branding');
      return;
    }
    const target = frame;
    const result = await window.cubisMegaMenu.reply(message, window.SHOP_API);
    if (result && target === frame && owner === session()) target.contentWindow.postMessage(result, '*');
  });
  window.addEventListener('tab-change', activate);
  window.addEventListener('auth-change', activate);
  activate();
})();
