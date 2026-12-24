const test = require('node:test');
const assert = require('node:assert/strict');
const { flows, settings, preview } = require('../../shared/automations');

test('Each email switch depends only on issuance for the same payment method', () => {
  for (let mask = 0; mask < 16; mask++) {
    const source = {
      card_issue_enabled: Boolean(mask & 1), card_email_enabled: Boolean(mask & 2),
      cod_issue_enabled: Boolean(mask & 4), cod_email_enabled: Boolean(mask & 8),
      updated_by: 'Demo', updated_at: '2026-12-24 13:15:00',
    };
    const output = settings(Object.freeze(source));
    assert.deepEqual(output, {
      card_issue_enabled: source.card_issue_enabled,
      card_email_enabled: source.card_issue_enabled && source.card_email_enabled,
      cod_issue_enabled: source.cod_issue_enabled,
      cod_email_enabled: source.cod_issue_enabled && source.cod_email_enabled,
    });
    assert.deepEqual(settings(output), output);
    for (const flow of flows) {
      const steps = preview(flow, source);
      assert.deepEqual(steps.map(step => step.active), [true, output[flow.issue], output[flow.email]]);
    }
  }
});

test('Switching payment preview leaves the settings unchanged', () => {
  const values = Object.freeze({ card_issue_enabled: true, card_email_enabled: false, cod_issue_enabled: false, cod_email_enabled: false });
  const card = preview(flows[0], values);
  const cod = preview(flows[1], values);
  assert.equal(card[0].title, 'Comandă confirmată');
  assert.equal(cod[0].title, 'Comandă nouă');
  assert.equal(card[1].icon, 'receipt');
  assert.equal(cod[1].icon, 'edit');
  assert.deepEqual(card, preview(flows[0], values));
});
