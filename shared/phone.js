// Monday is always the first day. Only the company editor owns the phone number.
const { days, hours, validDay, validDate, romanianTime, addDays, dayOn, periodLabel, periodError,
  validPeriods, nextOpening, scheduleGroups, findScheduleIcons, periodIcon, scheduleIconSvg } = require('../website/cubis-schedule.mjs');
const placements = [
  { key: 'desktop', name: 'Bara de navigare', hint: 'Lângă „Contul meu”, pe desktop' },
  { key: 'menu', name: 'Meniul mobil', hint: 'Deasupra opțiunii „Urmărire comandă”' },
  { key: 'floating', name: 'Buton flotant', hint: 'În dreapta jos, deasupra WhatsApp' },
];
const devices = { mobile: 'Mobil', desktop: 'Desktop', both: 'Ambele' };
const validDevice = value => Object.keys(devices).includes(value);
const options = [
  { key: 'floatingDevice', name: 'Dispozitive', choices: devices },
  { key: 'floatingPages', name: 'Pagini', choices: { home: 'Prima pagină', all: 'Toate paginile' } },
];

const pages = [
  { key: 'home', name: 'Pagina principală', label: 'Afișare pe pagina principală', path: 'M3 10 12 3l9 7v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2Z' },
  { key: 'catalog', name: 'Magazin', label: 'Afișare în magazin', path: 'M3 10 5 4h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM5 13v7h14v-7M10 20v-4h4v4' },
  { key: 'product', name: 'Pagini de produs', label: 'Afișare în paginile de produs', path: 'm12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5' },
  { key: 'cart', name: 'Coș de cumpărături', label: 'Afișare în coș', path: 'M2 4h3l3 12h10l3-9H6M10 20a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm9 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z' },
  { key: 'checkout', name: 'Finalizare comandă', label: 'Afișare la finalizarea comenzii', path: 'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 10h18M7 15h3' },
];
const validPages = values => pages.every(({ key }) => typeof values?.[key] === 'boolean');
const defaultPhonePages = preset => Object.fromEntries(pages.map(({ key }) => [key, key === 'home' || preset === 'all']));
const matchesPages = (values, expected) => pages.every(({ key }) => values?.[key] === expected[key]);

// WhatsApp switches save immediately. Its version is independent of the schedule.
function createWhatsAppPages(settings, render) {
  let current = null, pending = null, disposed = false, revision = 0;
  async function sync(change) {
    if (disposed || pending === 'save' || (!change && pending)) return;
    // A user action supersedes a silent refresh, even if the earlier response arrives last.
    const requestId = ++revision;
    pending = change ? 'save' : 'refresh';
    if (change || !current) render({ values: change?.whatsappPages || null, device: change?.whatsappDevice || 'both', busy: true, error: '' });
    let error = '';
    try {
      const result = await settings(change ? {
        scope: 'whatsapp', version: current.whatsappVersion, ...change,
      } : undefined);
      if (disposed || requestId !== revision) return;
      if (result?.error) throw new Error(result.error);
      const device = result?.whatsappDevice === undefined ? 'both' : result.whatsappDevice;
      if (!result?.whatsappVersion || !validPages(result.whatsappPages) || !validDevice(device) ||
          (change && (!matchesPages(result.whatsappPages, change.whatsappPages) || device !== change.whatsappDevice))) {
        throw new Error('Nu am putut confirma setările WhatsApp. Reîncarcă pagina.');
      }
      current = { ...result, whatsappDevice: device };
    } catch (reason) {
      error = reason?.message || 'Nu am putut salva afișarea butonului WhatsApp.';
    } finally {
      if (requestId === revision) {
        pending = null;
        if (!disposed) render({ values: current?.whatsappPages || null, device: current?.whatsappDevice || 'both', busy: false, error });
      }
    }
  }
  return {
    refresh: () => sync(),
    async toggle(key) {
      if (!current || !pages.some(page => page.key === key)) return;
      const { whatsappPages, whatsappDevice } = current;
      await sync({ whatsappPages: { ...whatsappPages, [key]: !whatsappPages[key] }, whatsappDevice });
    },
    async choose(device) {
      if (!current || !validDevice(device) || current.whatsappDevice === device) return;
      await sync({ whatsappPages: current.whatsappPages, whatsappDevice: device });
    },
    dispose: () => { disposed = true; },
  };
}

