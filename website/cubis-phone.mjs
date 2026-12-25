const names = ["Luni", "Marți", "Miercuri", "Joi", "Vineri", "Sâmbătă", "Duminică"];
const defaults = {
  desktop: true, menu: true, floating: true, floatingDevice: "mobile", floatingPages: "home",
  week: names.map((_, day) => ({ open: day < 5, from: "09:00", to: "18:00" })),
};
const localTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Bucharest", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function dialNumber(value) {
  const raw = String(value || "").trim();
  if (!/^\+?[0-9 .()-]+$/.test(raw)) return "";
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (!raw.startsWith("+") && /^0?[237]\d{8}$/.test(digits)) digits = "40" + digits.replace(/^0/, "");
  return /^[1-9]\d{7,14}$/.test(digits) ? "+" + digits : "";
}

// Product and catalog share navigation, as do cart and checkout. Use the actual page.
export function floatingVisibility(settings, page) {
  if (!page) return { phone: settings.floating && settings.floatingPages === "all", whatsapp: true };
  const enabled = (map, legacy) => map === undefined ? legacy : map?.[page] === true;
  return {
    phone: settings.floating && enabled(settings.phonePages, page === "home" || settings.floatingPages === "all"),
    whatsapp: enabled(settings.whatsappPages, true),
  };
}

export async function phonePreferences(demo) {
  if (demo) return defaults;
  // Never enable a placement the owner may have turned off when the service is unreachable.
  const unavailable = { ...defaults, week: null, desktop: false, menu: false, floating: false, whatsappPages: {}, whatsappDevice: null };
  try {
    const res = await fetch("https://cubisshop.ro/shop-api/phone-api.php", {
      credentials: "omit", cache: "no-store", signal: globalThis.AbortSignal?.timeout?.(6000),
    });
    if (!res.ok) return unavailable;
    const data = await res.json();
    const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if (["desktop", "menu", "floating"].every(key => typeof data?.[key] === "boolean") &&
        ["mobile", "desktop", "both"].includes(data.floatingDevice) && ["home", "all"].includes(data.floatingPages) &&
        Array.isArray(data.week) && data.week.length === 7 &&
        data.week.every(d => typeof d?.open === "boolean" && time.test(d.from) && time.test(d.to) && d.from < d.to)) {
      return data;
    }
  } catch { /* Existing contact and footer links still use the company record. */ }
  return unavailable;
}

const hours = row => row.open ? row.from + "–" + row.to : "Închis";

export function openingHours(week, now = new Date()) {
  const parts = Object.fromEntries(localTime.formatToParts(now).map(({ type, value }) => [type, value]));
  const today = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(parts.weekday);
  const hhmm = parts.hour + ":" + parts.minute;
  const day = week[today];
  const open = day.open && day.from <= hhmm && hhmm < day.to;
  const start = week.findIndex(d => d.open);
  const end = week.map(d => d.open).lastIndexOf(true);
  let summary = "Închis";
  if (start >= 0) {
    const uniform = week.slice(start, end + 1).every(d => hours(d) === hours(week[start]));
    const range = start === end ? names[start] : names[start] + "–" + names[end];
    summary = uniform ? range + " · " + hours(week[start]) : "Azi · " + hours(day);
  }
  return { summary, open, today };
}

export function mountPhone(company, preferences, icon, showFloating) {
  const { desktop, menu, floatingDevice, week } = preferences;
  const number = dialNumber(company?.phone);
  const display = String(company?.phone || "").trim();
  const label = "Sună la " + display;
  const boxes = [];
  const search = document.getElementById("global-search-input");
  if (search && typeof ResizeObserver !== "undefined") {
    const full = search.placeholder;
    new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      search.placeholder = width < 130 ? "Caută…" : width < 224 ? "Caută produse…" :
        width < 350 ? "Caută produse sau modele…" : full;
    }).observe(search);
  }
  if (number) {
    function addBox(parent, kind) {
      if (!parent) return;
      const node = document.createElement("div");
      node.className = "cs-call cs-call--" + kind;
      const id = "cs-hours-" + kind;
      node.innerHTML = '<a class="cs-call__link" href="tel:' + number + '"><i>' + icon("phone") +
        '</i><strong></strong></a><button type="button" class="cs-call__hours" aria-controls="' + id +
        '" aria-expanded="false"><span></span>' + icon("chevron") + '</button>' +
        '<div class="cs-call__week" id="' + id + '" hidden><div><b>Program telefonic</b><small></small></div>' +
        names.map((day, i) => '<div><span>' + day + '</span><b>' + hours(week[i]) + '</b></div>').join("") +
        '<footer>Ora României</footer></div>';
      node.querySelector("strong").textContent = display;
      node.querySelector("a").setAttribute("aria-label", label);
      const button = node.querySelector("button");
      const panel = node.querySelector(".cs-call__week");
      panel.tabIndex = -1;
      const show = expanded => {
        button.setAttribute("aria-expanded", String(expanded));
        panel.hidden = !expanded;
      };
      button.addEventListener("click", () => {
        show(panel.hidden);
        if (!panel.hidden && kind === "menu") panel.scrollIntoView({ block: "nearest" });
      });
      node.addEventListener("keydown", event => {
        if (event.key === "Escape" && !panel.hidden) {
          event.stopPropagation();
          show(false);
          button.focus();
        }
      });
      node.addEventListener("focusout", event => { if (!node.contains(event.relatedTarget)) show(false); });
      document.addEventListener("pointerdown", event => { if (!panel.hidden && !node.contains(event.target)) show(false); });
      parent.prepend(node);
      boxes.push(node);
    }
    if (desktop) addBox(document.querySelector(".cs-account-nav"), "desktop");
    if (menu) addBox(document.querySelector(".cs-mobile-drawer__support"), "menu");
    if (showFloating) {
      const link = document.createElement("a");
      link.className = "cs-call-float cs-call-float--" + floatingDevice;
      link.href = "tel:" + number;
      link.setAttribute("aria-label", label);
      link.innerHTML = icon("phone") + '<span aria-hidden="true"></span>';
      link.querySelector("span").textContent = label;
      document.body.append(link);
    }
  }

  for (const link of document.querySelectorAll(".cs-contact-methods > a[href^='tel:'], .cs-account-help a[href^='tel:'], .cs-footer__contact[href^='tel:']")) {
    if (!number) {
      if (company && Object.hasOwn(company, "phone")) link.hidden = true;
      continue;
    }
    link.href = "tel:" + number;
    const name = link.querySelector("strong");
    if (name) name.textContent = display;
  }
  const texts = document.querySelectorAll("[data-phone-hours]");
  if (!week) {
    for (const text of texts) text.textContent = "Program indisponibil";
    return;
  }
  if (!boxes.length && !texts.length) return;
  function refreshHours() {
    const { open, today, summary } = openingHours(week);
    for (const node of boxes) {
      const button = node.querySelector("button");
      button.querySelector("span").textContent = summary;
      button.setAttribute("aria-label", "Program telefonic. " + summary + ". Vezi toată săptămâna");
      node.classList.toggle("is-open", open);
      node.querySelector("small").textContent = open ? "Deschis acum" : "Închis acum";
      node.querySelectorAll(".cs-call__week > div").forEach((row, i) => row.classList.toggle("is-today", i === today + 1));
    }
    for (const text of texts) text.textContent = summary;
  }
  refreshHours();
  setInterval(() => { if (!document.hidden) refreshHours(); }, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshHours(); });
}
