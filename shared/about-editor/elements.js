// The toolbar is a sibling of the canvas, never part of editable text or a table.
// Each operation uses immutable part data so undo restores the exact selection.
const elementBar = $('#element-actions');
const partNode = () => selectedNode()?.closest('[data-part]');
const textKind = kind => kind === 'title' || kind === 'body';
function positionElementBar() {
  if (preview || elementBar.hidden || !page) return;
  const node = selectedNode();
  if (!node) return;
  const rect = node.getBoundingClientRect(), paper = sheet.getBoundingClientRect();
  const bounds = main.getBoundingClientRect();
  const width = elementBar.offsetWidth, height = elementBar.offsetHeight;
  const maxX = paper.width-width-4;
  let x = Math.max(4,Math.min(maxX,rect.right-paper.left-width));
  let y = rect.top-paper.top-height-8;
  const canBelow = rect.bottom+height+8 < bounds.bottom;
  if (canBelow && (y+paper.top < bounds.top || (node.previousElementSibling && !node.nextElementSibling && node.matches('.ab-title')))) {
    y = rect.bottom-paper.top+8;
  }
  const tag = sectionNode().querySelector('.ab-tag').getBoundingClientRect();
  if (y+paper.top < tag.bottom+4 && y+paper.top+height > tag.top-4 && x+paper.left < tag.right+6) {
    if (tag.right-paper.left+6 <= maxX) x = tag.right-paper.left+6;
    else y = tag.top-paper.top-height-4;
  }
  elementBar.style.left = x+'px';
  elementBar.style.top = y+'px';
  elementBar.style.visibility = rect.bottom <= bounds.top || rect.top >= bounds.bottom || y+paper.top+height <= bounds.top ? 'hidden' : 'visible';
}
new ResizeObserver(positionElementBar).observe(canvas);
main.addEventListener('scroll',positionElementBar,{passive:true,capture:true});
elementBar.addEventListener('mousedown',event=>event.preventDefault());

