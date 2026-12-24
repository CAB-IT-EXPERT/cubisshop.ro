// Selection is editor state only. Use the rendered structure as the source for
// hit testing, the outline and breadcrumbs, including nested controls.
const selectable = '[data-pick], [data-field]';
const rowSelector = '.ab-section, .ab-merchant';
const isMerchant = () => selected.field.startsWith('merchant');
const rowKey = row => row.matches('.ab-merchant') ? 'merchant' : Number(row.dataset.index);
const sectionNode = () => canvas.querySelector(isMerchant() ? '.ab-merchant' : '[data-index="' + selected.i + '"]');
function selectedNode() {
  const row = sectionNode();
  if (!row || row.dataset.pick === selected.field) return row;
  const slot = selected.slot == null ? ':not([data-slot])' : '[data-slot="' + selected.slot + '"]';
  return row.querySelector(':is([data-field="' + selected.field + '"],[data-pick="' + selected.field + '"])' + slot);
}
function fieldNode() {
  const node = selectedNode();
  return node?.dataset.field ? node : null;
}
function active(index, field = 'section', slot) {
  if (index === 'merchant') { index = 0; field = 'merchant'; }
  if (canvas.contains(document.activeElement)) document.activeElement.blur();
  getSelection()?.removeAllRanges();
  lastType = '';
  selected = { i:index, field, slot, start:0, end:0 };
  markActive();
  updateFormat();
}
function chooseNode(node, scroll = false) {
  if (!node || !canvas.contains(node) || busy || preview) return;
  const i = Number(node.closest(rowSelector).dataset.index || 0);
  const { field, pick, slot } = node.dataset;
  if (field) return selectField(i,field,slot);
  active(i,pick,slot);
  if (scroll) reveal();
}
function markActive() {
  canvas.querySelector('.active')?.classList.remove('active');
  canvas.querySelector('.chosen')?.classList.remove('chosen');
  sectionNode()?.classList.add('active');
  selectedNode()?.classList.add('chosen');
  updatePath();
  updateElementBar();
}
function reveal() {
  selectedNode()?.scrollIntoView({ block:'nearest' });
}
function prepareSection(row, position, rows) {
  const key = rowKey(row), merchant = key === 'merchant';
  const block = merchant ? null : page.blocks[key];
  row.dataset.pick = merchant ? 'merchant' : 'section';
  if (!merchant && !block.divider && !row.querySelector('[data-part]')) {
    const empty = button('insertText','Adaugă text în secțiune','plus',true);
    empty.className = 'ab-empty';
    row.querySelector('.ab-copy').append(empty);
  }
  const parts = {
    '.ab-icon':'icon', '.ab-picture':'image', 'figcaption':'caption', '.ab-cta':'cta',
    '.ab-cta > svg':'buttonIcon', '.ab-list':'list', '.ab-table-wrap':'table',
    'caption':'tableCaption', '.ab-divider':'divider', 'dl':'merchantData',
  };
  for (const [selector,type] of Object.entries(parts)) {
    for (const el of row.querySelectorAll(selector)) {
      el.dataset.pick = type;
      if (type === 'cta' || type === 'buttonIcon') el.dataset.slot = el.closest('.ab-cta').querySelector('[data-field]').dataset.slot;
      if (type === 'icon' || type === 'image') {
        el.setAttribute('role','button');
        el.setAttribute('aria-label','Selectează ' + (type === 'icon' ? 'iconița' : 'imaginea'));
        el.tabIndex = 0;
      }
    }
  }
  const tag = button('selectSection',merchant ? 'Comerciant' : key ? 'Secțiunea ' + (key+1) : 'Copertă','layers',true);
  tag.className = 'ab-tag';
  tag.setAttribute('aria-label','Selectează ' + tag.textContent.toLowerCase());
  const bar = document.createElement('div');
  bar.className = 'ab-actions';
  function tool(cmd, label, glyph, disabled = false) {
    const action = button(cmd,label,glyph);
    action.disabled = disabled;
    bar.append(action);
    return action;
  }
  if (merchant) {
    tool('merchantHeading',page.noMerchantTitle ? 'Adaugă titlul comerciantului' : 'Editează titlul comerciantului','edit');
  } else {
    tool('settings',block.divider ? 'Opțiuni despărțitor' : 'Opțiuni secțiune','adjust');
    if (block.table) tool('table','Editează tabelul','table');
    if (block.list) tool('list','Editează lista','list');
    if (block.buttons.length) tool('buttons','Butoane și acțiuni','cursor');
  }
  if (position) {
    const handle = tool('drag','Trage pentru reordonare','grip');
    handle.draggable = false;
    handle.tabIndex = -1;
    tool('up',rows[position-1].matches('.ab-merchant') ? 'Mută deasupra datelor comerciantului' : 'Mută mai sus','up',position === 1);
    tool('lower',rows[position+1]?.matches('.ab-merchant') ? 'Mută sub datele comerciantului' : 'Mută mai jos','lower',position === rows.length-1);
    if (!merchant) {
      tool('duplicate','Duplică','copy');
      tool('hide',block.hidden ? 'Arată secțiunea' : 'Ascunde secțiunea',block.hidden ? 'hide' : 'eye');
      tool('remove','Șterge secțiunea','trash').className = 'danger';
    }
  }
  row.append(tag,bar);
  const media = row.querySelector('.ab-media');
  if (media) {
    const edit = button('image','Imagine','image',true);
    edit.className = 'ab-change';
    media.append(edit);
  }
}
function nodeInfo(node) {
  const { pick, field, slot } = node.dataset;
  const hero = !!node.closest('.ab-hero');
  const index = Number(node.closest(rowSelector).dataset.index);
  const number = Number(slot)+1;
  const labels = {
    section:['layers',hero ? 'Copertă' : 'Secțiunea ' + (index+1)],
    title:[node.matches('h1') ? 'title' : 'heading2',node.matches('h1') ? 'Titlu H1' : 'Titlu H2'],
    body:['text',hero && !slot ? 'Subtitlu' : 'Paragraf'],
    image:['image','Imagine'], caption:['text','Legendă foto'], icon:['star','Iconiță'],
    cta:['cursor','Buton ' + number], button:['text','Text buton'], buttonIcon:['star','Iconiță buton'],
    list:['list','Listă'], item:['text','Element ' + number],
    table:['table','Tabel'], tableCaption:['text','Titlu tabel'],
    cell:['table',node.getAttribute('aria-label')],
    divider:['rule','Despărțitor'], merchant:['building','Comerciant'],
    merchantTitle:['heading2','Titlu H2'], merchantData:['building','Datele firmei'],
  };
  return labels[field || pick];
}
function selectionButton(node, caption) {
  const [icon,label] = nodeInfo(node);
  const b = button(null,caption || label,icon,true);
  b.dataset.kind = node.dataset.field || node.dataset.pick;
  b.onclick = () => { if (modal.open) modal.close(); chooseNode(node,true); };
  return b;
}
function updatePath() {
  const node = selectedNode();
  const path = $('#selection-path'), children = $('#selection-children');
  path.replaceChildren();
  children.replaceChildren();
  children.hidden = true;
  if (!node) return;
  for (let part=node; part; part=part.parentElement.closest(selectable)) {
    const crumb = selectionButton(part);
    if (part === node) {
      crumb.setAttribute('aria-current','true');
      crumb.id = 'focus-label';
      crumb.onclick = navigate;
    } else path.prepend(view.symbol('chevron'));
    path.prepend(crumb);
  }
  if (node.dataset.pick) {
    for (const child of node.querySelectorAll(selectable)) {
      if (child.parentElement.closest(selectable) !== node) continue;
      if (children.childElementCount === 6) {
        const all = button('navigate','Toate','more',true);
        children.append(all);
        break;
      }
      children.append(selectionButton(child));
    }
    children.hidden = !children.childElementCount;
  }
}
function selectParent() {
  const parent = selectedNode()?.parentElement.closest(selectable);
  if (!parent) return false;
  chooseNode(parent,true);
  return true;
}
function navigate() {
  openModal('Conținutul paginii','<div id="outline" class="stack"></div>');
  const outline = $('#outline');
  const chosen = selectedNode();
  for (const row of canvas.querySelectorAll(rowSelector)) {
    const section = selectionButton(row);
    section.className = 'entry parent';
    const title = row.querySelector('h1,h2')?.textContent.trim() || (row.matches('.ab-separator') ? 'Despărțitor' : '');
    if (title) section.append(' · ' + title.slice(0,55));
    if (row.matches('.ab-muted')) section.append(' (ascunsă)');
    section.setAttribute('aria-pressed',String(row === chosen));
    outline.append(section);
    const groups = new Map();
    for (const node of row.querySelectorAll(selectable)) {
      const parent = node.parentElement.closest(selectable);
      const b = selectionButton(node);
      b.className = 'entry';
      b.setAttribute('aria-pressed',String(node === chosen));
      if (node.dataset.pick === 'cta') b.append(' · ' + node.textContent.slice(0,45));
      if (parent === row) {
        outline.append(b);
      } else {
        if (!groups.has(parent)) {
          const details = document.createElement('details');
          const summary = document.createElement('summary');
          summary.textContent = ({list:'Elementele listei', table:'Celulele tabelului', cta:'Conținutul butonului', image:'Legendă'})[parent.dataset.pick];
          details.open = parent.contains(chosen);
          details.append(summary);
          outline.append(details);
          groups.set(parent,details);
        }
        groups.get(parent).append(b);
      }
    }
  }
  outline.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'center'});
}