// Miniatures show the affected part of the storefront in both editors.
function placementPreview(key, enabled) {
  const accent = enabled ? '#0878ef' : '#b4c5d9';
  const bar = '<rect x="4" y="5" width="56" height="36" rx="5" fill="#ffffff" stroke="#c1d5ed"/>' +
    '<rect x="8" y="9" width="48" height="4" rx="2" fill="#cdddf0"/>' +
    '<circle cx="11" cy="19" r="3" fill="#9ab8de"/><rect x="17" y="17" width="16" height="4" rx="2" fill="#dbe7f6"/>' +
    '<rect x="36" y="16" width="13" height="6" rx="3" fill="' + (key === 'desktop' ? accent : '#e5eef8') + '"/>' +
    '<circle cx="54" cy="19" r="2" fill="#a4bdde"/><rect x="8" y="25" width="48" height="12" rx="2" fill="#e1edfb"/>';
  const drawer = '<rect x="4" y="5" width="32" height="36" rx="5" fill="#fff" stroke="#bed4ed"/>' +
    '<path d="M10 11h7M10 16h18M10 21h14M10 35h16" stroke="#adc6e6" stroke-width="2.5" stroke-linecap="round"/>' +
    '<rect x="8" y="25" width="23" height="6" rx="3" fill="' + accent + '"/>';
  const bubble = '<circle cx="49" cy="30" r="9" fill="' + accent + '" stroke="#fff" stroke-width="2"/>' +
    '<path d="M45 26h2l1 2-1 1q1 2 3 3l1-1 2 1v2q-7 0-8-8Z" fill="#fff"/>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="46" viewBox="0 0 64 46">' +
    bar + (key === 'menu' ? drawer : key === 'floating' ? bubble : '') + '</svg>';
}

function todayLabel(week, now = new Date(), periods = []) {
  const current = dayOn(week, periods, romanianTime(now).date);
  if (!validDay(current)) return 'Verifică programul';
  return 'Azi · ' + hours(current);
}

const shortcuts = ['Azi', 'Mâine', 'Concediu', 'Crăciun', 'Anul Nou'];
const durations = [2, 3, 7, 14];
function lastDay(start, duration) {
  if (!validDate(start)) return '';
  const date = addDays(start, duration - 1);
  return validDate(date) ? date : '';
}
function moveStart(period, start) {
  const { start: previous, end } = period;
  const span = validDate(previous) && validDate(end) && end >= previous ? (Date.parse(end) - Date.parse(previous)) / 86400000 : 0;
  return { ...period, start, end: lastDay(start, span + 1) || start };
}
function specialPreset(name, today = romanianTime().date) {
  let start = name === 'Mâine' ? addDays(today, 1) : today;
  let length = name === 'Concediu' ? 7 : 1;
  if (name === 'Crăciun' || name === 'Anul Nou') {
    const monthDay = name === 'Crăciun' ? '-12-25' : '-01-01';
    const year = Number(today.slice(0, 4));
    start = year + monthDay;
    if (addDays(start, 1) < today) start = (year + 1) + monthDay;
    length = 2;
  }
  const label = ['Concediu', 'Crăciun', 'Anul Nou'].includes(name) ? name : '';
  return { start, end: addDays(start, length - 1), label, open: false, from: '09:00', to: '14:00' };
}

function specialPreview(week, rows, index, input) {
  const others = rows.filter((_, i) => i !== index);
  const error = periodError(input, others);
  if (error) return { error, details: '', note: '' };
  const details = periodLabel(input) + ' · ' + hours(input);
  const note = input.open ? (input.start === input.end ? 'Doar în această zi, în locul programului obișnuit.' :
    'Aceste ore se aplică în fiecare zi selectată, inclusiv în weekend.') :
    nextOpening(week, others, addDays(input.end, 1)) || 'După această perioadă se aplică din nou programul obișnuit.';
  return { error, details, note };
}

const byDate = (a, b) => a.start.localeCompare(b.start);
const samePeriods = (rows, expected) => rows.length === expected.length &&
  rows.every((p, i) => ['start', 'end', 'label', 'open', 'from', 'to', 'icon'].every(key => p[key] === expected[i][key]));

async function request(base, token, draft) {
  if (draft && !token) throw new Error('Autentifică-te din nou.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(base.replace(/\/$/, '') + '/phone-api.php', {
      cache: 'no-store', redirect: 'error', signal: controller.signal,
      ...(draft ? {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
        body: JSON.stringify(draft),
      } : {}),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) return { error: data?.error || 'Setările de afișare nu sunt disponibile.', conflict: res.status === 409 };
    return data;
  } catch {
    throw new Error('Nu am putut contacta magazinul. Verifică conexiunea la internet.');
  } finally {
    clearTimeout(timeout);
  }
}

