'use strict';

const icons = require('./payment-icons.json');
const methods = [
  { id: 'card', icon: icons.card, title: 'Card online', enabled: 'card_enabled', label: 'card_label',
    hint: 'Încasezi online prin Stripe.', detail: 'Plată rapidă și securizată' },
  { id: 'cod', icon: icons.cod, title: 'Ramburs la curier', enabled: 'cash_on_delivery_enabled', label: 'cash_on_delivery_label',
    hint: 'Curierul încasează la livrare.', detail: 'Plătești când primești coletul' },
  { id: 'google_pay', icon: icons.google_pay, title: 'Google Pay', enabled: 'google_pay_enabled', label: null,
    hint: 'Afișează butonul oficial la finalizarea comenzii, pe telefoane și calculatoare compatibile. Plata se face prin Stripe.',
    detail: 'Pe dispozitive compatibile' },
];

function available(method, settings) {
  if (method.id === 'cod') return true;
  if (!settings.stripe_configured) return false;
  return method.id === 'card' || (settings.google_pay_configured === true && typeof settings.google_pay_enabled === 'boolean');
}

// Older API versions don't know the wallet switch. Don't send an implicit change.
function draft(settings) {
  return {
    card_enabled: Boolean(settings.card_enabled),
    ...(typeof settings.google_pay_enabled === 'boolean' ? { google_pay_enabled: settings.google_pay_enabled } : {}),
    cash_on_delivery_enabled: Boolean(settings.cash_on_delivery_enabled),
    card_label: settings.card_label?.trim() || methods[0].title,
    cash_on_delivery_label: settings.cash_on_delivery_label?.trim() || methods[1].title,
  };
}

function checkout(settings, input) {
  const values = draft(input);
  const visible = methods.filter(method => values[method.enabled] && available(method, settings));
  const saved = draft(settings);
  const changed = methods.some(({ enabled, label }) => values[enabled] !== saved[enabled] || (label && values[label] !== saved[label]));
  const error = visible.some(method => method.id !== 'google_pay') ? '' : visible.length
    ? 'Păstrează și cardul sau rambursul pentru clienții fără Google Pay.'
    : settings.stripe_configured
    ? 'Activează cel puțin o metodă de plată.'
    : 'Activează rambursul până când Stripe este configurat.';
  return { values, visible, changed, error };
}

function stripe(settings) {
  if (!settings.stripe_configured) return { mode: 'Neconfigurat', note: 'Configurează Stripe pentru a încasa plăți cu cardul.' };
  if (settings.stripe_mode === 'test' || settings.stripe_test_mode) return { mode: 'Test', note: 'În modul test nu se încasează bani reali.' };
  return { mode: settings.stripe_mode === 'live' ? 'Live' : 'Conectat', note: '' };
}

function elapsed(seconds) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

module.exports = { methods, available, draft, checkout, stripe, elapsed };
