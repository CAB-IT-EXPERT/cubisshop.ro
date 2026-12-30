'use strict';

const icons = require('./payment-icons.json');
const methods = [
  { id: 'card', icon: icons.card, title: 'Card online', enabled: 'card_enabled', label: 'card_label',
    hint: 'Încasezi online prin Stripe.', detail: 'Plată rapidă și securizată' },
  { id: 'cod', icon: icons.cod, title: 'Ramburs la curier', enabled: 'cash_on_delivery_enabled', label: 'cash_on_delivery_label',
    hint: 'Curierul încasează la livrare.', detail: 'Plătești când primești coletul' },
  { id: 'google_pay', icon: icons.google_pay, title: 'Google Pay', enabled: 'google_pay_enabled', label: null,
    hint: 'Butonul Google Pay apare pe dispozitive compatibile. Încasezi prin Stripe.',
    detail: 'Folosești un card din Google Wallet' },
  { id: 'apple_pay', icon: icons.apple_pay, title: 'Apple Pay', enabled: 'apple_pay_enabled', label: null,
    hint: 'Butonul Apple Pay apare pe dispozitive compatibile. Încasezi prin Stripe.',
    detail: 'Folosești un card din Apple Wallet' },
].map(method => ({ ...method, value: method.id === 'cod' ? 'cash_on_delivery' : method.id }));

function orderedMethods(order) {
  const keys = new Set([...(Array.isArray(order) ? order : []), ...methods.map(method => method.value)]);
  return Array.from(keys, key => methods.find(method => method.value === key)).filter(Boolean);
}

function move(input, value, delta) {
  if (!input.method_order) return input;
  const order = [...input.method_order];
  const from = order.indexOf(value);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= order.length) return input;
  order.splice(to, 0, ...order.splice(from, 1));
  return { ...input, method_order: order };
}

function available(method, settings) {
  if (method.id === 'cod') return true;
  if (!settings.stripe_configured) return false;
  return method.id === 'card' || (settings[method.id + '_configured'] === true && typeof settings[method.enabled] === 'boolean');
}

// Older API versions don't know the wallet switch. Don't send an implicit change.
function draft(settings) {
  return {
    ...(Array.isArray(settings.method_order) ? {
      method_order: orderedMethods(settings.method_order).map(method => method.value),
      first_order_method: settings.first_order_method ?? null,
    } : {}),
    card_enabled: Boolean(settings.card_enabled),
    ...(typeof settings.google_pay_enabled === 'boolean' ? { google_pay_enabled: settings.google_pay_enabled } : {}),
    ...(typeof settings.apple_pay_enabled === 'boolean' ? { apple_pay_enabled: settings.apple_pay_enabled } : {}),
    cash_on_delivery_enabled: Boolean(settings.cash_on_delivery_enabled),
    card_label: settings.card_label?.trim() || methods[0].title,
    cash_on_delivery_label: settings.cash_on_delivery_label?.trim() || methods[1].title,
  };
}

function checkout(settings, input) {
  const values = draft(input);
  const ordered = orderedMethods(values.method_order);
  const visible = ordered.filter(method => values[method.enabled] && available(method, settings));
  const selected = visible.find(method => method.value === values.first_order_method) || visible[0];
  if (values.method_order && selected) values.first_order_method = selected.value;
  const saved = draft(settings);
  const changed = (input.first_order_method ?? null) !== (saved.first_order_method ?? null)
    || values.method_order?.join() !== saved.method_order?.join()
    || methods.some(({ enabled, label }) => values[enabled] !== saved[enabled] || (label && values[label] !== saved[label]));
  const error = visible.some(method => method.id === 'card' || method.id === 'cod') ? '' : visible.length
    ? 'Păstrează și cardul sau rambursul pentru clienții fără un portofel digital compatibil.'
    : settings.stripe_configured
    ? 'Activează cel puțin o metodă de plată.'
    : 'Activează rambursul până când Stripe este configurat.';
  return { values, ordered, visible, selected, changed, error };
}

function stripe(settings) {
  if (!settings.stripe_configured) return { mode: 'Neconfigurat', note: 'Configurează Stripe pentru a încasa plăți cu cardul.' };
  if (settings.stripe_mode === 'test' || settings.stripe_test_mode) return { mode: 'Test', note: 'În modul test nu se încasează bani reali.' };
  return { mode: settings.stripe_mode === 'live' ? 'Live' : 'Conectat', note: '' };
}

function elapsed(seconds) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

// Inherit global settings until the merchant edits this particular delivery.
function shipping(settings, name, rules = {}) {
  const pickup = /^ridicare(?:\s+personal[ăa])?\s+(?:de\s+la|din|la)\s+sediul?\b/iu.test(name.trim());
  const rows = orderedMethods(rules.order ?? settings.method_order).map(method => {
    const active = Boolean(settings[method.enabled]) && available(method, settings);
    const enabled = active && !rules.disabled?.includes(method.value);
    const fallback = pickup && method.id === 'cod' ? 'Plată la ridicarea din sediu (Numerar / Card)'
      : (method.label && settings[method.label]?.trim()) || method.title;
    return { ...method, fallback, active, enabled, custom: rules.labels?.[method.value] ?? '' };
  });
  const visible = rows.filter(row => row.enabled);
  const preferred = visible.find(row => row.value === rules.default);
  const selected = preferred || visible.find(row => row.value === settings.first_order_method) || visible[0];
  const error = visible.some(row => row.id === 'card' || row.id === 'cod') ? ''
    : 'Activează cardul online sau plata la primire. Nu toți clienții pot folosi un portofel digital.';
  return { rows, visible, selected, preferred, error };
}

function changeShippingPayment(rules = {}, rows, value, change) {
  const next = { ...rules };
  if ('enabled' in change) {
    const disabled = new Set(rules.disabled);
    if (change.enabled) disabled.delete(value);
    else {
      disabled.add(value);
      if (value === rules.default) delete next.default;
    }
    next.disabled = [...disabled];
  }
  if ('label' in change) {
    next.labels = { ...rules.labels };
    if (change.label) next.labels[value] = change.label;
    else delete next.labels[value];
  }
  if ('preferred' in change) {
    if (change.preferred) next.default = value;
    else delete next.default;
  }
  if ('delta' in change) {
    next.order = move({ method_order: rows.map(row => row.value) }, value, change.delta).method_order;
  }
  return next;
}

function shippingPayload(settings, name, rules, active) {
  if (!settings || !rules) return {};
  const view = shipping(settings, name, rules);
  if (active && view.error) throw new Error(view.error);
  const labels = {};
  for (const row of view.rows) if (row.custom.trim()) labels[row.value] = row.custom.trim();
  return { payment_rules: { disabled: rules.disabled ?? [], labels,
    ...(rules.order ? { order: rules.order } : {}),
    ...(view.preferred ? { default: view.preferred.value } : {}),
  } };
}

module.exports = { methods, available, draft, move, checkout, stripe, elapsed, shipping, changeShippingPayment, shippingPayload };
