'use strict';

const methods = [
  { id: 'card', title: 'Card online', enabled: 'card_enabled', label: 'card_label',
    hint: 'Încasezi online prin Stripe.', detail: 'Plată rapidă și securizată' },
  { id: 'cod', title: 'Ramburs la curier', enabled: 'cash_on_delivery_enabled', label: 'cash_on_delivery_label',
    hint: 'Curierul încasează la livrare.', detail: 'Plătești când primești coletul' },
];

// Only these four fields are editable. A blank label uses the checkout default.
function draft(settings) {
  return {
    card_enabled: Boolean(settings.card_enabled),
    cash_on_delivery_enabled: Boolean(settings.cash_on_delivery_enabled),
    card_label: settings.card_label?.trim() || methods[0].title,
    cash_on_delivery_label: settings.cash_on_delivery_label?.trim() || methods[1].title,
  };
}

function checkout(settings, input) {
  const values = draft(input);
  const visible = methods.filter(method => values[method.enabled] && (method.id !== 'card' || settings.stripe_configured));
  const saved = draft(settings);
  const changed = methods.some(({ enabled, label }) => values[enabled] !== saved[enabled] || values[label] !== saved[label]);
  const error = visible.length ? '' : settings.stripe_configured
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

module.exports = { methods, draft, checkout, stripe, elapsed };