function createEditor(api, render) {
  let original = null, draft = null, phone = '', busy = false, disposed = false, conflict = false;
  const dirty = () => JSON.stringify(draft) !== JSON.stringify(original);
  const publish = (error = '', saved = false) => {
    if (!disposed) render({ draft, publishedWeek: original?.week, phone, busy, conflict, error, saved, dirty: dirty(),
      invalid: draft ? draft.week.findIndex(day => !validDay(day)) : -1 });
  };
  async function send(save, periods) {
    if (disposed || busy || (save && (!draft || conflict))) return false;
    if (save && !periods && (!dirty() || !draft.week.every(validDay))) return false;
    busy = true;
    publish();
    let error = '';
    try {
      // Saving the dialog must not publish other, still unfinished form edits.
      const body = periods ? { ...original, specialHours: periods } : draft;
      const [data, company] = await Promise.all([api.settings(save ? body : undefined), save ? null : api.company()]);
      if (disposed) return false;
      if (data?.error) {
        conflict = !!data.conflict;
        throw new Error(data.error);
      }
      if (!data?.version || !Array.isArray(data.week) || data.week.length !== 7 ||
          !data.week.every(validDay) || placements.some(({ key }) => typeof data[key] !== 'boolean') ||
          options.some(({ key, choices }) => !Object.keys(choices).includes(data[key]))) {
        throw new Error('Programul nu a fost confirmat. Reîncarcă setările.');
      }
      if (data.specialHours === undefined) data.specialHours = [];
      if (!validPeriods(data.specialHours) || (save && !samePeriods(data.specialHours, body.specialHours))) {
        throw new Error('Programul special nu a fost confirmat de magazin. Reîncarcă setările.');
      }
      if (data.phonePages === undefined) data.phonePages = defaultPhonePages(data.floatingPages);
      if (!validPages(data.phonePages) || (save && !matchesPages(data.phonePages, body.phonePages))) {
        throw new Error('Nu am putut confirma paginile butonului flotant. Reîncarcă setările.');
      }
      if (!save) phone = String(company?.phone || '').trim();
      conflict = false;
      draft = periods ? { ...data, week: draft.week, phonePages: draft.phonePages,
        desktop: draft.desktop, menu: draft.menu, floating: draft.floating,
        floatingDevice: draft.floatingDevice, floatingPages: draft.floatingPages } : data;
      original = data;
      return true;
    } catch (reason) {
      error = reason?.message || 'Nu am putut sincroniza programul.';
      return false;
    } finally {
      busy = false;
      publish(error, save && !error && !dirty());
    }
  }
  function edit(changes) {
    if (disposed || busy || conflict || !draft) return;
    draft = { ...draft, ...changes };
    publish();
  }
  return {
    load: () => send(false),
    save: () => send(true),
    async saveSpecial(index, period) {
      if (!draft || !Number.isInteger(index) || index < -1 || index >= draft.specialHours.length || (!period && index === -1)) return false;
      const rows = draft.specialHours.filter((_, i) => i !== index);
      if (period) {
        const error = periodError(period, rows);
        if (error) { publish(error); return false; }
        const row = { ...period, label: period.label.trim() };
        if (!row.icon) delete row.icon;
        rows.push(row);
      }
      return send(true, rows.sort(byDate));
    },
    toggle: key => edit({ [key]: !draft[key] }),
    togglePage(key) {
      if (draft && pages.some(page => page.key === key)) edit({ phonePages: { ...draft.phonePages, [key]: !draft.phonePages[key] } });
    },
    choose(key, value) {
      if (options.some(group => group.key === key && Object.keys(group.choices).includes(value))) {
        edit(key === 'floatingPages' ? { floatingPages: value, phonePages: defaultPhonePages(value) } : { [key]: value });
      }
    },
    day(index, patch) {
      const day = { ...draft.week[index], ...patch };
      if (!day.open && !validDay(day)) Object.assign(day, { from: '09:00', to: '18:00' });
      edit({ week: draft.week.map((row, i) => i === index ? day : row) });
    },
    weekdays: () => edit({ week: draft.week.map((row, i, week) => i < 5 ? week[0] : row) }),
    reset: () => edit(original),
    dispose: () => { disposed = true; },
  };
}

module.exports = { createEditor, createWhatsAppPages, devices, pages, request, placements, options, placementPreview, todayLabel, days, validDay,
  scheduleGroups, findScheduleIcons, periodIcon, scheduleIconSvg,
  shortcuts, durations, lastDay, moveStart, specialPreset, specialPreview, romanianTime, periodLabel, hours };
