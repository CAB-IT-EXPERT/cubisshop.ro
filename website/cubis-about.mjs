import { icon, initShell, PREVIEW_DEMO } from "./cubis-storefront.mjs?v=20261225-8";
import { bindNewsletter } from "./cubis-newsletter.mjs";
import "./cubis-about-view.js?v=20261224-5";

document.querySelectorAll(".cs-newsletter [data-icon]").forEach(node => { node.innerHTML = icon(node.dataset.icon); });
bindNewsletter({ previewDemo: PREVIEW_DEMO });

const view = window.CubisAbout;
const host = document.getElementById("about");
async function loadAbout() {
  if (PREVIEW_DEMO) return view.defaults();
  try {
    const res = await fetch("https://cubisshop.ro/shop-api/about-api.php", {
      credentials: "omit", cache: "no-store", signal: globalThis.AbortSignal?.timeout?.(6500),
    });
    if (res.ok) {
      const { page } = await res.json();
      if (page === null) return view.defaults();
      if (page?.blocks?.length && typeof page.showMerchant === "boolean") return page;
    }
  } catch { /* Don't reveal a disabled merchant section if the API is offline. */ }
  return { ...view.defaults(), showMerchant: false };
}

const [page, { config }] = await Promise.all([loadAbout(), initShell()]);
const company = config?.company || {};
const mobile = window.matchMedia('(max-width: 740px)');
const render = () => view.render(host, page, { company, device:mobile.matches ? 'mobile' : 'desktop' });
render();
mobile.addEventListener('change', render);
host.removeAttribute("aria-busy");
const intro = page.blocks[0];
const title = (!intro.hiddenParts?.includes('title') && view.plain(intro.title).trim()) || 'Despre noi';
const description = view.plain(intro.body).replace(/\s+/g, " ").trim().slice(0, 170);
document.title = title + " | Cubis Shop";
if (description) document.querySelector('meta[name="description"]').content = description;
const schema = document.createElement("script");
schema.type = "application/ld+json";
schema.textContent = JSON.stringify({
  "@context": "https://schema.org", "@type": "AboutPage", name: title, description,
  url: "https://cubisshop.ro/despre-noi",
  about: { "@type": "OnlineStore", name: "Cubis Shop", url: "https://cubisshop.ro/",
    ...(page.showMerchant && { legalName: company.legal_name, telephone: company.phone, email: company.email, taxID: company.cui }) },
});
document.head.append(schema);
