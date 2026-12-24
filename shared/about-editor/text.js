// Ranges are offsets in the field's plain text, so opening a palette or a
// native keyboard does not erase the selection, even across differently styled runs.
const fontNames = { sans:'Manrope', serif:'Georgia', mono:'Mono', humanist:'Trebuchet', classic:'Times', system:'Sistem', arial:'Arial', verdana:'Verdana' };
function rangeIn(node) {
  const sel = getSelection();
  if (!sel?.rangeCount) return null;
  const r = sel.getRangeAt(0);
  if (!node.contains(r.startContainer) || !node.contains(r.endContainer)) return null;
  const prefix = document.createRange();
  prefix.selectNodeContents(node);
  prefix.setEnd(r.startContainer, r.startOffset);
  const start = prefix.toString().length;
  return { start, end: start + r.toString().length };
}
function remember(node) {
  if (preview || busy || modal.open || !node?.dataset?.field) return;
  const range = rangeIn(node);
  const i = Number(node.closest('[data-index]')?.dataset.index || 0);
  const field = node.dataset.field;
  const slot = node.dataset.slot;
  const changed = i !== selected.i || field !== selected.field || slot !== selected.slot;
  if (!range && !changed) return;
  selected = { i, field, slot, ...(range || { start: 0, end: 0 }) };
  if (changed) {
    lastType = '';
    markActive();
  }
  updateFormat();
}
function restore(node) {
  if (!node) return;
  const target = selected;
  node.focus({ preventScroll: true });
  selected = target;
  const locate = offset => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const t = walker.currentNode;
      if (offset <= t.length) return [t, offset];
      offset -= t.length;
    }
    return [node, node.childNodes.length];
  };
  const range = document.createRange();
  range.setStart(...locate(selected.start));
  range.setEnd(...locate(selected.end));
  const sel = getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}
