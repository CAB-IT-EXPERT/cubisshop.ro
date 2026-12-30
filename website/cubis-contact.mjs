import { icon, initShell } from "./cubis-storefront.mjs?v=20261225-8";
import { commerceApiRequest } from "./cubis-commerce-api.mjs";
import { measure } from "./cubis-analytics.mjs";

import { dialNumber } from "./cubis-phone.mjs?v=20261226-2";

const directWhatsApp = document.querySelector("[data-direct-whatsapp]");
const directPhone = document.querySelector("[data-direct-phone]");
const form = document.querySelector("[data-contact-form]");
const whatsappChoice = form.querySelector('[value="whatsapp"]');
const status = document.querySelector("[data-contact-status]");
const submitLabel = document.querySelector("[data-submit-label]");
const channelIcon = form.querySelector(".cs-contact-channel-icon");
const messageField = form?.elements.message;
const messageCount = document.querySelector("[data-message-count]");
const fields = [...form.querySelectorAll(".cs-contact-field :is(input, select, textarea)")];
const submit = form.querySelector("button[type=submit]");
const hint = form.querySelector("[data-channel-hint]");
const emailHint = hint.textContent;
const emailExample = form.elements.email.placeholder;

function syncChannel() {
  const email = form.elements.channel.value === "email";
  form.dataset.channel = email ? "email" : "whatsapp";
  form.elements.email.required = email;
  form.elements.email.placeholder = email ? emailExample : "E-mail opțional";
  form.querySelector("[data-email-required]").hidden = !email;
  form.querySelector("[data-email-optional]").hidden = email;
  submit.disabled = !email && !directWhatsApp.href;
  submitLabel.textContent = email ? "Trimite prin e-mail" : submit.disabled ? "Se încarcă…" : "Trimite pe WhatsApp";
  submit.querySelector(".cs-contact-submit__icon").innerHTML = icon(email ? "mail" : "whatsapp");
  if (channelIcon) channelIcon.innerHTML = icon(email ? "mail" : "whatsapp");
  hint.textContent = email ? emailHint : "Confirmi trimiterea în WhatsApp.";
  status.textContent = "";
  syncFieldState(form.elements.email);
}

const shellPromise = initShell({ active: "contact" });

// On narrow screens the floating actions would cover the submit button.
if ("IntersectionObserver" in window) {
  let visibility;
  const observeActions = () => {
    visibility?.disconnect();
    const top = Math.max(0, window.innerHeight - 155);
    visibility = new IntersectionObserver(([entry]) => {
      document.body.classList.toggle("has-contact-form-in-view", entry.isIntersecting);
    }, { rootMargin: `-${top}px 0px 0px 0px` });
    visibility.observe(form);
  };
  observeActions();
  window.addEventListener("resize", observeActions);
}

document.querySelectorAll("[data-contact-icon]").forEach(host => {
  host.innerHTML = icon(host.dataset.contactIcon);
});

function updateMessageCount() {
  if (messageCount && messageField) messageCount.textContent = String(messageField.value.length);
}

function errorMessage(field) {
  if (field.validity.customError) return field.validationMessage;
  if (field.validity.valueMissing) return "Completează acest câmp.";
  if (field.validity.typeMismatch) return "Introdu o adresă de email validă.";
  if (field.validity.tooShort) return `Scrie cel puțin ${field.minLength} caractere.`;
  return "Verifică informația introdusă.";
}

function syncFieldState(field) {
  if (field.minLength > 0) {
    field.setCustomValidity(field.value.trim().length < field.minLength && field.value
      ? `Scrie cel puțin ${field.minLength} caractere.` : "");
  }
  const wrapper = field.closest(".cs-contact-field");
  const error = wrapper?.querySelector("[data-field-error]");
  const invalid = !field.validity.valid && (field.dataset.touched === "true" || form.dataset.submitted === "true");
  wrapper?.classList.toggle("is-invalid", invalid);
  field.setAttribute("aria-invalid", invalid ? "true" : "false");
  if (error) error.textContent = invalid ? errorMessage(field) : "";
}

function whatsappMessage(data) {
  return [
    "Bună ziua! Doresc să contactez echipa Cubis Shop.",
    "",
    `Nume: ${data.get("full_name").trim()}`,
    ...(data.get("email").trim() ? [`Email: ${data.get("email").trim()}`] : []),
    `Subiect: ${data.get("subject").trim()}`,
    "",
    "Mesaj:",
    data.get("message").trim(),
  ].join("\n");
}

