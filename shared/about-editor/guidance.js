const insertionTips = {
  'Titlu și text':'Scrie povestea magazinului sau un anunț.',
  'Imagine':'Adaugă o fotografie și o legendă.',
  'Imagine și text':'Pune o descriere lângă fotografie.',
  'Tabel':'Compară opțiuni pe rânduri și coloane.',
  'Listă':'Enumeră avantaje sau pași de urmat.',
  'Despărțitor':'Separă secțiunile cu o linie sau un spațiu.',
  'Text cu iconiță':'Prezintă un serviciu cu un simbol.',
  'Text evidențiat':'Scoate în evidență o idee sau un citat.',
  'Buton cu link':'Trimite clienții în magazin sau la contact.',
};
function dialogGlyph(title) {
  const hint = [
    [/css/i,'code'],[/font|stiluri|dimensiune|mărime/i,'type'],[/culoare|eviden/i,'swatch'],
    [/buton/i,'cursor'],[/imagine/i,'image'],[/tabel/i,'table'],[/despărțitor/i,'rule'],
    [/ghid/i,'help'],[/link/i,'link'],[/șterg/i,'trash'],[/listă|sortare/i,'list'],
    [/conținut/i,'layers'],[/dispozitive/i,'desktop'],[/adaugă secțiune/i,'plus'],[/aliniere/i,'left'],
  ];
  return hint.find(([match])=>match.test(title))?.[1] || 'adjust';
}
function describeButton(node,label,hint) {
  const words=document.createElement('span'), small=document.createElement('small');
  small.textContent = hint;
  words.append(label,small);
  node.append(words);
}
function decorateDialog() {
  const icons = {
    'modal-photo':'image','modal-buttons':'cursor','restore':'reset','no-fill':'reset','reset-font':'reset',
    'crop-reset':'reset',cover:'image','delete-photo':'trash','remove-table':'trash',example:'code',
  };
  for (const [id,glyph] of Object.entries(icons)) {
    const b=content.querySelector('#'+id);
    if (b) b.prepend(view.symbol(glyph));
  }
  hideHint();
}
// Sliders can change by keyboard, numeric input, reset buttons or dragging a photo.
function syncRanges() {
  const icons = {
    'crop-width':'width','crop-zoom':'zoom','crop-x':'horizontal','crop-y':'vertical',
    leading:'vertical', tracking:'spacing', round:'radius',
    'rule-size':'rule','rule-width':'width','rule-gap':'vertical',
  };
  for (const input of content.querySelectorAll('input[type=range]')) {
    const min = Number(input.min);
    const value = (input.valueAsNumber - min) / (Number(input.max) - min);
    input.style.setProperty('--progress', (value * 100) + '%');
    const label = input.parentElement.querySelector('.photo-label');
    if (label && icons[input.id] && !label.querySelector('svg')) label.prepend(view.symbol(icons[input.id]));
    const text = label?.querySelector('output')?.textContent;
    if (text) input.setAttribute('aria-valuetext',text);
  }
}
content.addEventListener('input',syncRanges);
function updateInspector(block,field) {
  const details = isMerchant();
  const editing = selected.field;
  const length = selected.end - selected.start;
  const link = field?.querySelector('.current-link');
  const header = link ? ['link','Link în text'] : nodeInfo(selectedNode());
  const title = $('#selection-title');
  title.textContent = ['section','merchant'].includes(editing) ? sectionNode().querySelector('h1,h2')?.textContent.trim() || '' : '';
  title.hidden = !title.textContent;
  const hint = link ? 'Poți modifica destinația linkului sau scrie direct în textul evidențiat.' : {
    section:block.divider ? 'Alege linia pentru a regla grosimea și spațiile din jur.' :
      'Ai selectat întreaga secțiune. Alege un element de mai jos pentru a-l edita separat.',
    title:'Scrie direct în titlu. Folosește săgețile sau trage de puncte pentru a muta doar titlul. Coșul șterge doar acest titlu.',
    body:'Scrie direct în text. Selectează câteva cuvinte și apasă pe lanț pentru a adăuga un link.',
    list:'Alege marcatorii sau numerotarea listei. Apasă pe un rând pentru a-i modifica textul.',
    item:'Enter adaugă un element. Tab îl mută spre dreapta. Poți sorta lista alfabetic.',
    table:'Modifică aspectul tabelului sau alege o celulă pentru a-i edita conținutul.',
    tableCaption:'Schimbă descrierea afișată deasupra tabelului.',
    cell:'Scrie în celulă sau folosește Tab pentru următoarea. Din „Editează tabelul” poți muta, adăuga sau șterge rânduri.',
    button:'Scrie direct pe buton. Poți alege separat destinația, culoarea și iconița.',
    cta:'Schimbă destinația, culoarea și pictograma. Apasă pe text pentru a-l formata.',
    buttonIcon:'Schimbă iconița și poziția ei față de textul butonului.',
    image:'Poți înlocui fotografia, regla dimensiunea și schimba încadrarea.',
    caption:'Modifică textul afișat sub fotografie din setările imaginii.',
    icon:'Schimbă simbolul afișat în această secțiune.',
    divider:'Alege o linie continuă, punctată, întreruptă, dublă sau lasă spațiu între secțiuni.',
    merchant:'Poți muta secțiunea cu săgețile sau prin tragere. Informațiile se actualizează din Datele firmei.',
    merchantData:'Aceste informații provin din Datele firmei. Poți schimba aici titlul și poziția secțiunii.',
    merchantTitle:'Schimbă titlul afișat lângă datele firmei. Comutatorul ascunde întreaga secțiune.',
  }[editing];
  const editLine = ['rule','Editează linia',()=>editDivider()];
  const next = link ? ['link','Editează linkul',editLink] : {
    section:block.divider ? editLine : ['adjust','Aspectul secțiunii',settings],
    icon:['star','Schimbă iconița',()=>{settings(); $('#symbol').focus();}],
    divider:editLine,
    image:['image','Editează imaginea',()=>editPicture()],
    caption:['edit','Editează legenda',()=>{editPicture(); $('#caption').focus();}],
    merchant:['edit',page.noMerchantTitle ? 'Adaugă titlu' : 'Editează titlul',editMerchantHeading],
    merchantData:['layers','Selectează secțiunea',selectParent],
    buttonIcon:['star','Schimbă iconița',()=>{editButton(Number(selected.slot)); $('#action-icon').focus();}],
    tableCaption:['edit','Editează titlul',()=>{tableEditor(); $('#caption-table').focus();}],
  }[editing] || (
    ['cta','button'].includes(editing) ? ['cursor','Editează butonul',()=>editButton(Number(selected.slot))] :
    ['cell','table'].includes(editing) ? ['table','Editează tabelul',()=>tableEditor()] :
    ['item','list'].includes(editing) ? ['list','Opțiuni listă',()=>listEditor()] :
    length ? ['type','Formatează selecția',typography] :
    ['select','Selectează tot textul',()=>selectField(selected.i,selected.field,selected.slot,0,view.plain(fieldRuns()).length)]);
  const glyph = $('#focus-glyph'), cta = $('#context-action');
  if (glyph.dataset.icon !== header[0]) {
    glyph.dataset.icon=header[0];
    glyph.replaceChildren(view.symbol(header[0]));
  }
  $('#editing-field').textContent=header[1];
  $('#editing-hint').textContent=length ?
    (length === 1 ? 'Ai selectat un caracter.' : 'Ai selectat ' + length + ' caractere.') + ' Schimbările de stil se vor aplica doar selecției.' : hint;
  if (cta.textContent !== next[1]) cta.replaceChildren(view.symbol(next[0]),next[1]);
  cta.onclick=next[2];
  if (!field) objectTools(next);
  $('#local-actions').hidden=details || !!block.divider;
  $('#inspector [data-cmd=presets]').hidden=!field;
  $('#dock [data-cmd=sectionTools]').disabled=details && !!field;
  $('#dock [data-cmd=formatTools]').disabled=!field;
  $('#dock [data-cmd=sectionTools]').lastChild.textContent = ({cell:'Tabel',item:'Listă',button:'Buton',divider:'Linie'})[editing] || 'Secțiune';
  $('#inspector [data-cmd=buttons] small').textContent=block.buttons.length ? block.buttons.length + (block.buttons.length===1 ? ' buton · Text și acțiune' : ' butoane · Ordine și acțiuni') : 'Adaugă un buton cu o acțiune';
  $('#inspector [data-cmd=table] small').textContent=block.table ? 'Modifică rândurile și coloanele' : 'Adaugă un tabel în secțiune';
  $('#inspector [data-cmd=list] small').textContent=block.list ? 'Marcatori, numerotare, sortare' : 'Transformă paragraful în listă';
}
function objectTools([icon,label,action]) {
  const toolbar = $('#object-tools');
  const primary = button(null,label,icon,true);
  primary.className = 'light';
  primary.onclick = action;
  toolbar.replaceChildren(primary);
  const row = sectionNode();
  if (selectedNode() !== row && action !== selectParent) {
    const parent = button(null,'Selectează secțiunea','layers',true);
    parent.onclick = () => chooseNode(row,true);
    toolbar.append(parent);
  } else if (selectedNode() === row) {
    for (const [key,label,icon] of [['up','Mai sus','up'],['lower','Mai jos','lower'],['duplicate','Duplică','copy'],
      ['hide',current().hidden ? 'Arată' : 'Ascunde',current().hidden ? 'eye' : 'hide'],['remove','Șterge','trash']]) {
      const tool = row.querySelector('[data-cmd="' + key + '"]');
      if (!tool) continue;
      const b = button(null,label,icon,true);
      if (key === 'remove') b.className = 'danger';
      b.title = tool.getAttribute('aria-label');
      b.disabled = tool.disabled;
      b.onclick = () => dispatch(key);
      toolbar.append(b);
    }
  }
  const moreButton = button('more','Mai multe opțiuni','more');
  toolbar.append(moreButton);
}
function sectionTools() {
  if (!fieldNode()) return $('#context-action').click();
  if (current().divider) return editDivider();
  if (selected.field === 'item') return listEditor();
  if (selected.field === 'cell') return tableEditor();
  if (selected.field === 'button') return editButton(Number(selected.slot));
  choices('Editează secțiunea',[
    ['Adaugă text','plus',chooseNewText,'Titlu sau paragraf în această secțiune'],
    ['Aspect și iconiță','adjust',settings,'Aliniere, fundal și spațiere'],
    ['Imagine','image',editPicture,'Schimbă poza și încadrarea'],
    ['Butoane','cursor',manageButtons,'Adaugă acțiuni și destinații'],
    ['Tabel','table',tableEditor,'Editează rânduri și coloane'],
    ['Listă','list',listEditor,'Numerotare, marcatori și sortare'],
    ['CSS propriu','code',customCss,'Stiluri în conținutul paginii'],
  ]);
}
function formatTools() {
  choices('Stiluri de text',[
    ['Font','type',typography,'Familie, grosime și spațiere'],
    ['Dimensiune','text',pickSize,'În pixeli sau automat'],
    ['Culoare','swatch',()=>pickColor('color'),'Paletă sau cod HEX'],
    ['Evidențiere','mark',()=>pickColor('mark'),'Culoare în spatele textului'],
    ['Stilurile mele','layers',presets,'Salvează sau aplică un stil'],
    ['Dispozitive','desktop',chooseScope,'Mobil, desktop sau ambele'],
    ['Șterge stilul','clear',()=>format({},true),'Păstrează textul și linkurile'],
    ['CSS propriu','code',customCss,'Stiluri pentru Despre noi'],
  ]);
}
function guide() {
  const steps = [
    ['layers','Selectează secțiuni și elemente','Apasă pe marginea secțiunii sau pe eticheta ei. Un clic pe un element îl selectează. Apasă Esc pentru a urca un nivel. Poți muta secțiunile și sub datele comerciantului.'],
    ['grip','Mută un titlu sau un paragraf','Trage mânerul cu puncte de lângă text sau apasă Alt și săgeata în sus ori în jos. Săgeata spre dreapta îl mută în altă secțiune. Folosește Adaugă text pentru a insera un alt titlu sau paragraf.'],
    ['edit','Scrie direct în pagină','Apasă pe un titlu, subtitlu, paragraf sau buton și scrie. Din Cuprins poți ajunge direct la orice element.'],
    ['type','Alege cât text modifici','Selectează o literă sau un cuvânt. Fără selecție, stilul se aplică întregului câmp. În Stilurile mele poți salva formatarea.'],
    ['plus','Adaugă conținut','Folosește Adaugă pentru o secțiune nouă. Săgețile o mută, ochiul o ascunde, iar cele două pătrate o duplică.'],
    ['image','Încadrează fotografia','Dă dublu clic pe fotografie și alege Schimbă poza. Reglează zoomul, apoi trage imaginea pentru a alege zona vizibilă.'],
    ['cursor','Alege o acțiune','Din Butoane poți alege o pagină, un link, telefonul, adresa de e-mail sau WhatsApp. Pentru un link în text, selectează cuvintele și apasă pe lanț.'],
    ['phone','Pregătește varianta mobilă','Alege Mobil înainte de formatare. Stilul specific are prioritate față de cel comun. Textul și acțiunile rămân comune.'],
    ['eye','Verifică și salvează','În Previzualizare poți vedea ambele formate. Modificările sunt trimise magazinului când apeși Salvează. Până atunci, săgeata spre stânga anulează ultimul pas.'],
    ['help','Scurtături și indicii','Ține apăsat pe o iconiță pentru explicație. Pe calculator folosește Ctrl sau ⌘ cu B, I, U pentru text, K pentru link, Z pentru anulare și S pentru salvare.'],
  ];
  openModal('Ghid rapid','<div class="stack" id="help-steps"></div>');
  for (const [icon,title,description] of steps) {
    const row=document.createElement('div');
    row.className='explanation';
    row.append(view.symbol(icon));
    describeButton(row,title,description);
    $('#help-steps').append(row);
  }
}

