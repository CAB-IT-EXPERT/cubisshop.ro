function settings() {
  const block = current();
  if (block.divider) return editDivider();
  const style = view.stylesFor(block,scope);
  openModal('Opțiuni secțiune', [
    '<div class="stack-row"><span class="space">Stil pentru ' + modes[scope].toLowerCase() + '</span><button type="button" class="light" id="restore">Stil inițial</button></div>',
    '<div class="flex">',
    '<label>Aliniere<select id="alignment"><option value="left">Stânga</option><option value="center">Centru</option><option value="right">Dreapta</option><option value="justify">Justificat</option></select></label>',
    '<label>Iconiță<div class="stack-row"><span id="icon-sample"></span><select id="symbol"></select></div></label></div>',
    '<label><span class="photo-label">Spațiu între rânduri<output id="leading-value"></output></span><input type="range" min="110" max="220" step="5" id="leading"></label>',
    '<div class="flex"><label>Spațiu interior (px)<input type="number" placeholder="Automat" min="0" max="80" id="padding"></label><label>Colțuri (px)<input type="number" placeholder="Automat" min="0" max="60" id="radius"></label></div>',
    '<div class="flex"><label>Fundal<input aria-label="Fundal" type="color" id="fill"></label><button class="outline" type="button" id="no-fill">Implicit</button></div>',
    '<label>Nume CSS opțional<input id="section-name" placeholder="echipa" maxlength="35" spellcheck="false"><span id="section-hint"></span></label>',
    '<div class="flex"><button id="modal-photo" type="button" class="light">Imagine</button><button type="button" class="outline" id="modal-buttons">Butoane</button></div>',
  ].join(''), () => {
    const patch = getPatch();
    if (!patch) return false;
    editBlock(patch);
  });
  const dropdown = $('#symbol');
  iconSelect(dropdown,block.icon);
  dropdown.onchange = () => $('#icon-sample').replaceChildren(view.symbol(dropdown.value));
  dropdown.onchange();
  $('#section-name').value = block.name || '';
  $('#section-name').oninput = e => { $('#section-hint').textContent = e.target.value ? '.bloc-' + e.target.value : 'Litere mici, cifre și cratime. De exemplu, .bloc-echipa'; };
  $('#section-name').oninput({target:$('#section-name')});
  $('#leading').oninput = () => { $('#leading-value').textContent = $('#leading').value + '%'; };
  let background;
  const implicit = selected.i ? '#ffffff' : '#e8f4ff';
  function load(data) {
    $('#alignment').value = data.align;
    $('#leading').value = data.line;
    $('#leading').oninput();
    $('#radius').value = data.radius ?? '';
    $('#padding').value = data.padding ?? '';
    background = data.background || '';
    $('#fill').value = background || implicit;
    syncRanges();
  }
  load(style);
  $('#fill').oninput = e => { background = e.target.value; };
  $('#no-fill').onclick = () => { background = ''; $('#fill').value = implicit; };
  function getPatch() {
    const name = $('#section-name').value.trim();
    if (!/^[a-z0-9-]*$/.test(name)) return invalid('Folosește litere mici fără diacritice, cifre și cratime pentru numele CSS.');
    const length = id => $(id).value === '' ? undefined : Number($(id).value);
    const layout = { align:$('#alignment').value, line:Number($('#leading').value), background,
      padding:length('#padding'), radius:length('#radius') };
    return { ...layoutPatch(layout), name, icon:dropdown.value };
  }
  function proceed(run) {
    for (const input of content.querySelectorAll('input')) if (!input.reportValidity()) return;
    const patch = getPatch();
    if (!patch) return;
    if (Object.keys(patch).some(k => JSON.stringify(block[k] ?? '') !== JSON.stringify(patch[k] ?? ''))) editBlock(patch);
    run();
  }
  $('#modal-photo').onclick = () => proceed(editPicture);
  $('#modal-buttons').onclick = () => proceed(manageButtons);
  $('#restore').onclick = () => load(scope === 'all' ? { align:'left',line:155 } : block);
}
function insert(block, at = page.blocks.length) {
  if (page.blocks.length >= 24) {
    notify('Ai atins limita de 24 de secțiuni.');
    return false;
  }
  const blocks = page.blocks.slice();
  blocks.splice(at,0,block);
  const before = page.merchantIndex ?? page.blocks.length;
  change({ ...page, blocks, merchantIndex:before + (at <= before ? 1 : 0) });
  render();
  active(at);
  reveal();
  return true;
}
function add() {
  if (page.blocks.length >= 24) return notify('Ai atins limita de 24 de secțiuni.');
  choices('Adaugă secțiune', [
    ['Titlu și text','text',() => insert(view.section({ title:view.runs('Titlu nou'), body:view.runs('Scrie aici textul secțiunii.') }))],
    ['Imagine','image',() => editPicture(true)],
    ['Imagine și text','camera',() => editPicture(true,true)],
    ['Tabel','table',() => tableEditor(true)],
    ['Listă','list',() => listEditor(true)],
    ['Despărțitor','rule',() => editDivider(true)],
    ['Text cu iconiță','heart',() => insert(view.section({ title:view.runs('Titlu nou'), body:view.runs('Adaugă o descriere.'), icon:'heart' }))],
    ['Text evidențiat','star',() => insert(view.section({ body:[{ text:'Scrie aici mesajul tău.', size:22, italic:true }], align:'center', background:'#eef6ff' }))],
    ['Buton cu link','link',() => editButton(-1,true)],
  ]);
}
function moveBlock(step) {
  const order = view.sectionOrder(page);
  const key = isMerchant() ? 'merchant' : selected.i;
  const from = order.indexOf(key), to = from + step;
  if (from < 1 || to < 1 || to >= order.length || from === to) return;
  order.splice(to,0,order.splice(from,1)[0]);
  const ids = order.filter(id => id !== 'merchant');
  const blocks = ids.map(i => page.blocks[i]);
  const merchantIndex = page.showMerchant ? order.indexOf('merchant') : page.merchantIndex;
  change({ ...page, blocks, merchantIndex });
  if (!isMerchant()) selected = { ...selected, i:ids.indexOf(key) };
  render();
  reveal();
}
// Pointer drag on desktop. The same move operation is available to touch and keyboard users.
let drag;
function clearDrop() {
  for (const row of $$('.drop-before, .drop-after')) row.classList.remove('drop-before','drop-after');
}
function trackDrop() {
  if (!drag) return;
  const { x, y, from } = drag;
  const hit = document.elementFromPoint(x,y);
  const row = hit?.closest(rowSelector);
  const to = row ? view.sectionOrder(page).indexOf(rowKey(row)) : 0;
  clearDrop();
  if (drag.part) {
    drag.target = null;
    if (row?.matches('.ab-section:not(.ab-separator)') && canvas.contains(row)) {
      const i = rowKey(row);
      const parts = view.contentParts(page.blocks[i]);
      const other = hit.closest('[data-part]');
      const index = parts.findIndex(p=>p.key === other?.dataset.part);
      const rect = (other || row).getBoundingClientRect();
      const after = index >= 0 && i === selected.i && index !== from ? index > from : y > rect.top+rect.height/2;
      let pos = index < 0 ? (after ? parts.length : 0) : index + Number(after);
      if (i === selected.i && pos > from) pos--;
      if (i !== selected.i || pos !== from) {
        drag.target = {i,pos};
        (other || row).classList.add(after ? 'drop-after':'drop-before');
      }
    }
  } else {
    drag.to = to;
    if (to && to !== from) row.classList.add(to < from ? 'drop-before' : 'drop-after');
  }
  const bounds = main.getBoundingClientRect();
  const scroll = y < bounds.top+36 ? -10 : y > bounds.bottom-36 ? 10 : 0;
  if (scroll) {
    main.scrollTop += scroll;
    drag.timer = requestAnimationFrame(trackDrop);
  }
}
canvas.addEventListener('pointerdown', event => {
  const grip = event.target.closest('[data-cmd=drag]');
  if (!grip || event.button !== 0 || drag) return;
  event.preventDefault();
  grip.setPointerCapture(event.pointerId);
  drag = { from:view.sectionOrder(page).indexOf(rowKey(grip.closest(rowSelector))), id:event.pointerId };
});
elementBar.addEventListener('pointerdown', event => {
  const grip = event.target.closest('[data-element-action=drag]');
  if (!grip || event.button !== 0 || drag) return;
  const from = view.contentParts(current()).findIndex(p=>p.key === partNode()?.dataset.part);
  if (from < 0) return;
  event.preventDefault();
  grip.setPointerCapture(event.pointerId);
  drag = { part:true, from, id:event.pointerId };
  elementBar.classList.add('dragging');
});
sheet.addEventListener('pointermove', event => {
  if (!drag || drag.id !== event.pointerId) return;
  cancelAnimationFrame(drag.timer);
  drag.x = event.clientX;
  drag.y = event.clientY;
  trackDrop();
});
function endDrag(event) {
  if (!drag || drag.id !== event.pointerId) return;
  const { from, to, timer, part, target } = drag;
  cancelAnimationFrame(timer);
  drag = undefined;
  clearDrop();
  elementBar.classList.remove('dragging');
  if (part) {
    if (event.type === 'pointerup' && target) movePart(target.i,target.pos);
    return;
  }
  if (event.type === 'pointerup' && to && to !== from) {
    active(view.sectionOrder(page)[from]);
    moveBlock(to-from);
  }
}
for (const name of ['pointerup','pointercancel','lostpointercapture']) sheet.addEventListener(name,endDrag);
function removeBlock() {
  const i = selected.i;
  if (!i) return;
  confirmChange('Ștergi această secțiune?', 'Poți anula ștergerea până la salvarea paginii.', 'Șterge', () => {
    const before = page.merchantIndex ?? page.blocks.length;
    change({ ...page, blocks:page.blocks.filter((_, n) => n !== i), merchantIndex:before - (i < before ? 1 : 0) });
    selected = { i:i-1, field:'section', start:0,end:0 };
    render();
  });
}
function more() {
  const details = isMerchant();
  const actions = [
    ['Conținut','list',navigate],
    ['Dispozitive','desktop',chooseScope],
    ['CSS propriu','code',customCss],
  ];
  if (!details) actions.push(['Secțiune','adjust',settings]);
  if (fieldNode()) actions.push(
    ['Font și stil','type',typography],
    ['Stilurile mele','type',presets],
    ['Link','link',editLink],
    ['Evidențiere','mark',() => pickColor('mark')],
    ['Text tăiat','text',() => toggleStyle('strike')],
    ['Șterge stilul','clear',() => format({},true)],
    ['Selectează tot','text',() => {
      selected = { ...selected,start:0,end:view.plain(fieldRuns()).length };
      restore(fieldNode());
    }],
  );
  if (!details && !current().divider) actions.splice(2,0,
    ['Butoane','cursor',manageButtons], ['Imagine','image',() => editPicture()],
    ['Aliniere','left',() => choices('Aliniere',[
      ['Stânga','left',() => dispatch('left')],['Centru','center',() => dispatch('center')],
      ['Dreapta','right',() => dispatch('right')],['Justificat','justify',() => dispatch('justify')],
    ])],
    ['Listă','list',() => listEditor()], ['Numerotare','ordered',() => listEditor(false,true)],
    ['Tabel','table',() => tableEditor()],
  );
  actions.push(
    ['Secțiune nouă','plus',add],
    ['Ghid rapid','help',guide],
    ['Reîncarcă','reset',reload],
    ['Pagina inițială','undo',() => confirmChange('Revii la pagina inițială?', 'Înlocuiește textele, secțiunile, stilurile și imaginile din editor. Poți anula înainte de salvare.', 'Restabilește', () => {
      change(view.defaults()); render(); main.scrollTop = 0;
    })],
  );
  choices('Mai multe opțiuni',actions);
}
function reload() {
  if (dirty()) return confirmChange('Reîncarci pagina?', 'Vei pierde editările nesalvate de pe acest dispozitiv.', 'Reîncarcă',() => request(false));
  request(false);
}
function dispatch(key) {
  if (key === 'back') return back();
  if (key === 'reload' && !busy) return reload();
  if (key === 'dismiss') return warn('');
  if (busy || !page) return;
  if (key === 'save') return request(true);
  if (key === 'preview') return showPreview(true);
  if (key === 'edit') return showPreview(false);
  if (['phone','desktop'].includes(key)) { device = key; zoom = false; main.scrollTop = 0; render(); return; }
  if (key === 'zoom') { zoom = !zoom; fit(); return; }
  if (preview) return;
  switch (key) {
    case 'undo': return historyStep(undo,redo);
    case 'redo': return historyStep(redo,undo);
    case 'merchantHeading': return editMerchantHeading();
    case 'insertText': return chooseNewText();
    case 'merchant':
      change({ ...page, showMerchant:!page.showMerchant });
      render();
      notify(page.showMerchant ? 'Datele comerciantului sunt vizibile.' : 'Datele comerciantului sunt ascunse.');
      return;
    case 'font': return typography();
    case 'scope': return chooseScope();
    case 'navigate': return navigate();
    case 'guide': return guide();
    case 'sectionTools': return sectionTools();
    case 'formatTools': return formatTools();
    case 'insert': return add();
    case 'presets': return presets();
    case 'css': return customCss();
    case 'buttons': return manageButtons();
    case 'table': return tableEditor();
    case 'list': return listEditor();
    case 'ordered': return listEditor(false,true);
    case 'indent': return indentItem(1);
    case 'outdent': return indentItem(-1);
    case 'sort': return sortList();
    case 'size': return pickSize();
    case 'bold': case 'italic': case 'underline': case 'strike': return toggleStyle(key);
    case 'color': case 'mark': return pickColor(key);
    case 'clear': return format({},true);
    case 'link': return editLink();
    case 'left': case 'center': case 'right': case 'justify': return editBlock(layoutPatch({ align:key }));
    case 'settings': return settings();
    case 'more': return more();
    case 'image': return editPicture();
    case 'add': return add();
    case 'up': return moveBlock(-1);
    case 'lower': return moveBlock(1);
    case 'duplicate': return insert({ ...current(), hidden:false },selected.i+1);
    case 'hide': return editBlock({ hidden:!current().hidden });
    case 'remove': return removeBlock();
  }
}
document.addEventListener('click', event => {
  const target = event.target;
  if (target.closest('a')) event.preventDefault();
  if (modal.open || target.closest('dialog')) return;
  const action = target.closest('[data-cmd]')?.dataset.cmd;
  const row = target.closest(rowSelector);
  if (!preview && row && canvas.contains(row) && !busy) {
    const node = target.closest(selectable);
    if (node?.dataset.field) return remember(node);
    if (!action) {
      chooseNode(node);
      if (event.detail === 2 && node !== row) $('#context-action').click();
      return;
    }
    if (action === 'selectSection') return chooseNode(row);
    if (action === 'image') chooseNode(row.querySelector('.ab-picture'));
    else if (row !== sectionNode()) active(rowKey(row));
  }
  if (action) dispatch(action);
});
status();
request(false);
