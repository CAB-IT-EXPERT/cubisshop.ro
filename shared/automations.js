'use strict';

// These are invoice rules. Neither switch changes which payment methods are available.
const flows = [
  {
    id: 'card', title: 'Card online', short: 'Card',
    issue: 'card_issue_enabled', email: 'card_email_enabled',
    trigger: 'După încasarea plății și confirmarea comenzii.',
    event: 'Comandă confirmată', condition: 'Plata cu cardul a fost acceptată.',
  },
  {
    id: 'cod', title: 'Ramburs la curier', short: 'Ramburs',
    issue: 'cod_issue_enabled', email: 'cod_email_enabled',
    trigger: 'Când comanda intră în starea „Nouă”.',
    event: 'Comandă nouă', condition: 'Clientul a ales plata la livrare.',
  },
];

const labels = {
  issue: 'Emite factura automat',
  email: 'Trimite factura pe e-mail',
  locked: 'Activează mai întâi emiterea automată.',
  safety: 'O singură factură pe comandă',
  explanation: 'Dacă e-mailul eșuează, poți retrimite factura deja emisă.',
};

function settings(input) {
  const values = {};
  for (const { issue, email } of flows) {
    values[issue] = Boolean(input[issue]);
    values[email] = values[issue] && Boolean(input[email]);
  }
  return values;
}

function preview(flow, input) {
  const issue = input[flow.issue];
  const email = issue && input[flow.email];
  return [
    { icon: 'bag', title: flow.event, note: flow.condition, active: true },
    issue
      ? { icon: 'receipt', title: 'Emitere automată', note: 'Serverul emite factura chiar și când aplicația este închisă.', active: true }
      : { icon: 'edit', title: 'Emitere manuală', note: 'Poți emite factura din fișa comenzii.', active: false },
    email
      ? { icon: 'mail', title: 'Factura ajunge pe e-mail', note: 'Clientul primește factura separat de confirmarea comenzii.', active: true }
      : { icon: 'mailOff', title: 'Fără e-mail automat', note: 'Poți trimite factura manual după emitere.', active: false },
  ];
}

module.exports = { flows, labels, settings, preview };
