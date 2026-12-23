// Use one public manifest per page. Local files stay usable if the API is offline.
const defaults = { icon: "/assets/cubis-shop-icon.png", logo: "/assets/cubis-shop-logo.png" };
const endpoint = "https://cubisshop.ro/shop-api/branding-api.php";
const prefix = "https://cubisshop.ro/shop-api/uploads/branding/";
const enabled = !location.pathname.startsWith("/download-app-admin-only");
const current = {};
let loading;

function updateImage(image) {
  const role = image.dataset.cubisBrand || (image.getAttribute("src") === defaults.icon ? "icon" : "logo");
  const source = current[role] || defaults[role];
  if (!source || image.getAttribute("src") === source) return;
  image.dataset.cubisBrand = role;
  image.onerror = () => {
    image.onerror = null;
    image.src = defaults[role];
  };
  image.src = source;
  image.style.objectFit = current[role] ? "contain" : "";
  image.style.clipPath = current[role] ? "none" : "";
}

// Keep the icon and wordmark available until the full logo has actually loaded.
function updateBrandLink(link) {
  const previous = link.querySelector(".cs-brand__logo");
  if (previous && previous.src === current.logo) return;
  previous?.remove();
  if (!current.logo) return;

  const logo = new Image();
  logo.className = "cs-brand__logo";
  logo.alt = "";
  logo.hidden = true;
  logo.onload = () => {
    logo.classList.toggle("is-wide", logo.naturalWidth >= 4 * logo.naturalHeight);
    logo.hidden = false;
  };
  logo.onerror = () => logo.remove();
  link.prepend(logo);
  logo.src = current.logo;
}

export function applyBranding(root = document) {
  root.querySelectorAll('img[data-cubis-brand],img[src="/assets/cubis-shop-icon.png"],img[src="/assets/cubis-shop-logo.png"],img[src="https://cubisshop.ro/assets/cubis-shop-logo.png"]').forEach(updateImage);
  root.querySelectorAll(".cs-brand, .cs-mobile-drawer__brand").forEach(updateBrandLink);
}

async function refresh() {
  const response = await fetch(endpoint, { cache: "no-store", credentials: "omit", signal: globalThis.AbortSignal?.timeout?.(6000) });
  if (!response.ok) return current;
  const data = await response.json();
  if (!/^[a-f0-9]{64}$/.test(data?.version) || current.version === data.version) return current;
  for (const role of ["icon", "logo", "favicon"]) {
    const start = prefix + role + "-";
    if (data[role] !== null && (!data[role]?.startsWith(start) || !/^[a-f0-9]{32}\.png$/.test(data[role].slice(start.length)))) return current;
  }
  Object.assign(current, { icon: data.icon, logo: data.logo, favicon: data.favicon, version: data.version });
  for (const [rel, url] of [["icon", current.favicon], ["apple-touch-icon", current.icon]]) {
    const link = document.querySelector('link[rel="' + rel + '"]');
    if (!link) continue;
    link.dataset.originalIcon ??= link.href;
    link.href = url || link.dataset.originalIcon;
  }
  applyBranding();
  window.dispatchEvent(new CustomEvent("cubis-branding-change", { detail: current }));
  return current;
}

function synchronize() {
  if (!loading) loading = refresh().catch(() => current).finally(() => { loading = null; });
  return loading;
}

export const publicBranding = enabled ? synchronize() : Promise.resolve({});
if (enabled) {
  document.addEventListener("visibilitychange", () => { if (!document.hidden) synchronize(); });
  window.addEventListener("pageshow", event => { if (event.persisted) synchronize(); });
}
