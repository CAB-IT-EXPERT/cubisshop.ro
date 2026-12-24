const test = require('node:test');
const assert = require('node:assert/strict');
const { draftFor, isPrimary, canRemove, prepareUser, userList, initials } = require('../../shared/users');

const account = { ...draftFor(), id: '2', username: 'ema.s', display_name: 'Ema Șerban', platform_access: 'desktop' };
const primary = { ...draftFor(), id: '1', username: 'Admin', display_name: 'Administrator', role: 'admin' };
const inactive = { ...draftFor(), id: '3', username: 'anca', display_name: 'Anca', role: 'manager', platform_access: 'mobile', is_active: false };
const rows = Object.freeze([account, inactive, primary]);

test('The principal account and the current session are protected against deletion', () => {
  assert.equal(isPrimary(primary), true);
  assert.equal(canRemove(primary, account.id), false);
  assert.equal(canRemove(account, account.id), false);
  assert.equal(canRemove(account), false);
  assert.equal(canRemove(inactive, primary.id), true);
  const draft = draftFor({ ...primary, is_active: false, platform_access: 'mobile', role: 'user' });
  assert.equal(draft.is_active, true);
  assert.equal(draft.platform_access, 'both');
  assert.equal(draft.role, 'admin');
});

test('User forms retain inactive status, require passwords only on create, and never reuse credentials', () => {
  const draft = draftFor({ ...inactive, password: 'should-not-be-copied' });
  assert.equal(draft.is_active, false);
  assert.equal(draft.password, '');
  assert.equal(prepareUser(draft, true).password, '');
  assert.throws(() => prepareUser(draft, false), /Parola/);
  assert.throws(() => prepareUser({ ...draft, password: 'short' }, true), /Parola/);
  const data = prepareUser({ ...draft, display_name: ' Anca ', username: ' anca ', password: '  test  ' }, false);
  assert.equal(data.username, 'anca');
  assert.equal(data.display_name, 'Anca');
  assert.equal(data.password, '  test  ');
});

test('Validation matches the CRM username and administrator access rules', () => {
  const draft = draftFor(account);
  for (const username of ['ab', 'nume prenume', 'ana@', 'a'.repeat(81)]) {
    assert.throws(() => prepareUser({ ...draft, username }, true), /utilizator/);
  }
  assert.throws(() => prepareUser({ ...draft, display_name: '   ' }, true), /afișat/);
  assert.throws(() => prepareUser({ ...draft, role: 'admin', platform_access: 'mobile' }, true), /desktop/);
  assert.equal(prepareUser({ ...draft, role: 'admin' }, true).platform_access, 'desktop');
});

test('Team search combines diacritics, handle, role, device and status', () => {
  assert.equal(initials(account), 'EȘ');
  const get = (search, status = 'all') => userList(rows, search, status, false, 1, 5);
  assert.deepEqual(get('SERBAN @ema desktop').items, [account]);
  assert.deepEqual(get('manager mobil', 'inactive').items, [inactive]);
  assert.deepEqual(get('mobil', 'active').items, [primary]);
  assert.deepEqual(get('manager', 'active').items, []);
  assert.deepEqual(get('manager').totals, { all: 3, active: 2, inactive: 1 });
});

test('Sorting preserves API order and pagination moves back after deletion', () => {
  assert.deepEqual(userList(rows, '', 'all', true, 1, 2).items, [primary, inactive]);
  assert.deepEqual(userList(rows, '', 'all', false, 2, 2).items, [primary]);
  const remaining = userList(rows.slice(0, 2), '', 'all', false, 2, 2);
  assert.equal(remaining.current, 1);
  assert.deepEqual(remaining.items, [account, inactive]);
});
