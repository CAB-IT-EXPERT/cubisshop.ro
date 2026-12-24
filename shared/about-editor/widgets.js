// Tables use real cells. Every cell, item and label uses the same rich-text
// selection machinery as a heading. Changes in a dialog stay local until Apply.
function selectField(i,field,slot,from = 0,to = from) {
  active(i,field,slot);
  const target = fieldNode();
  if (!target) return reveal();
  selected = { ...selected,start:from,end:to };
  restore(target);
  reveal();
}
function navigate() {
  openModal('Conținutul paginii','<div id="outline" class="stack"></div>');
  const outline = $('#outline');
  function add(text,i,field,icon,slot) {
    const b = button(null,text,icon,true);
    b.className = 'entry';
    b.dataset.kind = field;
    b.setAttribute('aria-pressed',String(i === selected.i && field === selected.field));
    b.onclick = () => {
      modal.close();
      if (field === 'divider') { active(i); reveal(); return editDivider(); }
      selectField(i,field,slot);
    };
    outline.append(b);
  }
  page.blocks.forEach((b,i) => {
    const label = (i+1) + '. ' + (b.hidden ? 'Ascunsă · ' : '');
    if (b.divider) return add(label + 'Despărțitor',i,'divider','rule');
    add(label + (view.plain(b.title).trim().slice(0,55) || 'Titlu secțiune'),i,'title','type');
    if (!b.list) add(i ? 'Paragraf' : 'Subtitlu',i,'body','text');
    if (b.list) add('Listă',i,'item','list','0');
    if (b.table) add('Tabel',i,'cell','table','0-0');
    b.buttons.forEach((item,k) => add(view.plain(item.label) || 'Buton',i,'button','cursor',String(k)));
  });
  if (page.showMerchant) add('Datele comerciantului',0,'merchantTitle','building');
}
function tableEditor(adding = false) {
  const block = current();
  const existing = !adding && block.table;
  const draft = existing ? { ...existing, rows:existing.rows.map(row => row.slice()) } : {
    header:true, stripes:true, borders:true, caption:'', color:'#e8f4ff',
    rows:[[view.runs('Coloana 1'),view.runs('Coloana 2')],[[],[]],[[],[]]],
  };
  let [r,c] = existing && selected.field === 'cell' ? selected.slot.split('-').map(Number) : [0,0];
  const rows = draft.rows;
  openModal(existing ? 'Editează tabelul' : 'Adaugă tabel',[
    '<p>Selectează o celulă pentru a adăuga sau muta rânduri și coloane. Scrie direct în tabel după aplicare.</p>',
    '<div id="table-demo"></div>',
    '<div id="table-controls" class="stack"></div>',
    '<label>Descriere deasupra tabelului<input id="caption-table" maxlength="180" placeholder="Opțional"></label>',
    '<div class="flex"><div class="stack"><label class="tick"><input id="header" type="checkbox">Primul rând ca antet</label><label class="tick"><input id="stripes" type="checkbox">Rânduri alternante</label><label class="tick"><input id="borders" type="checkbox">Borduri</label></div>',
    '<label>Culoare antet<input id="head-color" type="color"></label></div>',
    '<button type="button" class="outline danger" id="remove-table">Elimină tabelul</button>',
  ].join(''),() => {
    if (adding) {
      if (!insert(view.section({ table:draft }))) return false;
    } else editBlock({table:draft});
    modal.close();
    selectField(selected.i,'cell',r+'-'+c);
  },existing ? 'Aplică' : 'Adaugă tabel','table-modal');
  $('#remove-table').hidden = !existing;
  $('#remove-table').onclick = () => {
    modal.close();
    if (!(block.title.length || block.body.length || block.list || block.image || block.buttons.length)) return removeBlock();
    editBlock({table:undefined});
  };
  function draw() {
    const stage = $('#table-demo'), tools = $('#table-controls');
    const grid = view.tableNode(draft,false,scope);
    const old = stage.firstChild;
    const offsets = [old?.scrollLeft || 0, old?.scrollTop || 0];
    stage.replaceChildren(grid);
    grid.scrollTo(...offsets);
    for (const cell of grid.querySelectorAll('.ab-cell')) {
      const row = cell.parentElement.rowIndex, col = cell.cellIndex;
      cell.tabIndex = 0;
      cell.classList.toggle('picked',r===row && c===col);
      cell.onclick = e => { e.preventDefault(); r=row; c=col; draw(); };
      cell.onkeydown = e => { if (e.key === 'Enter') cell.click(); };
    }
    tools.replaceChildren();
    function line(isRow) {
      const pos = isRow ? r : c, n = isRow ? rows.length : rows[0].length;
      const frame = document.createElement('div'), label = document.createElement('span');
      frame.className = 'stack-row';
      label.className = 'space';
      label.textContent = (isRow ? 'Rând ' : 'Coloană ') + (pos+1) + ' / ' + n;
      frame.append(label);
      function action(name, icon, disabled, update) {
        const b = button(null,name,icon);
        b.disabled = disabled;
        b.onclick = () => {
          if (isRow) r = update(rows);
          else for (const row of rows) c = update(row);
          draw();
          gridScroll();
        };
        frame.append(b);
      }
      function gridScroll() { stage.querySelector('.picked')?.scrollIntoView({ block:'nearest',inline:'nearest' }); }
      function move(data,step) { data.splice(pos+step,0,data.splice(pos,1)[0]); return pos+step; }
      action(isRow ? 'Mută rândul în sus':'Mută coloana la stânga','up',pos===0,data => move(data,-1));
      action(isRow ? 'Mută rândul în jos':'Mută coloana la dreapta','lower',pos===n-1,data => move(data,1));
      action(isRow ? 'Adaugă rând':'Adaugă coloană','plus',n >= (isRow ? 30:8),data => {
        data.splice(pos+1,0,isRow ? rows[0].map(()=>[]) : []);
        return pos+1;
      });
      action(isRow ? 'Șterge rând':'Șterge coloană','trash',n===1,data => {
        data.splice(pos,1);
        return Math.min(pos,n-2);
      });
      tools.append(frame);
    }
    line(true);
    line(false);
  }
  for (const key of ['header','stripes','borders']) {
    const input = $('#'+key);
    input.checked = draft[key];
    input.onchange = () => { draft[key] = input.checked; draw(); };
  }
  $('#caption-table').value = draft.caption;
  $('#caption-table').oninput = e => { draft.caption = e.target.value; draw(); };
  $('#head-color').value = draft.color;
  $('#head-color').oninput = e => { draft.color = e.target.value; draw(); };
  draw();
}
function jumpCell(back) {
  const { rows } = current().table;
  const [r,c] = selected.slot.split('-').map(Number);
  const width = rows[0].length, index = r*width+c+(back ? -1 : 1);
  if (index < 0 || index >= width*rows.length) return false;
  selectField(selected.i,'cell',Math.floor(index/width)+'-'+(index%width));
  return true;
}
function editDivider(adding = false) {
  const divider = adding ? { kind:'solid', color:'#cadbf1',size:2,width:100,gap:20 } : { ...current().divider };
  openModal('Despărțitor',[
    '<div id="rule-demo"></div>',
    '<div class="flex"><label>Tip<select id="rule-kind"><option value="solid">Linie continuă</option><option value="dashed">Întreruptă</option><option value="dotted">Punctată</option><option value="double">Dublă</option><option value="space">Spațiu</option></select></label>',
    '<label>Culoare<input type="color" id="rule-color"></label></div>',
    '<div class="stack" id="rule-ranges"></div>',
  ].join(''),() => {
    if (adding) return insert(view.section({ divider }));
    editBlock({ divider });
  }, adding ? 'Adaugă' : 'Aplică');
  function draw() {
    $('#rule-demo').replaceChildren(view.dividerNode(divider));
    for (const k of ['color','size','width']) $('#rule-'+k).disabled = divider.kind === 'space';
  }
  for (const [k,name,min,max,unit] of [['size','Grosime',1,12,' px'],['width','Lățime',10,100,'%'],['gap','Spațiu sus și jos',2,100,' px']]) {
    const label = document.createElement('label');
    label.innerHTML = '<span class="photo-label">' + name + '<output></output></span><input type="range" id="rule-' + k + '">';
    const input = label.lastElementChild;
    input.min=min;
    input.max=max;
    $('#rule-ranges').append(label);
    label.querySelector('output').textContent = divider[k]+unit;
    input.oninput = () => {
      divider[k]=Number(input.value);
      label.querySelector('output').textContent=divider[k]+unit;
      draw();
    };
  }
  for (const k of Object.keys(divider)) {
    const input = $('#rule-'+k);
    input.value=divider[k];
    if (!input.oninput) input.oninput = () => { divider[k] = input.value; draw(); };
  }
  draw();
}

