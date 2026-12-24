'use strict';

const roles = { user: 'Utilizator', manager: 'Manager', admin: 'Administrator' };
const platforms = { both: 'Desktop și mobil', desktop: 'Desktop', mobile: 'Mobil' };
const statuses = { all: 'Toți', active: 'Activi', inactive: 'Inactivi' };

function isPrimary(row) {
  return row?.username.toLowerCase() === 'admin';
}

function canRemove(row, currentId) {
  return Boolean(row && currentId && !isPrimary(row) && row.id !== currentId);
}

// The CRM API always keeps the original admin active on both platforms.
function draftFor(row) {
  const primary = isPrimary(row);
  return {
    display_name: row?.display_name || '',
    username: primary ? 'admin' : row?.username || '',
    password: '',
    role: primary ? 'admin' : row?.role || 'user',
    platform_access: primary ? 'both' : row?.platform_access || 'both',
    is_active: primary || (row?.is_active ?? true),
  };
}

function prepareUser(form, editing) {
  const username = form.username.trim();
  const display_name = form.display_name.trim();
  if (!display_name) throw new Error('Completează numele afișat.');
  if (!/^[A-Za-z0-9._-]{3,80}$/.test(username)) {
    throw new Error('Numele de utilizator trebuie să aibă 3–80 de caractere. Folosește litere fără diacritice, cifre, punct, minus sau _.');
  }
  if ((!editing || form.password) && (form.password || '').length < 6) {
    throw new Error('Parola trebuie să aibă cel puțin 6 caractere.');
  }
  if (form.role === 'admin' && form.platform_access === 'mobile') {
    throw new Error('Administratorii au nevoie de acces pe desktop.');
  }
  return { ...form, username, display_name };
}

function fold(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function userList(rows, search, status, alphabetical, page, size) {
  const terms = fold(search.trim()).split(/\s+/);
  const filtered = rows.filter(row => {
    if (status !== 'all' && row.is_active !== (status === 'active')) return false;
    const haystack = fold(`${row.display_name} @${row.username} ${roles[row.role]} ${platforms[row.platform_access]}`);
    return terms.every(term => haystack.includes(term));
  });
  if (alphabetical) filtered.sort((a, b) => a.display_name.localeCompare(b.display_name, 'ro', { sensitivity: 'base' }));
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  const active = rows.filter(row => row.is_active).length;
  return {
    items: filtered.slice(start, start + size), count: filtered.length, pages, current, start,
    totals: { all: rows.length, active, inactive: rows.length - active },
  };
}

function initials(row) {
  return row.display_name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join('').toUpperCase();
}

module.exports = { roles, platforms, statuses, isPrimary, canRemove, draftFor, prepareUser, userList, initials };