function writeParts(block,parts) {
  const next = { ...block, title:[], body:[], icon:'', image:null, buttons:[], order:[], hiddenParts:[], extraText:[] };
  delete next.list;
  delete next.table;
  for (const [pos,part] of parts.entries()) {
    const { kind, value, hidden } = part;
    let key = kind;
    if (textKind(kind) && (next[kind].length || (kind === 'body' && parts.some(p=>p.kind === 'list')))) {
      key = 'text'+next.extraText.length;
      next.extraText.push({kind,runs:value});
    } else if (kind === 'image') {
      const leading = ['left','top'].includes(value.position);
      if (pos === 0 && !leading && parts.length > 1) next.image = { ...value,position:'top' };
      else if (pos && pos === parts.length-1 && leading) next.image = { ...value,position:'bottom' };
      else next.image = value;
    } else next[kind] = value;
    next.order.push(key);
    if (hidden) next.hiddenParts.push(key);
  }
  if (!next.title.length) next.noTitle = true;
  else delete next.noTitle;
  return next;
}
function partSelection(i,block,pos) {
  const part = view.contentParts(block)[pos];
  const field = !part ? 'section' : part.kind === 'buttons' ? 'cta' : part.kind;
  const slot = field === 'cta' ? '0' : part?.key.startsWith('text') ? part.key : undefined;
  return {i,field,slot,start:0,end:0};
}
function saveParts(parts,pos,focusText=false) {
  const blocks = page.blocks.slice(), i = selected.i;
  blocks[i] = writeParts(blocks[i],parts);
  change({...page,blocks});
  selected = partSelection(i,blocks[i],pos);
  render();
  if (focusText) selectField(i,selected.field,selected.slot,0,view.plain(fieldRuns()).length);
  else reveal();
}
function chooseNewText() {
  choices('Adaugă text în secțiune',[
    ['Titlu','heading2',()=>addTextPart('title'),'Un titlu pe care îl poți muta separat.'],
    ['Paragraf','text',()=>addTextPart('body'),'O zonă nouă de text în această secțiune.'],
  ]);
}
function addTextPart(kind) {
  const parts = view.contentParts(current());
  if (parts.length >= 30) return notify('Ai atins limita de 30 de elemente în această secțiune.');
  const currentPos = parts.findIndex(p=>p.key === partNode()?.dataset.part);
  const pos = kind === 'title' && !current().title.length ?
    parts.filter(p=>p.kind === 'icon' || p.kind === 'image' && ['left','top'].includes(p.value.position)).length :
    currentPos >= 0 ? currentPos+1 : parts.length;
  parts.splice(pos,0,{kind,value:view.runs(kind === 'title' ? 'Titlu nou' : 'Scrie aici textul.')});
  saveParts(parts,pos,true);
}
function editMerchantHeading() {
  if (page.noMerchantTitle) {
    change({...page,noMerchantTitle:false,merchantTitle:view.runs('Datele comerciantului')});
    render();
  }
  selectField(0,'merchantTitle');
}
function movePart(to,position) {
  const from = selected.i;
  const parts = view.contentParts(current());
  const index = parts.findIndex(p=>p.key === partNode()?.dataset.part);
  if (index < 0 || !page.blocks[to] || page.blocks[to].divider) return;
  const [part] = parts.splice(index,1);
  if (to === from) {
    if (index === position || position < 0 || position > parts.length) return;
    parts.splice(position,0,part);
    return saveParts(parts,position);
  }
  const target = view.contentParts(page.blocks[to]);
  if (target.length >= 30) return notify('Secțiunea aleasă are deja 30 de elemente.');
  if (!textKind(part.kind) && target.some(p=>p.kind === part.kind)) return notify('Există deja un element de acest tip în secțiunea aleasă.');
  target.splice(position,0,part);
  const blocks = page.blocks.slice();
  blocks[from] = writeParts(blocks[from],parts);
  blocks[to] = writeParts(blocks[to],target);
  change({...page,blocks});
  selected = partSelection(to,blocks[to],position);
  render();
  reveal();
}
function chooseDestination() {
  const entries = [];
  for (const [i,block] of page.blocks.entries()) {
    if (i === selected.i || block.divider) continue;
    const label = (i ? 'Secțiunea '+(i+1) : 'Copertă') + ' · ' + (view.plain(block.title).slice(0,40) || 'Fără titlu');
    const end = view.contentParts(block).length;
    entries.push([label,'layers',()=>choices('Poziția elementului',[
      ['La început','up',()=>movePart(i,0)],['La final','lower',()=>movePart(i,end)],
    ])]);
  }
  if (!entries.length) return notify('Adaugă încă o secțiune pentru a muta elementul în ea.');
  choices('Mută în altă secțiune',entries);
}
function removePart(parts,index) {
  parts.splice(index,1);
  saveParts(parts,-1);
}
function updateElementBar() {
  const node = selectedNode();
  elementBar.replaceChildren();
  elementBar.hidden = !node || node === sectionNode() || preview;
  if (elementBar.hidden) return;
  const { field,slot,i } = selected;
  const [glyph,label] = nodeInfo(node);
  const parent = button(null,'Selectează elementul părinte','layers');
  parent.onclick = selectParent;
  parent.className = 'element-parent';
  elementBar.append(parent);
  const parts = view.contentParts(current());
  const index = parts.findIndex(p=>p.key === partNode()?.dataset.part);
  const part = parts[index];
  const tool = (id,name,icon,run,disabled=false) => {
    const b = button(null,name,icon);
    b.dataset.elementAction = id;
    b.disabled = disabled;
    b.onclick = run;
    elementBar.append(b);
    return b;
  };
  const edit = tool('edit','Editează · '+label,glyph,()=>{
    if (textKind(field) || field === 'merchantTitle') typography();
    else $('#context-action').click();
  });
  const caption = document.createElement('span');
  caption.textContent = field === 'cell' ? 'Celulă' : label;
  edit.append(caption,view.symbol('edit'));
  function arrows(at,count,run) {
    tool('up','Mută mai sus · Alt+↑','up',()=>run(at-1),at <= 0);
    tool('lower','Mută mai jos · Alt+↓','lower',()=>run(at+1),at >= count-1);
  }
  function remove(run,name = 'Ștergi elementul') {
    const action = name.replace(/^Ștergi /,'Șterge ').replace(/^Golești /,'Golește ');
    tool('remove',action,'trash',()=>confirmChange(name+'?',label+'. Poți anula cu Ctrl+Z înainte de salvare.','Șterge',run)).className='danger';
  }
  if (field === 'merchantTitle') {
    const flip = ()=>{ change({...page,merchantTitleAfter:!page.merchantTitleAfter}); render(); reveal(); };
    arrows(page.merchantTitleAfter ? 1 : 0,2,flip);
    remove(()=>{ change({...page,merchantTitle:[],noMerchantTitle:true}); selected={i:0,field:'merchant',start:0,end:0}; render(); },'Ștergi titlul comerciantului');
  } else if (field === 'merchantData') {
    tool('hide','Ascunde datele comerciantului','hide',()=>dispatch('merchant'));
  } else if (field === 'divider') {
    const order = view.sectionOrder(page);
    arrows(order.indexOf(i)-1,order.length-1,pos=>moveBlock(pos+1-order.indexOf(i)));
    tool('duplicate','Duplică despărțitorul','copy',()=>dispatch('duplicate'));
    tool('remove','Șterge despărțitorul','trash',removeBlock).className='danger';
  } else if (field === 'cell') {
    tool('table','Selectează tabelul','table',selectParent);
    remove(()=>{ setField([]); selected={...selected,start:0,end:0}; refreshText(); },'Golești celula');
  } else if (field === 'item') {
    const items = current().list.items.slice(), k=Number(slot);
    arrows(k,items.length,pos=>{items.splice(pos,0,items.splice(k,1)[0]);updateList(items,pos);});
    tool('duplicate','Duplică elementul','copy',()=>{items.splice(k+1,0,items[k]);updateList(items,k+1);},items.length>=100);
    remove(()=>{items.splice(k,1);if (items.length) updateList(items,Math.min(k,items.length-1));else removePart(parts,index);});
  } else if (field === 'caption' || field === 'tableCaption') {
    remove(()=>editBlock({[part.kind]:{...part.value,caption:''}}),'Ștergi descrierea');
  } else if (field === 'buttonIcon') {
    remove(()=>editBlock({buttons:current().buttons.map((b,k)=>k===Number(slot)?{...b,icon:''}:b)}),'Ștergi iconița');
  } else if (field === 'button' || field === 'cta') {
    const items = current().buttons.slice(), k=Number(slot);
    const apply = pos=>{ editBlock({buttons:items}); active(i,'cta',String(pos)); reveal(); };
    if (items.length === 1) arrows(index,parts.length,pos=>movePart(i,pos));
    else arrows(k,items.length,pos=>{items.splice(pos,0,items.splice(k,1)[0]);apply(pos);});
    tool('duplicate','Duplică butonul','copy',()=>{items.splice(k+1,0,items[k]);apply(k+1);},items.length>=8);
    tool('hide',items[k].hidden ? 'Arată butonul' : 'Ascunde butonul',items[k].hidden ? 'eye':'hide',()=>{
      items[k]={...items[k],hidden:!items[k].hidden};apply(k);
    });
    remove(()=>{items.splice(k,1);if(items.length)apply(Math.min(k,items.length-1));else removePart(parts,index);},'Ștergi butonul');
  } else if (part) {
    const grip=tool('drag','Trage pentru a muta elementul','grip',()=>{});
    grip.tabIndex=-1;
    arrows(index,parts.length,pos=>movePart(i,pos));
    tool('move','Mută în altă secțiune','arrow',chooseDestination);
    if (textKind(part.kind)) {
      tool('duplicate','Duplică elementul','copy',()=>{
        parts.splice(index+1,0,{...part,hidden:false});
        saveParts(parts,index+1);
      },parts.length>=30);
    }
    tool('hide',part.hidden ? 'Arată elementul' : 'Ascunde elementul',part.hidden?'eye':'hide',()=>{
      parts[index]={...part,hidden:!part.hidden};saveParts(parts,index);
    });
    remove(()=>removePart(parts,index),field==='title' ? 'Ștergi titlul' : 'Ștergi elementul');
  }
  positionElementBar();
}
