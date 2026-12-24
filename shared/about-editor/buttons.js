const iconLabels = { '':'Fără', arrow:'Săgeată', call:'Telefon', mail:'E-mail', chat:'Mesaj', store:'Magazin',
  cart:'Coș', search:'Căutare', package:'Colet', heart:'Inimă', star:'Stea', truck:'Livrare', shield:'Scut',
  camera:'Aparat foto', clock:'Ceas', people:'Echipă', check:'Bifă', pin:'Locație', gift:'Cadou', play:'Video', building:'Firmă' };
const destinations = {
  '/magazin':'Magazin', '/contact':'Pagina de contact', '/urmarire-comanda':'Urmărire comandă',
  '/livrare-si-plata':'Livrare și plată', '/politica-de-retur':'Politica de retur', '/garantii-si-reclamatii':'Garanții',
  '/':'Pagina principală', phone:'Apel la magazin', email:'E-mail către magazin', whatsapp:'WhatsApp magazin', url:'Link personalizat',
};
function iconSelect(select, initial) {
  for (const [k,v] of Object.entries(iconLabels)) select.add(new Option(v,k));
  select.value = initial || '';
  const menu = document.createElement('details');
  menu.className = 'icon-menu';
  menu.innerHTML = '<summary>Vezi toate iconițele</summary><input type="search" placeholder="Caută, de exemplu livrare" aria-label="Caută o iconiță"><div class="icon-grid"></div><p hidden>Nu am găsit o iconiță. Încearcă alt cuvânt.</p>';
  menu.firstChild.prepend(view.symbol('swatch'));
  select.closest('.flex').after(menu);
  const grid = menu.querySelector('.icon-grid'), input = menu.querySelector('input');
  const words = { chat:'whatsapp comunicare discutie mesaj', call:'apel suna contact', mail:'plic email contact', truck:'camion transport curier',
    cart:'cumparaturi produse magazin', people:'oameni clienti', pin:'adresa harta locatie', heart:'favorite', shield:'protectie siguranta garantie',
    clock:'program timp', play:'film redare', package:'cutie pachet comanda', search:'lupa', check:'confirmare', building:'cladire companie', camera:'fotografie' };
  const clean = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  for (const [key,label] of Object.entries(iconLabels)) {
    const b = button(null,label,key || 'x',true);
    b.dataset.iconKey = key;
    b.dataset.words = clean(label + ' ' + (words[key] || ''));
    b.onclick = () => {
      select.value = key;
      select.dispatchEvent(new Event('input'));
      select.dispatchEvent(new Event('change'));
      menu.open = false;
      menu.firstChild.focus();
    };
    grid.append(b);
  }
  input.addEventListener('input',()=>{
    for (const b of grid.children) b.hidden = !b.dataset.words.includes(clean(input.value));
    menu.lastChild.hidden = !!grid.querySelector('button:not([hidden])');
  });
  input.addEventListener('keydown',e=>{
    if (e.key !== 'Enter') return;
    e.stopPropagation();
    e.preventDefault();
    grid.querySelector('button:not([hidden])')?.click();
  });
  function mark() {
    for (const b of grid.children) b.setAttribute('aria-pressed',String(b.dataset.iconKey === select.value));
  }
  select.addEventListener('change',mark);
  mark();
  menu.ontoggle = () => {
    if (menu.open) menu.scrollIntoView({block:'nearest'});
  };
}
function manageButtons() {
  const block = current();
  if (!block.buttons.length) return editButton();
  openModal('Butoane și acțiuni','<p>Modifică butoanele secțiunii curente. Poți schimba textul și direct în pagină.</p><div id="actions" class="stack"></div><button id="new-button" class="light">Adaugă buton</button>');
  $('#new-button').prepend(view.symbol('plus'));
  $('#new-button').disabled = block.buttons.length >= 8;
  $('#new-button').onclick = () => editButton();
  function update(buttons) {
    editBlock({ buttons });
    if (buttons.length) manageButtons();
    else modal.close();
  }
  block.buttons.forEach((item,index) => {
    const line = document.createElement('div');
    line.className = 'stack-row';
    const label = view.plain(item.label) || 'Buton fără text';
    const edit = button(null,label,item.icon || 'edit',true);
    edit.className = 'entry';
    edit.onclick = () => editButton(index);
    line.append(edit);
    function control(text, glyph, disabled, run) {
      const node = button(null,text,glyph);
      node.disabled = disabled;
      node.onclick = run;
      line.append(node);
    }
    function move(step) {
      const copy = block.buttons.slice();
      copy.splice(index,1);
      copy.splice(index+step,0,item);
      update(copy);
    }
    control('Mută la stânga','up',!index,() => move(-1));
    control('Mută la dreapta','lower',index === block.buttons.length-1,() => move(1));
    control('Duplică butonul','copy',block.buttons.length >= 8,() => update([...block.buttons,item]));
    control('Șterge butonul','trash',false,() => update(block.buttons.filter((_,k) => index !== k)));
    $('#actions').append(line);
  });
}
function editButton(index = -1, adding = false) {
  const block = current();
  const item = index < 0 ? view.action() : block.buttons[index];
  const old = view.plain(item.label);
  openModal(index < 0 ? 'Adaugă buton' : 'Editează butonul',[
    '<div class="button-sample"></div>',
    '<label>Textul butonului<input id="label" maxlength="100" required></label>',
    '<label>Acțiune<select id="action-type"></select></label>',
    '<label id="target-wrap">Destinație<input id="target" maxlength="600" placeholder="/magazin sau https://…"></label>',
    '<p id="action-hint"></p>',
    '<label class="tick"><input type="checkbox" id="new-tab">Deschide într-o filă nouă</label>',
    '<div class="flex"><label>Aspect<select id="variant"><option value="solid">Plin</option><option value="outline">Contur</option><option value="plain">Text</option></select></label>',
    '<label>Iconiță<select id="action-icon"></select></label></div>',
    '<label class="tick"><input type="checkbox" id="before">Iconiță înaintea textului</label>',
    '<div class="flex"><label>Culoare<input type="color" id="accent"></label>',
    '<label><span class="photo-label">Colțuri<output id="radius-value"></output></span><input type="range" min="0" max="60" id="round"></label></div>',
  ].join(''),() => {
    const next = read();
    if (!view.plain(next.label).trim()) return invalid('Scrie textul butonului.');
    if (next.action === 'url' && !view.url(next.href)) return invalid('Introdu o pagină internă, un link HTTPS sau o adresă cu tel: ori mailto:.');
    if (adding) return insert(view.section({ buttons:[next], align:'center' }));
    const buttons = block.buttons.slice();
    const pos = index < 0 ? buttons.length : index;
    buttons[pos] = next;
    editBlock({ buttons });
    active(selected.i,'button',String(pos));
    reveal();
  },index < 0 ? 'Adaugă' : 'Aplică','button-modal');
  const pick = $('#action-type');
  for (const [k,v] of Object.entries(destinations)) pick.add(new Option(v,k));
  pick.value = item.action === 'url' ? (item.href.startsWith('/') && destinations[item.href] ? item.href : 'url') : item.action;
  $('#label').value = old;
  $('#target').value = item.href;
  $('#new-tab').checked = item.newTab;
  $('#before').checked = item.before;
  $('#variant').value = item.variant;
  $('#accent').value = item.color;
  $('#round').value = item.radius;
  iconSelect($('#action-icon'),item.icon);
  function read() {
    const text = $('#label').value.trim(), type = pick.value;
    const label = text === old ? item.label : [{ ...item.label[0],text }];
    return view.action(label,type.startsWith('/') ? type : type === 'url' ? $('#target').value.trim() : '',{
      ...(item.hidden && {hidden:true}),
      action:type.startsWith('/') ? 'url' : type,
      newTab:!['phone','email'].includes(type) && $('#new-tab').checked,
      icon:$('#action-icon').value, before:$('#before').checked, color:$('#accent').value,
      variant:$('#variant').value, radius:Number($('#round').value),
    });
  }
  function update() {
    const next = read();
    $('#target-wrap').hidden = pick.value !== 'url';
    $('#new-tab').parentElement.hidden = ['phone','email'].includes(next.action);
    $('#before').parentElement.hidden = !next.icon;
    $('#radius-value').textContent = next.radius + ' px';
    const dest = view.destination(next,options.company);
    const hint = $('#action-hint');
    hint.hidden = pick.value.startsWith('/');
    hint.textContent = pick.value === 'url' ? 'Pagină internă, HTTPS, tel: sau mailto:.' :
      dest ? 'Se actualizează din datele magazinului · ' + dest : 'Butonul rămâne ascuns pe site până când magazinul are această metodă de contact activă.';
    const node = view.actionNode(next,0,true,scope,options.company);
    node.inert = true;
    $('.button-sample').replaceChildren(node);
  }
  for (const field of content.querySelectorAll('input,select')) field.oninput = update;
  update();
}