function updateList(items,slot=0,offset=0,kind=current().list.kind) {
  if (items.length > 100) return notify('O listă poate avea cel mult 100 de elemente.');
  editBlock({ body:[], list:{ kind,items } });
  selectField(selected.i,'item',String(slot),offset);
}
function listEditor(adding = false, ordered = false) {
  const block = current();
  const existing = !adding && block.list;
  const slot = selected.field === 'item' ? Number(selected.slot) : 0;
  const styles = { disc:'•  Puncte',circle:'○  Cercuri',square:'▪  Pătrate',check:'✓  Bife',decimal:'1.  Numere','lower-alpha':'a.  Litere','upper-roman':'I.  Cifre romane' };
  const entries = Object.entries(styles).filter(([k]) => !ordered || ['lower-alpha','decimal','upper-roman'].includes(k))
    .map(([kind,label]) => [label,null,() => {
      if (adding) {
        const items = ['Primul element','Al doilea element','Al treilea element'].map(text => ({text:view.runs(text),indent:0}));
        if (insert(view.section({list:{kind,items}}))) selectField(selected.i,'item','0',0,view.plain(items[0].text).length);
        return;
      }
      if (existing) return updateList(existing.items,slot,0,kind);
      let offset = 0;
      const items = view.plain(block.body).split('\n').map(line => {
        const text = cut(block.body,offset,offset+line.length);
        offset += line.length+1;
        return { text,indent:0 };
      });
      updateList(items,0,0,kind);
    }]);
  if (existing) entries.push(
    ['Adaugă element','plus',() => {
      const items = existing.items.slice();
      items.splice(slot+1,0,{text:[],indent:0});
      updateList(items,slot+1);
    }],
    ['Indentare','indent',() => indentItem(1)],['Reducere indentare','outdent',() => indentItem(-1)],
    ['Sortare','sort',sortList],
    ['Șterge elementul','trash',() => {
      if (existing.items.length === 1) return editBlock({ list:undefined,body:[] });
      updateList(existing.items.filter((_,k)=> k !== slot), Math.max(0,slot-1));
    }],
    ['Transformă în text','text',() => {
      const parts = existing.items.flatMap((entry,k) => [...(k ? view.runs('\n') : []),...entry.text]);
      editBlock({ list:undefined,body:merge(parts) });
      selectField(selected.i,'body');
    }],
  );
  choices(adding ? 'Adaugă listă' : existing ? 'Opțiuni listă' : 'Transformă paragraful în listă', entries);
}
function sortList() {
  const list = current().list;
  if (!list) return;
  const ordered = direction => {
    const groups = [];
    for (const item of list.items) {
      if (!groups.length || !item.indent) groups.push([]);
      groups.at(-1).push(item);
    }
    const compare = new Intl.Collator('ro',{numeric:true,sensitivity:'base'}).compare;
    groups.sort((a,b) => direction * compare(view.plain(a[0].text),view.plain(b[0].text)));
    updateList(groups.flat());
  };
  choices('Sortare listă',[['A la Z','sort',()=>ordered(1)],['Z la A','sort',()=>ordered(-1)]]);
}
function indentItem(delta) {
  const list = current().list;
  if (!list) return;
  const items = list.items.slice(), slot = selected.field === 'item' ? Number(selected.slot) : 0;
  items[slot] = { ...items[slot],indent:Math.min(4,Math.max(0,items[slot].indent+delta)) };
  updateList(items,slot,selected.start);
}
function splitItem(input) {
  const items = current().list.items.slice(), slot = Number(selected.slot);
  const { text,indent } = items[slot];
  const lines = input.split('\n');
  const before = cut(text,0,selected.start), after = cut(text,selected.end,Infinity);
  const entries = lines.map((line,k) => ({
    indent,text:merge([...(k === 0 ? before : []), { ...styleAt(selected.start),text:line },...(k === lines.length-1 ? after : [])]),
  }));
  items.splice(slot,1,...entries);
  updateList(items,slot+entries.length-1,lines.at(-1).length);
}
function handleListKey(e) {
  if (e.key === 'Tab') {
    e.preventDefault();
    indentItem(e.shiftKey ? -1 : 1);
    return true;
  }
  if (e.key !== 'Backspace' || selected.start || selected.end) return false;
  const items = current().list.items.slice(), slot = Number(selected.slot);
  if (!slot && !items[0].indent) return false;
  e.preventDefault();
  if (items[slot].indent) indentItem(-1);
  else {
    const prev = items[slot-1];
    items[slot-1] = { ...prev,text:merge([...prev.text,...items[slot].text]) };
    items.splice(slot,1);
    updateList(items,slot-1,view.plain(prev.text).length);
  }
  return true;
}