const tips = {
  bold:'Îngroașă textul · Ctrl+B',italic:'Înclină textul · Ctrl+I',underline:'Subliniază textul · Ctrl+U',strike:'Taie textul cu o linie',
  color:'Schimbă culoarea literelor',mark:'Colorează fundalul textului',font:'Alege fontul, grosimea și spațierea',size:'Schimbă dimensiunea literelor',
  link:'Adaugă sau modifică un link · Ctrl+K',clear:'Șterge formatarea și păstrează linkurile',merchant:'Arată sau ascunde datele firmei pe pagină',
  guide:'Învață comenzile editorului',preview:'Verifică pagina pe mobil și desktop',scope:'Alege dispozitivele pentru stilurile aplicate',
  selectSection:'Selectează întreaga secțiune', merchantHeading:'Modifică titlul afișat lângă datele firmei',
  settings:'Schimbă fundalul, iconița și spațierea',navigate:'Mergi direct la titlu, subtitlu, buton sau alt element',
  list:'Alege marcatorii sau schimbă lista',ordered:'Numerotează elementele listei',sort:'Ordonează lista alfabetic',
  outdent:'Mută elementul spre stânga',indent:'Mută elementul spre dreapta',more:'Toate opțiunile de editare',
  save:'Salvează modificările în magazin · Ctrl+S',undo:'Anulează ultimul pas · Ctrl+Z',redo:'Refă pasul anulat · Ctrl+Y',
  image:'Încarcă sau modifică fotografia',insert:'Adaugă o secțiune la final',add:'Adaugă o secțiune la final',
  buttons:'Schimbă textul, acțiunea și iconița butoanelor',table:'Adaugă sau modifică un tabel',
};
let tipTimer, heldButton;
function hideHint() {
  clearTimeout(tipTimer);
  $('#hint').hidden=true;
}
function showHint(b) {
  const hint=$('#hint');
  if (!page || modal.open || !b.isConnected) return;
  const text = current()?.divider && b.dataset.cmd === 'settings' ? 'Schimbă stilul despărțitorului' :
    tips[b.dataset.cmd] || b.getAttribute('aria-label') || b.textContent;
  if (!text) return;
  const bounds=b.getBoundingClientRect();
  hint.textContent=heldButton ? text.split(' · Ctrl+')[0] : text;
  hint.hidden=false;
  hint.style.left=Math.max(8,Math.min(innerWidth-hint.offsetWidth-8,bounds.left+(bounds.width-hint.offsetWidth)/2))+'px';
  const below = bounds.bottom + 8;
  hint.style.top=(below+hint.offsetHeight < innerHeight ? below : bounds.top-hint.offsetHeight-8)+'px';
}
document.addEventListener('pointerover',e=>{
  const b=e.target.closest('button[data-cmd]');
  if (!b || b.contains(e.relatedTarget) || e.pointerType!=='mouse') return;
  hideHint();
  tipTimer=setTimeout(()=>showHint(b),550);
});
document.addEventListener('pointerout',e=>{
  const b=e.target.closest('button');
  if (b && !b.contains(e.relatedTarget) && e.pointerType==='mouse') hideHint();
});
document.addEventListener('pointerdown',e=>{
  hideHint();
  heldButton=undefined;
  const b=e.target.closest('button[data-cmd]');
  if (e.pointerType!=='touch' || !b) return;
  tipTimer=setTimeout(()=>{ heldButton=b; showHint(b); },520);
},true);
document.addEventListener('pointerup',()=>{ clearTimeout(tipTimer); if (heldButton) tipTimer=setTimeout(hideHint,2100); },true);
document.addEventListener('click',e=>{
  if (heldButton && heldButton.contains(e.target)) {
    e.preventDefault();
    e.stopPropagation();
    heldButton=undefined;
  }
},true);
document.addEventListener('pointercancel',hideHint);
document.addEventListener('scroll',hideHint,true);
document.addEventListener('keydown',hideHint);
$('#inspector').addEventListener('mousedown',e=>{ if (e.target.closest('button')) e.preventDefault(); });
