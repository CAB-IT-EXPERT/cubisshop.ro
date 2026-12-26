// Loopback preview only. Apple's button renders without opening a payment session.
export async function mountPreview(hosts, currentAmount) {
  if (!["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) return;
  if (!customElements.get("apple-pay-button")) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const timeout = setTimeout(reject, 12000);
      script.src = "https://applepay.cdn-apple.com/jsapi/1.latest/apple-pay-sdk.js";
      script.async = true;
      script.onerror = () => { clearTimeout(timeout); reject(); };
      customElements.whenDefined("apple-pay-button").then(() => { clearTimeout(timeout); resolve(); });
      document.head.append(script);
    });
  }
  const notices = [];
  for (const host of hosts) {
    const button = document.createElement("apple-pay-button");
    button.setAttribute("buttonstyle", "black");
    button.setAttribute("type", "plain");
    button.setAttribute("locale", "ro-RO");
    // The SDK hides its own button on HTTP, even on a loopback address.
    // Show an explanation instead of leaving the bottom bar empty.
    const fallback = document.createElement("div");
    fallback.className = "cs-wallet__unavailable";
    fallback.innerHTML = '<img src="/assets/apple-pay-mark.svg" width="56" alt="Apple Pay"><span>Butonul Apple Pay este disponibil pe HTTPS, pe dispozitive compatibile.</span>';
    const notice = document.createElement("p");
    notice.className = "cs-wallet__notice";
    notice.setAttribute("role", "status");
    notice.hidden = true;
    notices.push(notice);
    button.addEventListener("click", event => {
      event.preventDefault();
      if (!currentAmount()) return;
      for (const target of notices) {
        target.textContent = "Pe acest site local poți doar previzualiza Apple Pay. Nu s-a trimis nicio comandă.";
        target.hidden = false;
      }
    });
    host.replaceChildren(button, fallback, notice);
  }
}