function cut(parts, lower, upper) {
  let pos = 0;
  const result = [];
  for (const part of parts) {
    const text = part.text.slice(Math.max(0,lower - pos), Math.max(0,upper - pos));
    if (text) result.push({ ...part, text });
    pos += part.text.length;
  }
  return result;
}
function merge(parts) {
  const compact = [];
  let previous;
  for (const part of parts) {
    if (!part.text) continue;
    const style = Object.keys(part).filter(k => k !== 'text' && part[k] !== undefined).sort().map(k => [k,part[k]]);
    const key = JSON.stringify(style);
    if (previous === key) compact[compact.length - 1].text += part.text;
    else compact.push({ text: part.text, ...Object.fromEntries(style) });
    previous = key;
  }
  return compact;
}
function setField(parts, typing = false) {
  const { field, i } = selected;
  const value = merge(parts);
  let next;
  if (field === 'merchantTitle') next = { ...page, merchantTitle:value };
  else {
    const blocks = page.blocks.slice();
    const block = blocks[i], slot = selected.slot;
    if (slot?.startsWith('text')) {
      const extraText = block.extraText.slice(), k = Number(slot.slice(4));
      extraText[k] = { ...extraText[k], runs:value };
      blocks[i] = { ...block, extraText };
    } else if (field === 'button') {
      const buttons = block.buttons.slice();
      buttons[slot] = { ...buttons[slot], label:value };
      blocks[i] = { ...block, buttons };
    } else if (field === 'cell') {
      const [r,c] = slot.split('-').map(Number);
      const rows = block.table.rows.slice();
      rows[r] = rows[r].slice();
      rows[r][c] = value;
      blocks[i] = { ...block, table:{ ...block.table, rows } };
    } else if (field === 'item') {
      const items = block.list.items.slice();
      items[slot] = { ...items[slot], text:value };
      blocks[i] = { ...block, list:{ ...block.list, items } };
    } else blocks[i] = { ...block, [field]:value };
    next = { ...page, blocks };
  }
  change(next, typing ? i + '-' + field + '-' + (selected.slot ?? '') : '');
  updateElementBar();
}
function styleAt(pos) {
  const parts = fieldRuns();
  return cut(parts, pos, pos + 1)[0] || parts[parts.length - 1] || {};
}
function replaceText(from, to, text, typing = false) {
  const parts = fieldRuns();
  const base = styleAt(Math.max(0, from === to ? from - 1 : from));
  setField([...cut(parts,0,from), { ...base, text }, ...cut(parts,to,Infinity)], typing);
  selected = { ...selected, start:from + text.length, end:from + text.length };
}
function refreshText() {
  const node = fieldNode();
  if (!node) return;
  view.rich(node,fieldRuns(),true,scope);
  restore(node);
  updateFormat();
}
// A mobile keyboard or browser autofill may insert block elements instead of
// line feeds. Read actual text nodes, not innerText (which applies text-transform).
function editableText(node) {
  function contents(root) {
    let result = '', priorBlock = false;
    for (const child of root.childNodes) {
      const block = child.nodeType === 1 && child.matches('div,p,li');
      if (child.previousSibling && (block || priorBlock)) result += '\n';
      if (child.nodeType === 3) result += child.data;
      else if (child.nodeName === 'BR') result += child.nextSibling ? '\n' : '';
      else result += contents(child);
      priorBlock = block;
    }
    return result;
  }
  return contents(node).replace(/\u00a0/g,' ');
}
function captureInput(node) {
  if (!node.dataset.field || busy) return;
  if (fieldNode() !== node) remember(node);
  const old = view.plain(fieldRuns());
  const normalize = node.querySelector('div,p,li,br:not(:last-child)');
  const text = editableText(node);
  if (text === old) return;
  const range = rangeIn(node);
  let start = 0, a = old.length, b = text.length;
  const limit = Math.min(a,b,range?.end ?? b);
  while (start < limit && old[start] === text[start]) start++;
  while (a > start && b > start && old[a-1] === text[b-1]) { a--; b--; }
  replaceText(start,a,text.slice(start,b),true);
  if (normalize) {
    const caret = Math.min(text.length,b);
    selected = { ...selected, start:caret, end:caret };
    refreshText();
  } else {
    if (range) selected = { ...selected, ...range };
    updateFormat();
  }
}
function updateFormat() {
  if (!page || preview) return;
  const field = fieldNode();
  const details = isMerchant();
  const block = current();
  $('#format').hidden = !field;
  $('#object-tools').hidden = !!field;
  canvas.querySelector('.current-link')?.classList.remove('current-link');
  const caret = getSelection()?.anchorNode;
  const link = caret?.parentElement?.closest('.ab-link');
  if (link && field?.contains(link) && selected.start === selected.end) link.classList.add('current-link');
  for (const k of ['settings','buttons','table']) cmd(k).disabled = details || (k !== 'settings' && !!block.divider);
  cmd('presets').disabled = !field;
  updateInspector(block,field);
  if (!field) return;
  const style = view.stylesFor(styleAt(selected.start),scope);
  const base = getComputedStyle(field);
  const size = style.size || Math.round(parseFloat(base.fontSize));
  $('#size').textContent = size + ' px';
  $('#font').textContent = fontNames[style.font] || 'Manrope';
  $('#color').style.setProperty('--selected',style.color || base.color);
  pressed('bold',style.weight ? style.weight >= 700 : style.bold ?? Number(base.fontWeight) >= 700);
  for (const k of ['underline','italic','mark','strike']) pressed(k,style[k]);
  pressed('link',selected.field === 'button' || style.link);
  for (const k of ['left','center','right','justify']) {
    pressed(k,selected.field !== 'merchantTitle' && view.stylesFor(block,scope).align === k);
    cmd(k).disabled = selected.field === 'merchantTitle';
  }
  cmd('image').disabled = details;
  for (const k of ['list','ordered']) {
    cmd(k).disabled = details;
    pressed(k,block.list && ((k === 'ordered') === ['decimal','lower-alpha','upper-roman'].includes(block.list.kind)));
  }
  for (const k of ['indent','outdent','sort']) cmd(k).disabled = !block.list || details;
}
function textRange() {
  const { start, end } = selected;
  return end > start ? [start,end] : [0,view.plain(fieldRuns()).length];
}
function format(patch, clear = false) {
  const parts = fieldRuns();
  const [a,b] = textRange();
  if (a === b) return notify('Scrie mai întâi textul pe care vrei să îl formatezi.');
  const mid = cut(parts,a,b).map(p => {
    if ('link' in patch) return { ...p, link:patch.link };
    if (scope === 'all') return clear ? { text:p.text, link:p.link } : { ...p, ...patch };
    const custom = Object.fromEntries(Object.entries({ ...p[scope], ...patch }).filter(([,v]) => v !== undefined));
    return { ...p, [scope]:clear || !Object.keys(custom).length ? undefined : custom };
  });
  setField([...cut(parts,0,a), ...mid, ...cut(parts,b,Infinity)]);
  refreshText();
}
function toggleStyle(key) {
  const enabled = cmd(key).getAttribute('aria-pressed') === 'true';
  format({ [key]:enabled && key !== 'bold' && scope === 'all' ? undefined : !enabled, ...(key === 'bold' && { weight:scope === 'all' ? undefined : enabled ? 400 : 800 }) });
}
const palette = ['#071e4b','#344968','#64748b','#000000','#ffffff','#075be7','#0284c7','#0e7490','#00805b','#65a30d','#db9a03','#d74e11','#c92646','#b51781','#733de6','#e8f4ff','#dcfce7','#fef08a'];
function pickColor(key) {
  const value = view.stylesFor(styleAt(selected.start),scope)[key] || (key === 'mark' ? '#fef08a' : '#075be7');
  openModal(key === 'mark' ? 'Evidențiere' : 'Culoare text',
    '<div class="palette"></div><label>Culoare personalizată<div class="flex"><input type="color" aria-label="Alege culoarea"><input aria-label="Cod HEX" maxlength="7" spellcheck="false"></div></label><button class="outline" type="button">Revino la culoarea inițială</button><p></p>',
    () => {
      const hex = code.value.trim();
      if (!/^#[a-f\d]{6}$/i.test(hex)) return invalid('Introdu un cod de șase cifre, de exemplu #075BE7.');
      modal.close();
      format({ [key]:hex });
    });
  const [picker,code] = content.querySelectorAll('input');
  const reset = content.querySelector('button');
  content.querySelector('p').textContent = selected.end > selected.start ? 'Se aplică textului selectat.' : 'Se aplică întregului câmp. Selectează o literă sau un cuvânt pentru a schimba doar acea parte.';
  for (const hex of palette) {
    const b = button(null,hex);
    b.style.backgroundColor = hex;
    b.setAttribute('aria-pressed',String(hex === value));
    b.onclick = () => { modal.close(); format({ [key]:hex }); };
    content.firstChild.append(b);
  }
  code.value = picker.value = value;
  picker.oninput = () => { code.value = picker.value; };
  code.oninput = () => { if (/^#[a-f\d]{6}$/i.test(code.value)) picker.value = code.value; };
  reset.onclick = () => { modal.close(); format({ [key]:undefined }); };
}
function pickSize() {
  const size = parseInt($('#size').textContent, 10);
  openModal('Mărime text', '<label>Dimensiune în pixeli<input type="number" inputmode="numeric" min="10" max="96" step="1" required></label><input aria-label="Mărime" type="range" min="10" max="96"><div class="palette"></div><button class="outline" type="button">Dimensiune automată</button>',
    () => { modal.close(); format({ size:Number(input.value) }); });
  const [input,slider] = content.querySelectorAll('input');
  input.value = slider.value = size;
  input.oninput = () => { slider.value = input.value; };
  slider.oninput = () => { input.value = slider.value; };
  content.lastElementChild.onclick = () => { modal.close(); format({ size:undefined }); };
  for (const n of [12,14,16,18,20,24,28,32,36,48,56,64]) {
    const b = button(null,String(n),null,true);
    b.setAttribute('aria-pressed',String(n === size));
    b.onclick = () => { modal.close(); format({ size:n }); };
    content.querySelector('.palette').append(b);
  }
}
function editLink() {
  if (selected.field === 'button') return editButton(Number(selected.slot));
  const marker = fieldNode()?.querySelector('.current-link');
  let position = selected.start;
  if (marker) {
    const prefix = document.createRange();
    prefix.selectNodeContents(fieldNode());
    prefix.setEndBefore(marker);
    position = prefix.toString().length;
  }
  const link = styleAt(position).link;
  let [a,b] = textRange();
  if (!b) return notify('Selectează textul pentru link.');
  if (link && selected.start === selected.end) {
    // Adjacent runs can carry the same link with different fonts or colors.
    const parts = fieldRuns();
    const at = Math.min(position,b-1);
    a = 0;
    for (let i=0; i<parts.length; i++) {
      b = a + parts[i].text.length;
      if (at < b) {
        for (let j=i-1; j>=0 && parts[j].link === link; j--) a -= parts[j].text.length;
        for (let j=i+1; j<parts.length && parts[j].link === link; j++) b += parts[j].text.length;
        break;
      }
      a = b;
    }
  }
  function applyLink(value) {
    modal.close();
    selected = { ...selected, start:a, end:b };
    format({ link:value });
  }
  openModal('Link', '<label>Destinație<input type="text" autocomplete="off" placeholder="/contact sau https://…" maxlength="600"></label><p>Poți folosi și mailto: sau tel: pentru contact direct.</p><button class="outline" type="button">Elimină linkul</button>',() => {
    const href = view.url(input.value.trim());
    if (!href) return invalid('Introdu o pagină internă sau o adresă HTTPS validă.');
    applyLink(href);
  });
  const input = content.querySelector('input');
  input.value = link || '';
  content.lastElementChild.hidden = !link && !cut(fieldRuns(),a,b).some(p => p.link);
  content.lastElementChild.onclick = () => applyLink(undefined);
}
document.addEventListener('selectionchange', () => {
  const focus = document.activeElement;
  if (focus?.dataset?.field && fieldNode() === focus) remember(focus);
});
canvas.addEventListener('focusin', e => remember(e.target));
canvas.addEventListener('compositionend', e => captureInput(e.target));
canvas.addEventListener('input', e => { if (!e.isComposing) captureInput(e.target); });
canvas.addEventListener('drop', e => e.preventDefault());
canvas.addEventListener('paste', e => {
  e.preventDefault();
  if (!e.target.dataset.field) return;
  remember(e.target);
  const text = e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n');
  if (text) {
    if (selected.field === 'item' && text.includes('\n')) return splitItem(text);
    replaceText(selected.start,selected.end,text);
    refreshText();
  }
});
canvas.addEventListener('beforeinput', e => {
  const actions = { formatBold:'bold', formatItalic:'italic', formatUnderline:'underline', historyUndo:'undo', historyRedo:'redo' };
  if (actions[e.inputType]) {
    e.preventDefault();
    dispatch(actions[e.inputType]);
  } else if (['insertParagraph','insertLineBreak'].includes(e.inputType)) {
    e.preventDefault();
    remember(e.target);
    if (selected.field === 'item' && e.inputType === 'insertParagraph') return splitItem('\n');
    replaceText(selected.start,selected.end,'\n');
    refreshText();
  }
});
document.addEventListener('keydown', e => {
  if (modal.open || busy) return;
  if (!preview && e.altKey && ['ArrowUp','ArrowDown'].includes(e.key)) {
    const direction = e.key === 'ArrowUp' ? 'up' : 'lower';
    const control = elementBar.hidden ? sectionNode()?.querySelector('[data-cmd="'+direction+'"]') :
      elementBar.querySelector('[data-element-action="'+direction+'"]');
    if (control) { e.preventDefault(); control.click(); return; }
  }
  if (e.key === 'Escape' && !e.isComposing) {
    e.preventDefault();
    if (preview || !selectParent()) back();
    return;
  }
  if (preview) return;
  if (e.target.dataset?.field && (e.ctrlKey || e.metaKey || e.key === 'Backspace' || e.key === 'Tab')) remember(e.target);
  if (e.target.matches('[data-field=item]') && handleListKey(e)) return;
  if (e.target.matches('[data-field=cell]') && e.key === 'Tab' && jumpCell(e.shiftKey)) {
    e.preventDefault();
    return;
  }
  if (e.target.matches('[data-pick][role=button]') && ['Enter',' '].includes(e.key)) {
    e.preventDefault();
    chooseNode(e.target);
    return;
  }
  if (!(e.ctrlKey || e.metaKey)) return;
  if (!fieldNode() && !['z','y','s'].includes(e.key.toLowerCase())) return;
  const key = { z:e.shiftKey ? 'redo' : 'undo', y:'redo', b:'bold', i:'italic', u:'underline', k:'link', s:'save' }[e.key.toLowerCase()];
  if (key) { e.preventDefault(); dispatch(key); }
});
$('#tools').addEventListener('mousedown', e => {
  if (e.target.closest('button')) e.preventDefault();
});
