'use strict';

// The API stores local shop time, with no UTC offset. Compare wall-clock values
// so an administrator travelling outside Romania sees the same campaign status.
const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit',
  hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
});
function shopTime(date = new Date()) {
  const values = Object.fromEntries(clock.formatToParts(date).map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second}`;
}
const filters = { all: 'Toate', active: 'Active', scheduled: 'Programate', expired: 'Expirate', off: 'Oprite' };
const labels = { active: 'Activă', scheduled: 'Programată', expired: 'Expirată', off: 'Oprită' };
const usage = { unlimited: 'Fără limită', once_per_customer: 'O dată per client', once_per_device: 'O dată per dispozitiv' };

function stamp(value) {
  const time = String(value).trim().replace('T', ' ');
  return time.length === 16 ? time + ':00' : time;
}

function status(item, now = shopTime()) {
  if (!item.is_active) return 'off';
  if (item.valid_until && stamp(item.valid_until) < now) return 'expired';
  if (item.valid_from && stamp(item.valid_from) > now) return 'scheduled';
  return 'active';
}

// Keep an open list in sync without polling the API or replacing a focused
// table row on every tick. Only scheduled start/end boundaries can change it.
function watchStatus(items, refresh) {
  const timed = items.filter(item => item.is_active && (item.valid_from || item.valid_until));
  if (!timed.length) return () => {};
  let before = shopTime();
  const timer = setInterval(() => {
    const now = shopTime();
    if (timed.some(item => status(item, before) !== status(item, now))) refresh();
    before = now;
  }, 15000);
  return () => clearInterval(timer);
}

function audience(item) {
  if (item.audience !== 'selected') return item.audience === 'registered' ? 'Clienți cu cont' : 'Toți clienții';
  const n = item.customer_ids?.length || Number(item.customer_count || 0);
  return n === 1 ? '1 client selectat' : `${n} clienți selectați`;
}
function scope(item) {
  if (item.scope !== 'product') return 'Toată comanda';
  const n = item.product_ids?.length || (item.product_id ? 1 : 0);
  return n === 1 ? '1 produs' : `${n} produse`;
}
const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
function list(items, query, filter, now = shopTime()) {
  const needle = normalize(query);
  const counts = { all: 0, active: 0, scheduled: 0, expired: 0, off: 0 };
  const totals = { active: 0, banners: 0, applications: 0, discount: 0 };
  const rows = [];
  for (const item of items) {
    const key = status(item, now);
    if (key === 'active') {
      totals.active++;
      if (item.show_banner) totals.banners++;
    }
    totals.applications += Number(item.application_count || 0);
    totals.discount += Number(item.total_discount_given || 0);
    if (needle && ![item.title, item.code, item.description, item.banner_text, item.product_name].some(value => normalize(value).includes(needle))) continue;
    counts.all++;
    counts[key]++;
    if (filter === 'all' || filter === key) rows.push({ item, key });
  }
  return { rows, counts, totals };
}

// Mirrors promotionPayload in shop-api/api.php. Both editors direct the user
// to the same section without discarding the other fields in the draft.
function validate(draft) {
  if (!draft.title.trim()) return { step: 0, message: 'Completează titlul campaniei.' };
  if (!/^[A-Z0-9_-]+$/i.test(draft.code.trim())) return { step: 0, message: 'Scrie un cod folosind litere A–Z, cifre, cratimă sau _.' };
  if (!Number.isFinite(draft.discount_value) || draft.discount_value < 0.01) return { step: 0, message: 'Introdu o reducere de cel puțin 0,01.' };
  if (draft.discount_type === 'percent' && draft.discount_value > 100) return { step: 0, message: 'Reducerea procentuală nu poate depăși 100%.' };
  if (draft.min_order_value != null && (!Number.isFinite(draft.min_order_value) || draft.min_order_value < 0)) return { step: 0, message: 'Introdu o sumă pozitivă sau lasă comanda minimă necompletată.' };
  if (draft.audience === 'selected' && !draft.customer_ids.length) return { step: 1, message: 'Selectează cel puțin un client.' };
  if (draft.scope === 'product' && !draft.product_ids.length) return { step: 1, message: 'Selectează cel puțin un produs.' };
  if (draft.customer_ids.length > 2500 || draft.product_ids.length > 2500) return { step: 1, message: 'Poți selecta cel mult 2.500 de clienți și 2.500 de produse.' };
  if (draft.valid_from && draft.valid_until && stamp(draft.valid_until) <= stamp(draft.valid_from)) return { step: 2, message: 'Data de încheiere trebuie să fie după data de început.' };
  return null;
}

module.exports = { filters, labels, usage, status, watchStatus, audience, scope, normalize, list, shopTime, validate };
