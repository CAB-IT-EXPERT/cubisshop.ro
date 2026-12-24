// These files share one private scope in the sandboxed, offline editor. The app
// owns credentials and HTTPS. Only document data crosses the message bridge.
const view = window.CubisAbout;
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const canvas = $('#canvas'), sheet = $('#sheet'), main = $('main');
const modal = $('#modal'), content = $('#content'), accept = $('#accept');
const symbols = {
  heading2:'M3 5v14M3 12h9M12 5v14M16 12a2.3 2.3 0 1 1 4.5 1L16 19h5',
  devices:'M12 17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v2M6 21h6m-2-4v4M16 10h5a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Zm2.5 8.5h.1',
  width:'M3 5v14M21 5v14M6 12h12m-9-3-3 3 3 3m6-6 3 3-3 3',
  horizontal:'M2 12h20m-5-5 5 5-5 5M7 7l-5 5 5 5',
  vertical:'M12 2v20M7 7l5-5 5 5M7 17l5 5 5-5',
  radius:'M4 20V10a6 6 0 0 1 6-6h10M4 4h.1M20 20h.1M12 20h.1M20 12h.1',
  spacing:'M3 4v16M21 4v16M6 10V7h12v3M12 7v11m-3 0h6',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3h.1',
  layers:'M3 7l8-4q1-.5 2 0l8 4-8 4q-1 .5-2 0ZM3 12l8 4q1 .5 2 0l8-4M3 17l8 4q1 .5 2 0l8-4',
  swatch:'M3 3h6v15a3 3 0 1 1-6 0ZM9 10l6-6 5 5L8 21m7-7h6v7H6m0-4h.15',
  chevron:'m9 6 6 6-6 6', title:'M4 5v14M4 12h10M14 5v14m3-11 3-3v14',
  select:'M8 3H4v4M16 3h4v4M4 17v4h4m12-4v4h-4M7 8h10v8H7Z',
  code:'m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18', table:'M6 4h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM3 9h18M3 15h18M10 9v11',
  rule:'M3 12h18M8 5h8M8 19h8', ordered:'M9 5h12M9 12h12M9 19h12M3 4l1-1v4M3 11q2-2 2 0l-2 2h2m-2 4h2l-1 2q2 2-1 2',
  indent:'M3 5h18M3 19h18M11 10h10M11 14h10m-18-5 4 3-4 3',
  outdent:'M3 5h18M3 19h18M11 10h10M11 14h10M7 9l-4 3 4 3',
  sort:'M5 3v18m-3-3 3 3 3-3M12 10l3-7 3 7m-5-2h4m-5 6h6l-6 7h6',
  type:'M3 19 9 5l6 14M5 15h8M17 8h4m-2 0v11m-2 0h4', cursor:'M3 3l6 18 3-8 9-3Z',
  back: 'M20 12H4m7-7-7 7 7 7',
  undo: 'M9 4 3 10l6 6M3 10h11q7 0 7 5t-7 5',
  redo: 'M15 4l6 6-6 6m6-6H10q-7 0-7 5t7 5',
  save: 'M6 3h10l5 5v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM8 3v5h7V3M8 21v-6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v6',
  eye: 'M2 12q10-15 20 0-10 15-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hide: 'M3 3l18 18M10 5q7-1 12 7l-3 4m-3 2q-8 3-14-6l4-5m3 3a3 3 0 0 0 4 4',
  plus: 'M12 4v16M4 12h16', down:'m6 9 6 6 6-6', x:'M6 6l12 12M6 18 18 6',
  left:'M4 5h16M4 10h10M4 15h16M4 20h8', right:'M4 5h16M10 10h10M4 15h16M12 20h8',
  center:'M4 5h16M7 10h10M4 15h16M8 20h8', justify:'M4 5h16M4 10h16M4 15h16M4 20h16',
  link:'m9 15 6-6M8 10l-2 2q-6 6 0 9 3 1 6-2l2-2m-4-10 2-2q3-3 6-2 6 3 0 9l-2 2',
  mark:'m4 15 12-12 5 5L9 20H4Zm4-4 5 5M3 22h18',
  clear:'M5 4h14M12 4v11m-5 5h5m2-5 6 6m-6 0 6-6',
  image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M11 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0M5 21l11-11 5 5',
  more:'M5 12h.2m6.7 0h.2m6.6 0h.2', edit:'M3 21l1-5L17 3q1-1 2 0l2 2q1 1 0 2L8 20Zm11-15 4 4',
  phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M11 18h2',
  desktop:'M4 3h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V5q0-2 2-2M12 17v4M8 21h8',
  zoom:'M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M7 10h6m-3-3v6',
  up:'M12 21V3m-7 7 7-7 7 7', lower:'M12 3v18m-7-7 7 7 7-7',
  copy:'M8 8h13v13H8ZM4 16H3V3h13v1', trash:'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7',
  adjust:'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11M8 4h4v4H8ZM14 10h4v4h-4ZM6 16h4v4H6Z',
  grip:'M9 5h.2M9 12h.2M9 19h.2M15 5h.2M15 12h.2M15 19h.2',
  list:'M4 6h.2M4 12h.2M4 18h.2M8 6h13M8 12h13M8 18h13', text:'M4 7V4h16v3m-8-3v16m-4 0h8',
  reset:'M3 4v6h6M3 10a9 9 0 1 1 2 8', arrow:'M4 12h16m-7-7 7 7-7 7',
};
Object.assign(view.icons, symbols);
function button(key, label, icon, caption = false) {
  const b = document.createElement('button');
  b.type = 'button';
  if (!key) b.title = label;
  b.setAttribute('aria-label', label);
  if (key) b.dataset.cmd = key;
  if (icon) b.append(view.symbol(icon));
  if (caption) b.append(label);
  return b;
}
// The newsletter already contains the storefront's SVGs.
for (const el of $$('button[data-icon], i[data-icon]')) el.prepend(view.symbol(el.dataset.icon));
for (const el of $$('button[aria-label]:not([data-cmd])')) el.title = el.getAttribute('aria-label');
const cmd = key => $('[data-cmd="' + key + '"]');
const pressed = (key, active) => cmd(key).setAttribute('aria-pressed', String(!!active));
const options = { cover: COVER, local: true };
let page, original, version, busy = true, preview = false, device = 'phone', zoom = false;
let scope = 'all';
const modes = { all:'Ambele', mobile:'Mobil', desktop:'Desktop' };
const activeDevice = () => preview ? (device === 'phone' ? 'mobile' : 'desktop') : scope;
let selected = { i: 0, field: 'title', start: 0, end: 0 };
let undo = [], redo = [], toastTimer, lastType = '', lastTime = 0;
const dirty = () => page && page !== original;
const current = () => page.blocks[selected.i];
function fieldRuns() {
  const { field, slot } = selected;
  if (slot?.startsWith('text')) return current().extraText[Number(slot.slice(4))].runs;
  if (field === 'merchantTitle') return page.merchantTitle;
  if (field === 'button') return current().buttons[Number(slot)].label;
  if (field === 'item') return current().list.items[Number(slot)].text;
  if (field === 'cell') {
    const [r,c] = slot.split('-').map(Number);
    return current().table.rows[r][c];
  }
  return current()[field];
}
function notify(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 2450);
}
function warn(message, retry = false) {
  $('#notice').hidden = !message;
  $('#notice span').textContent = message;
  cmd('reload').hidden = !retry;
  cmd('dismiss').hidden = !page;
}
let hadChanges = false;
function status() {
  if (hadChanges !== !!dirty()) {
    hadChanges = !!dirty();
    post('dirty', { value:hadChanges });
  }
  cmd('undo').disabled = busy || preview || !undo.length;
  cmd('redo').disabled = busy || preview || !redo.length;
  cmd('save').disabled = busy || !dirty();
  cmd('save').lastChild.textContent = busy && page ? 'Se salvează…' : 'Salvează';
  $('#state').textContent = !page || busy ? '' : dirty() ? 'Modificări nesalvate' : 'Salvat';
  $('#state').classList.toggle('done', !!page && !dirty());
  cmd('merchant').setAttribute('aria-checked', String(!!page?.showMerchant));
  for (const el of $$('.editing, [data-cmd=preview], #sheet')) el.inert = busy || !page;
}
function change(next, type = '') {
  // History stores immutable block references, not copies of image data.
  if (!type || type !== lastType || Date.now() - lastTime > 750) {
    undo.push({ page, selected: { ...selected } });
    if (undo.length > 60) undo.shift();
  }
  lastType = type;
  lastTime = Date.now();
  page = next;
  redo = [];
  status();
}
function historyStep(from, to) {
  if (!from.length) return;
  to.push({ page, selected });
  ({ page, selected } = from.pop());
  lastType = '';
  render();
  reveal();
}
function editBlock(patch) {
  const blocks = page.blocks.slice();
  blocks[selected.i] = { ...current(), ...patch };
  if (patch.image && patch.image.position !== current().image?.position && current().order) {
    const order = current().order.filter(key=>key !== 'image');
    order[['left','top'].includes(patch.image.position) ? 'unshift' : 'push']('image');
    blocks[selected.i].order = order;
  }
  change({ ...page, blocks });
  render();
}
function render() {
  sheet.hidden = false;
  $('#start').hidden = true;
  document.body.classList.toggle('preview', preview);
  if (preview) elementBar.hidden = true;
  const root = view.render(canvas, page, { ...options, device:activeDevice(), edit: !preview });
  if (!preview) {
    const rows = root.querySelectorAll('.ab-section, .ab-merchant');
    rows.forEach((row, position) => prepareSection(row, position, rows));
    // A deleted object falls back to its section without activating a text field.
    if (!selectedNode()) selected = { i:current() ? selected.i : 0, field:'section', start:0, end:0 };
    document.body.classList.toggle('editing-mobile', scope === 'mobile');
    $('#scope-name').textContent = modes[scope];
    $('#scope-icon').replaceChildren(view.symbol(scope === 'all' ? 'devices' : scope === 'mobile' ? 'phone' : 'desktop'));
    markActive();
    updateFormat();
  }
  fit();
  status();
}
function fit() {
  const width = device === 'phone' ? 390 : 1200;
  pressed('phone', device === 'phone');
  pressed('desktop', device === 'desktop');
  pressed('zoom', zoom);
  document.body.classList.toggle('desktop', device === 'desktop');
  sheet.style.width = preview ? width + 'px' : '';
  sheet.style.zoom = preview && !zoom ? String(Math.min(1, main.clientWidth / width)) : '';
  if (!preview) positionElementBar();
}
function showPreview(value) {
  preview = value;
  device = scope === 'desktop' || (scope === 'all' && main.clientWidth > 740) ? 'desktop' : 'phone';
  zoom = false;
  render();
  main.scrollTop = 0;
  if (!value) reveal();
}
function post(type, data = {}) {
  const message = { source: 'cubis-about-editor', type, ...data };
  parent.postMessage(message, '*');
}
function request(save) {
  if (save && (!dirty() || busy)) return;
  busy = true;
  warn('');
  status();
  post(save ? 'save' : 'load', save ? { version, page } : {});
}
function receive(event) {
  if (parent !== window && event.source !== parent) return;
  let data;
  try { data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch { return; }
  if (data?.source !== 'cubis-about-app') return;
  if (data.type === 'back') return back();
  if (!busy) return;
  busy = false;
  if (data.error || !data.version) {
    warn(data.error || 'Nu am putut confirma salvarea.', !page || data.conflict);
    $('#start').hidden = true;
    status();
    return;
  }
  if (data.company) options.company = data.company;
  version = data.version;
  const record = data.page || view.defaults();
  page = original = { ...record, blocks:record.blocks.map(block => {
    const { button, href, ...rest } = block;
    return { ...rest, buttons:view.buttonsOf(block) };
  }) };
  if (data.type === 'load') selected = { i: 0, field: 'title', start: 0, end: 0 };
  undo = [];
  redo = [];
  lastType = '';
  render();
  if (data.type === 'save') notify('Pagina a fost salvată.');
}
window.addEventListener('message', receive);
window.addEventListener('resize', fit);
function back() {
  if (modal.open) return modal.close();
  if (preview) return showPreview(false);
  if (busy && page) return;
  if (!dirty()) return post('back');
  confirmChange('Ieși din editor?', 'Modificările nesalvate se vor pierde.', 'Ieși fără salvare', () => post('back'));
}
let releaseDialog;
function clearDialog() {
  releaseDialog?.();
  releaseDialog = undefined;
  accept.onclick = null;
  content.replaceChildren();
}
modal.addEventListener('close', () => { if (!modal.open) clearDialog(); });
function openModal(title, html, onApply, label = 'Aplică', theme = '') {
  if (modal.open) modal.close();
  clearDialog();
  modal.className = theme;
  $('#modal-title').textContent = title;
  $('#modal-symbol').replaceChildren(view.symbol(dialogGlyph(title)));
  content.innerHTML = html; // Only bundled markup. All page strings are assigned via value or textContent.
  $('#invalid').hidden = true;
  $('.modal-foot').hidden = !onApply;
  accept.disabled = false;
  accept.replaceChildren(view.symbol(label === 'Șterge' ? 'trash' : 'check'),label);
  accept.className = 'primary';
  accept.onclick = () => {
    for (const input of content.querySelectorAll('input')) if (input.offsetWidth && !input.reportValidity()) return;
    if (onApply && onApply() !== false) modal.close();
  };
  decorateDialog();
  modal.showModal();
  requestAnimationFrame(syncRanges);
  content.scrollTop = 0;
}
function invalid(message) {
  $('#invalid').textContent = message;
  $('#invalid').hidden = false;
  return false;
}
function confirmChange(title, text, label, apply) {
  openModal(title, '<p></p>', apply, label);
  content.firstChild.textContent = text;
  accept.classList.add('danger');
}
$('#close').onclick = $('#cancel').onclick = () => modal.close();
modal.addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target.matches('input:not([type=color],[type=file])')) {
    event.preventDefault();
    accept.click();
  }
});
modal.addEventListener('click', event => { if (event.target === modal) modal.close(); });
function choices(title, entries) {
  openModal(title, '<div class="choices"></div>');
  for (const [label, icon, run, hint] of entries) {
    const help = hint || (title === 'Adaugă secțiune' ? insertionTips[label] : '');
    const b = button(null,label,icon,!help);
    if (help) {
      content.firstChild.classList.add('explained');
      describeButton(b,label,help);
    }
    b.onclick = () => { modal.close(); run(); };
    content.firstChild.append(b);
  }
  if (title === 'Adaugă secțiune') {
    modal.className = 'insert-modal';
    const intro = document.createElement('p');
    intro.textContent = 'Alege ce vrei să adaugi la finalul paginii. Apoi poți muta secțiunea cu săgețile.';
    content.prepend(intro);
  }
}
