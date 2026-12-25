import { escapeHtml, icon } from "./cubis-storefront.mjs?v=20261225-8";
import { documentLinks, garanFor } from "./cubis-guarantee-data.mjs";

const external = 'target="_blank" rel="noopener noreferrer"';
const noticeTitle = "Drepturile tale privind garanția legală";

function showDialog(title, content, wide = false) {
  const dialog = document.createElement("dialog");
  dialog.className = "cs-rights-dialog" + (wide ? " cs-rights-dialog--notice" : "");
  dialog.setAttribute("aria-labelledby", "cs-rights-title");
  dialog.innerHTML = `<header>
    <h2 id="cs-rights-title">${escapeHtml(title)}</h2>
    <button type="button" aria-label="Închide" autofocus>${icon("close")}</button>
  </header><div class="cs-rights-body">${content}</div>`;
  document.body.append(dialog);
  dialog.querySelector("header button").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.showModal();
}

function showNotice() {
  showDialog(noticeTitle, `<div class="cs-notice">
    <a class="cs-notice-sheet" href="/assets/garantie-legala-ue-ro.pdf" ${external} aria-label="Deschide afișul UE în format PDF pentru a-l mări">
      <img src="/assets/garantie-legala-ue-ro.png" width="1654" height="2339" alt="Notificarea Uniunii Europene privind garanția legală de conformitate">
    </a>
    <div class="cs-notice-copy">
      <h3>Ce faci dacă produsul are o problemă?</h3>
      <p>Pentru bunurile noi cumpărate în calitate de consumator, garanția legală de conformitate este de cel puțin doi ani de la livrare.</p>
      <p>Dacă produsul nu corespunde descrierii sau nu funcționează cum ar trebui, contactează magazinul. Pregătește dovada cumpărării și descrie problema.</p>
      <p>Poți solicita repararea sau înlocuirea gratuită. În condițiile legii, poți beneficia de reducerea prețului sau de restituirea banilor.</p>
      <a class="cs-rights-action" href="/garantii-si-reclamatii#reclamatie" ${external}>Cum trimiți o reclamație ${icon("arrow")}</a>
      <a href="https://europa.eu/youreurope/garanții" ${external}>Drepturile tale pe portalul UE ↗</a>
      <a href="/assets/garantie-legala-ue-ro.pdf" ${external}>Deschide afișul în PDF ↗</a>
    </div>
  </div>`, true);
}

function mailLink(email) {
  const address = String(email || "").trim();
  return /^[^\s@?&#%]+@[^\s@?&#%]+\.[^\s@?&#%]+$/.test(address)
    ? "mailto:" + encodeURIComponent(address).replace("%40", "@") : "";
}

function contactInfo(heading, name, address, email) {
  if (!name && !address && !email) return "";
  const link = mailLink(email);
  return `<section><h3>${heading}</h3>
    ${name ? `<strong>${escapeHtml(name)}</strong>` : ""}
    ${address ? `<p>${escapeHtml(address)}</p>` : ""}
    ${link ? `<a href="${escapeHtml(link)}">${escapeHtml(email)}</a>` : ""}
  </section>`;
}

function documents(title, list) {
  const urls = documentLinks(list);
  if (!urls.length) return "";
  return `<section><h3>${title}</h3>${urls.map((url, index) =>
    `<a class="cs-rights-file" href="${escapeHtml(url)}" ${external}>${icon("document")} Document ${index + 1} · ${escapeHtml(new URL(url).hostname)} ↗</a>`
  ).join("")}</section>`;
}

function showCompliance(product, company) {
  const summary = [product.variantLabel, product.sku && `SKU ${product.sku}`].filter(Boolean).join(" · ");
  const details = [
    ["Model", product.product_model],
    ["Identificator", product.product_identifier],
    ["EAN", product.ean],
    ["Marcaj CE", product.ce_marking_applicable === true && "Aplicabil"],
  ].filter(([, value]) => value);
  const missing = !product.manufacturerName || !product.manufacturer_address || !mailLink(product.manufacturer_email);
  const subject = `Informații de conformitate – ${product.name} ${summary}`;
  const recipient = mailLink(company?.email);
  const contact = recipient ? `${recipient}?subject=${encodeURIComponent(subject)}` : "/contact";
  showDialog("Informații conformitate produs", `<div class="cs-compliance">
    <div class="cs-compliance-item">
      ${product.imageUrl ? `<img src="${escapeHtml(product.imageUrl)}" alt="" width="68" height="68">` : ""}
      <div><strong>${escapeHtml(product.name)}</strong>${summary ? `<p>${escapeHtml(summary)}</p>` : ""}</div>
    </div>
    ${details.length ? `<dl>${details.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl>` : ""}
    ${product.safety_warnings_ro?.trim() ? `<section><h3>Avertismente de siguranță</h3><p>${escapeHtml(product.safety_warnings_ro)}</p></section>` : ""}
    ${contactInfo("Producător", product.manufacturerName, product.manufacturer_address, product.manufacturer_email)}
    ${contactInfo("Persoana responsabilă în UE", product.eu_responsible_person_name, product.eu_responsible_person_address, product.eu_responsible_person_email)}
    ${documents("Documente de siguranță", product.safety_documents)}
    ${documents("Documente de conformitate", product.compliance_documents)}
    ${missing ? `<div class="cs-compliance-help">${icon("info")}<p>Datele producătorului sunt incomplete. Ne poți cere detaliile acestui produs înainte de a comanda.</p></div>` : ""}
    <div class="cs-compliance-actions">
      <a class="cs-rights-action" href="${escapeHtml(contact)}">${icon("mail")} Cere detalii</a>
      <a href="/siguranta-produselor" ${external}>Siguranța produselor ↗</a>
    </div>
  </div>`);
}

export function bindGuarantees(getSelection) {
  const notice = document.querySelector("[data-legal-notice]");
  if (!notice) return;
  notice.setAttribute("aria-haspopup", "dialog");
  notice.insertAdjacentHTML("afterbegin", icon("shield"));
  notice.insertAdjacentHTML("beforeend", icon("chevron"));
  notice.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    showNotice();
  });
  const compliance = document.querySelector("[data-product-compliance]");
  if (compliance) {
    compliance.insertAdjacentHTML("afterbegin", icon("document"));
    compliance.insertAdjacentHTML("beforeend", icon("chevron"));
    compliance.addEventListener("click", () => {
      const { product, company } = getSelection();
      if (product) showCompliance(product, company);
    });
  }
}

export function garanMarkup(product) {
  const label = garanFor(product);
  if (!label) return "";
  const years = (label.months / 12).toLocaleString("ro-RO");
  const description = `GARAN · ${label.brand} ${label.model} · ${years} ani`;
  return `<div class="cs-verified-garan">
    <a href="${label.image}" ${external}><img src="${label.image}" alt="${escapeHtml(description)}"></a>
    <a href="https://europa.eu/youreurope/commercial-guarantee-durability/index.htm" ${external}>Garanția de durabilitate oferită de producător · ${years} ani ↗</a>
  </div>`;
}
