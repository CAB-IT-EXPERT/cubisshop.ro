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
function updateInspector(block,field) {
  const details = selected.field === 'merchantTitle';
  const editing = block.divider && !details ? 'divider' : selected.field;
  const length = selected.end - selected.start;
  const header = {
    title:['title',selected.i ? 'Titlu de secțiune' : 'Titlul paginii','Scrie direct în titlu. Selectează un cuvânt și alege o culoare sau un font din bară.'],
    body:['text',selected.i ? 'Paragraf' : 'Subtitlul paginii','Scrie direct în text. Selectează câteva cuvinte și apasă pe lanț pentru a adăuga un link.'],
    item:['list','Element de listă','Enter adaugă un element. Tab îl mută spre dreapta. Folosește sortarea pentru ordinea alfabetică.'],
    cell:['table','Celulă de tabel','Scrie în celulă sau folosește Tab pentru următoarea. Din „Editează tabelul” poți muta, adăuga sau șterge rânduri.'],
    button:['cursor','Textul butonului','Scrie direct pe buton. Poți alege separat destinația, culoarea și iconița.'],
    divider:['rule','Despărțitor','Alege o linie continuă, punctată, întreruptă, dublă sau lasă spațiu între secțiuni.'],
    merchantTitle:['building','Datele comerciantului','Aici poți schimba titlul. Informațiile sunt preluate din Datele firmei. Comutatorul ascunde întreaga secțiune.'],
  }[editing];
  const next = {
    button:['edit','Editează butonul',()=>editButton(Number(selected.slot))],
    cell:['table','Editează tabelul',()=>tableEditor()],
    item:['list','Opțiuni listă',()=>listEditor()],
    divider:['rule','Editează linia',()=>editDivider()],
  }[editing] || (length ? ['type','Formatează selecția',typography] :
    ['select','Selectează tot textul',()=>selectField(selected.i,selected.field,selected.slot,0,view.plain(fieldRuns()).length)]);
  const glyph = $('#focus-glyph'), cta = $('#context-action');
  if (glyph.dataset.icon !== header[0]) {
    glyph.dataset.icon=header[0];
    glyph.replaceChildren(view.symbol(header[0]));
  }
  $('#editing-field').textContent=header[1];
  $('#editing-hint').textContent=length ?
    (length === 1 ? 'Ai selectat un caracter.' : 'Ai selectat ' + length + ' caractere.') + ' Schimbările de stil se vor aplica doar selecției.' : header[2];
  if (cta.textContent !== next[1]) cta.replaceChildren(view.symbol(next[0]),next[1]);
  cta.onclick=next[2];
  $('#local-actions').hidden=details || !!block.divider;
  $('#inspector [data-cmd=presets]').hidden=!field;
  $('#dock [data-cmd=sectionTools]').disabled=details;
  $('#dock [data-cmd=formatTools]').disabled=!field;
  $('#dock [data-cmd=sectionTools]').lastChild.textContent = ({cell:'Tabel',item:'Listă',button:'Buton',divider:'Linie'})[editing] || 'Secțiune';
  $('#inspector [data-cmd=buttons] small').textContent=block.buttons.length ? block.buttons.length + (block.buttons.length===1 ? ' buton · Text și acțiune' : ' butoane · Ordine și acțiuni') : 'Adaugă un buton cu o acțiune';
  $('#inspector [data-cmd=table] small').textContent=block.table ? 'Modifică rândurile și coloanele' : 'Adaugă un tabel în secțiune';
  $('#inspector [data-cmd=list] small').textContent=block.list ? 'Marcatori, numerotare, sortare' : 'Transformă paragraful în listă';
}
function sectionTools() {
  if (current().divider) return editDivider();
  if (selected.field === 'item') return listEditor();
  if (selected.field === 'cell') return tableEditor();
  if (selected.field === 'button') return editButton(Number(selected.slot));
  choices('Editează secțiunea',[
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
    ['edit','Scrie direct în pagină','Apasă pe un titlu, subtitlu, paragraf sau buton și scrie. Din Cuprins poți ajunge direct la orice element.'],
    ['type','Alege cât text modifici','Selectează o literă sau un cuvânt. Fără selecție, stilul se aplică întregului câmp. În Stilurile mele poți salva formatarea.'],
    ['plus','Adaugă conținut','Folosește Adaugă pentru o secțiune nouă. Săgețile o mută, ochiul o ascunde, iar cele două pătrate o duplică.'],
    ['image','Încadrează fotografia','Apasă pe fotografie și alege Schimbă poza. Reglează zoomul, apoi trage imaginea pentru a alege zona vizibilă.'],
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