const channelMotion = new Map();
function changeChannel() {
  syncChannel();
  for (const animation of channelMotion.values()) animation.cancel();
  channelMotion.clear();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const offset = form.dataset.channel === "email" ? -9 : 9;
  const parts = form.closest(".cs-contact-form-card").querySelectorAll(
    ".cs-contact-channel-icon .cs-icon, .cs-contact-fields-row, form > .cs-contact-field, .cs-contact-submit > span, .cs-contact-privacy"
  );
  parts.forEach((part, index) => {
    const motion = part.animate([
      { opacity: .63, transform: `translateX(${offset}px)` },
      { opacity: 1, transform: "translateX(0)" },
    ], { duration: 340, delay: index * 19, easing: "cubic-bezier(.2,.8,.25,1)", fill: "backwards" });
    channelMotion.set(part, motion);
    motion.onfinish = () => channelMotion.delete(part);
  });
}
form.querySelectorAll('[name="channel"]').forEach(radio => radio.addEventListener("change", changeChannel));
fields.forEach(field => {
  field.addEventListener("blur", () => {
    field.dataset.touched = "true";
    syncFieldState(field);
  });
  field.addEventListener("input", () => {
    status.textContent = "";
    syncFieldState(field);
    if (field === messageField) updateMessageCount();
  });
  field.addEventListener("change", () => syncFieldState(field));
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (submit.disabled) return;
  form.dataset.submitted = "true";
  fields.forEach(syncFieldState);
  if (!form.checkValidity()) {
    form.querySelector(":invalid")?.focus();
    status.textContent = "Verifică, te rog, câmpurile marcate.";
    status.className = "cs-contact-status is-error";
    return;
  }

  if (form.elements.channel.value === "email") {
    const body = Object.fromEntries(fields.map(field => [field.name, field.value.trim()]));
    for (const control of form.elements) control.disabled = true;
    status.textContent = "";
    submitLabel.textContent = "Se trimite…";
    try {
      const result = await commerceApiRequest("sendContactMessage", { method: "POST", auth: false, body, timeout: 30000 });
      if (result.success !== true) throw new Error("Trimiterea nu a fost confirmată.");
      measure("contact_email");
      form.dataset.submitted = "false";
      fields.forEach(field => {
        field.value = "";
        delete field.dataset.touched;
      });
      updateMessageCount();
      status.textContent = "Mesaj trimis! Îți vom răspunde pe e-mail.";
      status.className = "cs-contact-status is-success";
    } catch (error) {
      status.textContent = error instanceof TypeError ? "Verifică conexiunea și încearcă din nou." : error.message;
      status.className = "cs-contact-status is-error";
    } finally {
      for (const control of form.elements) control.disabled = false;
      whatsappChoice.disabled = !directWhatsApp.href;
      submitLabel.textContent = "Trimite prin e-mail";
    }
    return;
  }

  if (!directWhatsApp.href) return;
  const url = `${directWhatsApp.href}?text=${encodeURIComponent(whatsappMessage(new FormData(form)))}`;
  const whatsappLink = document.createElement("a");
  whatsappLink.href = url;
  whatsappLink.target = "_blank";
  whatsappLink.rel = "noopener noreferrer";
  whatsappLink.setAttribute("aria-hidden", "true");
  whatsappLink.tabIndex = -1;
  whatsappLink.dataset.contactHandoff = "";
  document.body.append(whatsappLink);
  measure("contact_whatsapp");
  whatsappLink.click();
  whatsappLink.remove();

  status.textContent = "Mesaj pregătit. Apasă „Trimite” în WhatsApp.";
  status.className = "cs-contact-status is-success";
});

syncChannel();
updateMessageCount();
const { config } = await shellPromise.catch(() => ({}));
const company = config?.company;
const phone = dialNumber(company?.phone);
if (phone) {
  directPhone.href = `tel:${phone}`;
  directPhone.querySelector("strong").textContent = company.phone;
  directPhone.hidden = false;
}

const number = company?.whatsapp_number;
if (typeof number === "string" && /^[1-9]\d{7,14}$/.test(number)) {
  directWhatsApp.href = `https://wa.me/${number}`;
  directWhatsApp.querySelector("strong").textContent = phone === "+" + number ? company.phone : "+" + number;
  directWhatsApp.hidden = false;
  whatsappChoice.disabled = form.elements.email.disabled;
} else {
  form.querySelector(".cs-contact-channels").hidden = true;
}
if (whatsappChoice.checked) {
  if (!directWhatsApp.href) form.elements.channel.value = "email";
  syncChannel();
}
