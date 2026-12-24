// Monday is always the first day. Only the company editor owns the phone number.
const days = ['Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă', 'Duminică'];
const placements = [
  { key: 'desktop', name: 'Bara de navigare', hint: 'Lângă „Contul meu”, pe desktop' },
  { key: 'menu', name: 'Meniul mobil', hint: 'Deasupra opțiunii „Urmărire comandă”' },
  { key: 'floating', name: 'Buton flotant', hint: 'În dreapta jos, deasupra WhatsApp' },
];
const options = [
  { key: 'floatingDevice', name: 'Dispozitive', choices: { mobile: 'Mobil', desktop: 'Desktop', both: 'Ambele' } },
  { key: 'floatingPages', name: 'Pagini', choices: { home: 'Prima pagină', all: 'Toate paginile' } },
];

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

function todayLabel(week, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Bucharest', weekday: 'short' }).format(now);
  const current = week[['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(parts)];
  if (!validDay(current)) return 'Verifică programul';
  return current.open ? 'Azi · ' + current.from + '–' + current.to : 'Azi · Închis';
}
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const validDay = day => typeof day?.open === 'boolean' && time.test(day.from) && time.test(day.to) && day.from < day.to;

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
    if (!res.ok) return { error: data?.error || 'Serviciul „Telefon și program” nu este disponibil.', conflict: res.status === 409 };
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
    if (!disposed) render({ draft, phone, busy, conflict, error, saved, dirty: dirty(),
      invalid: draft ? draft.week.findIndex(day => !validDay(day)) : -1 });
  };
  async function send(save) {
    if (disposed || busy || (save && (!draft || conflict || !dirty() || !draft.week.every(validDay)))) return false;
    busy = true;
    publish();
    let error = '';
    try {
      const [data, company] = await Promise.all([api.settings(save ? draft : undefined), save ? null : api.company()]);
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
      if (!save) phone = String(company?.phone || '').trim();
      conflict = false;
      draft = original = data;
      return true;
    } catch (reason) {
      error = reason?.message || 'Nu am putut sincroniza programul.';
      return false;
    } finally {
      busy = false;
      publish(error, save && !error);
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
    toggle: key => edit({ [key]: !draft[key] }),
    choose(key, value) {
      if (options.some(group => group.key === key && Object.keys(group.choices).includes(value))) edit({ [key]: value });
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

module.exports = { createEditor, request, placements, options, placementPreview, todayLabel, days, validDay };
