(() => {
  const panel = document.getElementById('tab-shop-api-keys');
  let frame, owner;
  const session = () => window.AUTH?.isAdmin?.() && window.AUTH.getToken();
  function clear() {
    frame?.remove();
    frame = owner = null;
  }
  function activate() {
    const token = session();
    if (!token || token !== owner) clear();
    if (!token || !panel.classList.contains('active')) {
      clear();
      return;
    }
    if (frame) return;
    owner = token;
    frame = document.createElement('iframe');
    frame.title = 'API și chei';
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.referrerPolicy = 'no-referrer';
    frame.srcdoc = window.cubisKeys.editorHtml();
    panel.append(frame);
  }
  window.addEventListener('message', async event => {
    const message = event.data;
    if (!frame || event.source !== frame.contentWindow || message?.source !== 'cubis-keys' || owner !== session()) return;
    if (message.type === 'back') {
      clear();
      window.switchTab('shop-dashboard');
      return;
    }
    const target = frame;
    const result = await window.cubisKeys.reply(message, {
      automationKeys: body => window.SHOP_API.automationKeys(body),
      copy: text => {
        if (target !== frame || owner !== session()) throw new Error('Sesiunea s-a încheiat.');
        return navigator.clipboard.writeText(text);
      },
    });
    if (result && target === frame && owner === session()) target.contentWindow.postMessage(result, '*');
  });
  window.addEventListener('tab-change', activate);
  window.addEventListener('auth-change', activate);
  activate();
})();
