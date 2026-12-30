(() => {
  const panel = document.getElementById('tab-shop-hero');
  const bridge = window.cubisHero;
  const model = bridge.model;
  const photoGuide = model.photoGuide;
  const icons = {
    back: 'm15 6-6 6 6 6', next: 'm9 6 6 6-6 6', check: 'm4 12 5 5L20 6',
    add: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6 6 18',
    trash: 'M3 6h18M9 6V3h6v3m-10 0 1 14h12l1-14M10 10v6m4-6v6',
    link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
    pen: 'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
    enter:'M12 2v3M3.3 7l2.5 1.5M20.7 7l-2.5 1.5M3 16h18M6 20h12M6 16a6 6 0 0 1 12 0',
    scroll:'m8 6 4-4 4 4M12 2v20M8 18l4 4 4-4',
    undo: 'M3 11a9 9 0 1 1 2 7M3 4v7h7',
  };
  const icon = key => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[key] + '"/></svg>';
  const symbol = id => model.buttonIcon(id).svg;
  const swap = '<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke="#008b60" d="M3 14A9 9 0 0 1 17 5l-1-3m1 3-4 1"/><path stroke="#dd485a" d="M21 10A9 9 0 0 1 7 19l1 3m-1-3 4-1"/></svg>';
  const $ = sel => panel.querySelector(sel);
  function effectGroup(key, title, field, label, max) {
    return `<div class="he-fx-group" data-group="${key}">
      <strong>${icon(key)}${title}</strong>
      <div role="group" aria-label="${title}">${model.motionOptions[key].map(([value,name]) =>
        `<button data-choice="${value}"><span class="he-art" aria-hidden="true">${model.effectArt(key,value)}</span>
          <i>${icon('check')}</i>${name}</button>`).join('')}</div>
      <label hidden>${symbol(key==='enter'?'clock':'sliders-horizontal')}${label}<input type="range" min="1" max="${max}" name="${field}" aria-label="${label}"><output></output></label>
      <small></small>
    </div>`;
  }
  panel.innerHTML = `
    <div class="he-wrap">
      <header><button data-shop-open="shop-branding">${icon('back')} Personalizare</button><span>/</span><strong>Bannere</strong>
        <button class="he-save" disabled>${icon('check')} Salvează</button></header>
      <div class="he-message" role="status"></div>
      <button class="he-reload" hidden>Reîncarcă</button>
      <div class="he-body" hidden>
        <div class="he-inspect"><strong>${symbol('eye')} Previzualizare</strong>
          <button data-inline="replay" hidden>${icon('undo')} Reia zoomul</button>
          <button data-inline="scroll" hidden>${icon('scroll')} Simulează derularea</button>
          <div class="he-modes">
            <button class="he-desktop">${symbol('monitor')} Desktop</button>
            <button class="he-phone">${symbol('smartphone')} Telefon</button>
          </div>
        </div>
        <div class="he-preview">
          <div class="he-inline"></div>
          <button class="he-replace" aria-describedby="he-photo-guide">${swap}<span>Schimbă imaginea</span></button>
        </div>
        <div class="he-images"><strong>${symbol('image')} Imagini <b class="he-count"></b></strong>
          <small class="he-guide"></small></div>
        <div class="he-row">
          <div class="he-strip" aria-label="Ordinea bannerelor"></div>
          <button class="he-new" title="Adaugă imagine" aria-label="Adaugă imagine" aria-describedby="he-photo-guide">${icon('add')}</button>
          <button class="he-restore" hidden>${icon("undo")} Adaugă originalul</button>
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden>
        </div>
        <div class="he-specs" id="he-photo-guide">
          <strong>${symbol('image')} Recomandat ${photoGuide.recommended}</strong>
          <span>Minim ${photoGuide.minimum} · max. ${photoGuide.resolution}</span>
          <span>${photoGuide.formats} · max. ${photoGuide.size}</span>
        </div>
        <div class="he-placement">
          <strong>${symbol('smartphone')} Poziție pe telefon</strong>
          <div role="group" aria-label="Poziție pe telefon">
            <button data-layout="above"><i></i>Deasupra imaginii</button>
            <button data-layout="overlay"><i></i>Jos, peste imagine</button>
          </div>
          <button class="he-layout-test">${symbol('eye')} Vezi pe telefon</button>
        </div>
        <div class="he-timing">
          <button type="button" class="he-switch" role="switch" aria-checked="false" aria-label="Schimbare automată"><i></i></button>
          <strong>Schimbare automată</strong>
          <label hidden>Afișează fiecare banner <input type="text" inputmode="decimal" aria-label="Interval în secunde" maxlength="6" placeholder="3,4"> secunde</label>
        </div>
        <div class="he-fx">
          <div class="he-fx-header">
            <button class="he-expand" aria-expanded="true" aria-controls="he-effects">${symbol('chevron-down')} Efecte banner <span></span></button>
            <button class="he-test">${symbol('eye')} Testează pe site</button>
          </div>
          <div id="he-effects">
            ${effectGroup('scroll','La derulare','intensity','Intensitate',100)}
            ${effectGroup('enter','La intrarea pe site','duration','Durată',30)}
            <div class="he-fx-group he-transition">
              <div class="he-transition-head"><strong>${symbol('image')} Între bannere</strong>
                <button class="he-try-transition">${symbol('eye')} Vezi tranziția</button>
              </div>
              <div role="group" aria-label="Tranziție între bannere">${model.transitions.map(([key,name])=>
                `<button data-transition="${key}"><span class="he-art" aria-hidden="true">${model.transitionArt(key)}</span><i>${icon('check')}</i>${name}</button>`
              ).join('')}</div>
              <div class="he-transition-info"><label>${symbol('clock')} Durată<input type="range" min="100" step="50" max="3000" aria-label="Durata tranziției"><output></output></label>
              <small></small></div>
            </div>
          </div>
        </div>
        <div class="he-segment"><button>${icon('link')} Texte comune</button><button>${icon('pen')} Personalizate</button></div>
        <small class="he-help"></small>
        <div class="he-fields">
          <small class="he-select-tip">Selectează textul pentru a-i schimba culoarea sau mărimea. Fără selecție, se modifică tot câmpul.</small>
          <label for="he-title">${symbol('file-text')} Titlu</label><input spellcheck="false" id="he-title" maxlength="90" placeholder="Titlul bannerului">
          <label for="he-description">${symbol('list')} Descriere</label><textarea spellcheck="false" rows="2" id="he-description" maxlength="220" placeholder="Descriere opțională"></textarea>
          <b>${symbol('external-link')} Butoane</b><div><div class="he-buttons"></div><button class="he-add-button">${icon('add')} Adaugă buton</button></div>
        </div>
        <footer><span>${symbol('info')} Modificările se aplică după salvare.</span>
        <button class="he-undo">${icon('undo')} Anulează modificările</button></footer>
      </div>
    </div>
    <dialog aria-labelledby="he-question"><strong id="he-question"></strong><p></p>
      <form method="dialog"><button value="cancel">Renunță</button><button value="ok"></button></form></dialog>`;
  let state, original, index = 0, busy = false, change = false, epoch = 0;
  const active = () => state.slides[index];
  const copy = () => model.copyFor(state, index);
  const notice = (text = '', error = false) => {
    $('.he-message').textContent = text;
    $('.he-message').classList.toggle('error', error);
  };
  function lock(value) {
    busy = value;
    syncEditing();
    $('.he-body').inert = value;
    $('.he-save').disabled = value || state === original;
    $('.he-undo').disabled = state === original;
  }
  function update(next) {
    state = next;
    notice();
    lock(false);
  }
  function ask(title, hint, action, confirm) {
    const dialog = $('dialog');
    $('#he-question').textContent = title;
    $('dialog p').textContent = hint;
    $('dialog button[value=ok]').textContent = action;
    dialog.returnValue = '';
    dialog.onclose = () => { if (dialog.returnValue === 'ok') confirm(); };
    dialog.showModal();
  }
  const origin = 'cubis-preview://shop';
  const compact = $('.he-inline');
  const inlineWidth = 1440;
  let measured = 585, sample = 0, debounce;
  function sizeInline() {
    const frame = compact.querySelector('iframe');
    if (!frame) return;
    const scale = compact.clientWidth / inlineWidth;
    compact.style.height = Math.ceil(measured * scale) + 'px';
    frame.style.transform = 'scale(' + scale + ')';
    frame.style.height = Math.max(900, measured) + 'px';
  }
  new ResizeObserver(() => requestAnimationFrame(sizeInline)).observe(compact);
  function mount(host, mode, testTransition = false) {
    const frame = document.createElement('iframe');
    frame.dataset.transition = testTransition ? 'yes' : 'no';
    frame.title = mode === 'page' ? 'Pagina principală Cubis Shop' : 'Bannerul pe site';
    frame.setAttribute('sandbox','allow-scripts allow-same-origin');
    frame.referrerPolicy = 'no-referrer';
    frame.src = origin + '/?cubisPreview=' + mode;
    const loading = document.createElement('div');
    loading.className = 'he-preview-status';
    loading.setAttribute('role','status');
    loading.textContent = 'Se încarcă previzualizarea…';
    host.replaceChildren(frame, loading);
    const timeout = setTimeout(() => {
      if (frame.parentNode !== host || frame.dataset.ready) return;
      const retry = document.createElement('button');
      retry.textContent = 'Reîncearcă';
      retry.onclick = () => { mount(host,mode,testTransition); if (host !== compact) fit(); };
      loading.textContent = 'Previzualizarea nu s-a încărcat.';
      loading.append(retry);
      host.replaceChildren(loading);
    }, 6000);
    frame.addEventListener('preview-ready', () => { clearTimeout(timeout); loading.remove(); }, { once:true });
    if (mode === 'hero') { frame.style.width = inlineWidth + 'px'; sizeInline(); }
  }
  function send(host, message) {
    host.querySelector('iframe[data-ready]')?.contentWindow.postMessage(message, origin);
  }
  let lastDraft, holdingThumbnail = false, choosingPhoto = false, editing = false;
  function syncEditing(force = false) {
    const hold = busy || holdingThumbnail || choosingPhoto || !!panel.querySelector(
      '.he-fields:focus-within,.he-segment:focus-within,.he-picker:popover-open,dialog[open]');
    if (force !== true && editing === hold) return;
    editing = hold;
    send(compact,{source:'cubis-editor',action:'editing',value:hold});
  }
  for (const event of ['focusin','focusout','toggle','close']) {
    panel.addEventListener(event,()=>queueMicrotask(syncEditing),true);
  }
  function preview() {
    if (!compact.firstElementChild) mount(compact,'hero');
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      if (!state || !compact.querySelector('iframe[data-ready]')) return;
      if (lastDraft === state) send(compact,{source:'cubis-editor',index});
      else {
        lastDraft = state;
        send(compact,model.draftMessage(state,index,true));
      }
    }, 110);
  }
  window.addEventListener('message', event => {
    if (!state || event.origin !== origin || event.data?.source !== 'cubis-preview') return;
    const frame = [compact.firstElementChild, surface.firstElementChild].find(el => el?.contentWindow === event.source);
    if (!frame) return;
    const inline = frame.parentNode === compact;
    const {ready, height, index:n} = event.data;
    if (ready) {
      frame.dataset.ready = 'true';
      frame.dispatchEvent(new Event('preview-ready'));
      if (inline) { lastDraft = state; syncEditing(true); }
      send(frame.parentNode,model.draftMessage(state,inline ? index : sample,inline,frame.dataset.transition==='yes'));
    }
    if (!inline && typeof event.data.reduced === 'boolean') {
      $('.he-demo').hidden = event.data.reduced;
      $('.he-reduced').hidden = !event.data.reduced || (state.effects.scroll === 'none' && state.effects.enter === 'none' && (state.slides.length < 2 || state.transition.type === 'none'));
    }
    if (inline && height > 0 && height < 4000) { measured = height; sizeInline(); }
    if (Number.isInteger(n) && state.slides[n]) {
      if (!inline) { sample = n; fit(); }
      else if (index !== n && state === lastDraft && (event.data.user || !editing)) select(n,true);
    }
  });
  const inputCopy = (field, value) => {
    update(model.editCopy(state, index, { [field]: value }));
    preview();
  };
  $('#he-title').oninput = e => inputCopy('title', e.target.value);
  $('#he-description').oninput = e => inputCopy('description', e.target.value);
  const formats = [];
  for (const [field,label] of [['title','titlul'],['description','descrierea']]) {
    const input = $('#he-'+field);
    const box = document.createElement('div');
    box.className = 'he-rich';
    input.before(box);
    box.append(input);
    const bar = document.createElement('div');
    bar.className = 'he-format';
    bar.innerHTML = `<span></span>${model.colors.map(color=>
      '<button data-color="'+color+'" style="--swatch:'+color+'" title="'+color+'" aria-label="Culoare '+color+'"></button>').join('')}
      <input type="color" aria-label="Culoare personalizată" title="Culoare personalizată">
      <div><button title="Micșorează textul">A−</button><output></output><button title="Mărește textul">A+</button></div>
      <button title="Elimină formatarea" aria-label="Elimină formatarea">${icon('undo')}</button>`;
    box.append(bar);
    const colorPicker = bar.querySelector('input');
    const range = () => [input.selectionStart,input.selectionEnd];
    const current = () => model.styleAt(copy(),field,range()[0]===range()[1]?0:range()[0]);
    function paint() {
      if (!state) return;
      const [a,b] = range();
      bar.firstElementChild.textContent = a===b ? (field==='title'?'Tot titlul':'Toată descrierea') : '„'+input.value.slice(a,b)+'”';
      const {size=100,color} = current();
      bar.querySelector('output').value = size+'%';
      bar.querySelector('div button:first-child').disabled = size<=60;
      bar.querySelector('div button:last-child').disabled = size>=200;
      for (const item of bar.querySelectorAll('[data-color]')) item.setAttribute('aria-pressed',String(item.dataset.color===color));
      if (document.activeElement!==colorPicker) colorPicker.value = color || '#087ff5';
    }
    const apply = patch => {
      const [a,b] = range();
      if (!input.value) return;
      inputCopy('styles',model.formatText(copy(),field,a,b,patch));
      input.focus({preventScroll:true});
      if (a!==b) input.setSelectionRange(a,b);
      paint();
    };
    for (const button of bar.querySelectorAll('[data-color]')) button.onclick=()=>apply({color:button.dataset.color});
    bar.querySelector('div button:first-child').onclick=()=>apply({size:Math.max(60,(current().size||100)-5)});
    bar.querySelector('div button:last-child').onclick=()=>apply({size:Math.min(200,(current().size||100)+5)});
    bar.lastElementChild.onclick=()=>apply({size:undefined,color:undefined});
    colorPicker.onchange=()=>apply({color:colorPicker.value.toUpperCase()});
    bar.onmousedown=e=>{ if(e.target.closest('button')) e.preventDefault(); };
    // A collapsed range does not fire "select". Keep the toolbar synced on
    // caret moves and discard the old range when leaving this field.
    function clearSelection() {
      if (input.selectionStart === input.selectionEnd) return;
      input.setSelectionRange(input.selectionEnd, input.selectionEnd);
      paint();
    }
    const outside = event => {
      const target = event.target;
      if (target === input || target === colorPicker || (bar.contains(target) && target.closest('button'))) return;
      clearSelection();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside, true);
    box.addEventListener('focusout', event => {
      if (!box.contains(event.relatedTarget) && event.target !== colorPicker) clearSelection();
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'Escape') clearSelection();
    });
    model.observeTextSelection(input,paint);
    input.addEventListener('input',paint);
    input.title='Selectează o literă sau un fragment pentru a-i schimba culoarea și mărimea.';
    formats.push(()=>{ input.setSelectionRange(0,0); paint(); });
  }
  const chooser = document.createElement('div');
  chooser.className = 'he-picker';
  chooser.setAttribute('popover','auto');
  chooser.innerHTML = '<div class="he-search">'+symbol('search')+'<input type="search" aria-label="Caută iconițe" placeholder="Caută iconițe…" spellcheck="false"></div><div class="he-results"></div>';
  panel.append(chooser);
  const search = chooser.querySelector('input');
  const results = $('.he-results');
  search.autofocus = true;
  let pickerTrigger;
  function chooseIcon(trigger, i) {
    pickerTrigger = trigger;
    const r = trigger.getBoundingClientRect();
    const available = Math.max(r.top, innerHeight-r.bottom) - 20;
    chooser.style.maxHeight = Math.min(available,338)+'px';
    chooser.style.left = Math.max(8, r.right - 345)+'px';
    const up = r.top > innerHeight - r.bottom;
    chooser.style.top = up ? 'auto' : r.bottom+6+'px';
    chooser.style.bottom = up ? innerHeight-r.top+6+'px' : 'auto';
    search.value = '';
    function render() {
      const current = model.buttonIcon(copy().buttons[i].icon);
      const options = model.iconOptions(search.value);
      results.replaceChildren(...options.map(item => {
        const button = document.createElement('button');
        button.type = 'button';
        button.innerHTML = item.svg || icon('close');
        button.append(item.label);
        button.title = item.label;
        button.setAttribute('aria-pressed',String(item.id === current.id));
        button.onclick = () => {
          inputCopy('buttons',copy().buttons.map((b,j)=>i===j ? {...b,icon:item.id} : b));
          chooser.hidePopover();
          buttonFields();
          $('.he-buttons').children[i].querySelector('.he-icon-trigger').focus();
        };
        return button;
      }));
      if (!options.length) results.textContent = 'Nu am găsit iconițe.';
      results.scrollTop = 0;
    }
    search.oninput = render;
    search.onkeydown = e => {
      if (e.key === 'Enter') results.querySelector('button')?.click();
      if (e.key === 'ArrowDown') { e.preventDefault(); results.querySelector('button')?.focus(); }
    };
    render();
  }
  const hidePicker = () => { if (chooser.matches(':popover-open')) chooser.hidePopover(); };
  document.addEventListener('pointerdown', event => {
    if (!chooser.contains(event.target) && !pickerTrigger?.contains(event.target)) hidePicker();
  }, true);
  window.addEventListener('blur',hidePicker);
  $('.he-body').addEventListener('scroll',hidePicker);
  window.addEventListener('resize',hidePicker);
  function buttonFields() {
    const buttons = copy().buttons;
    $('.he-buttons').replaceChildren(...buttons.map((button, i) => {
      const row = document.createElement('div');
      row.className='he-destination';
      row.innerHTML = `<div class="he-action-top">
        <input maxlength="32" aria-label="Textul butonului ${i+1}" placeholder="Ce scrie pe buton?">
        <button class="he-icon-trigger" aria-label="Iconiță buton ${i+1}" aria-haspopup="dialog"></button>
        <div class="he-icon-position" role="group" aria-label="Poziția iconiței pentru butonul ${i+1}">
          <button type="button" data-position="start"><i aria-hidden="true"></i>Înainte de text</button>
          <button type="button" data-position="end">După text<i aria-hidden="true"></i></button>
        </div>
        <button class="he-delete-action" aria-label="Elimină butonul ${i+1}">${icon('close')}</button>
      </div>
      <strong>Ce se întâmplă la apăsare?</strong>
      <div class="he-target-types">${Object.entries(model.destinations).map(([key,option])=>
        '<button data-kind="'+key+'">'+symbol(option.icon)+option.label+'</button>').join('')}</div>
      <label for="he-dest-${i}"></label>
      <input id="he-dest-${i}" maxlength="512" aria-label="Destinația ${i+1}" spellcheck="false">
      <small class="he-hint"></small>
      <div class="he-shortcuts">${model.shortcuts.map(([name,href])=>'<button data-href="'+href+'">'+name+'</button>').join('')}</div>
      <div class="he-result" role="status"></div>`;
      const [caption,destination] = row.querySelectorAll('input');
      const current=()=>copy().buttons[i];
      const write=value=>inputCopy('buttons',copy().buttons.map((prev,n)=>i===n?value:prev));
      const trigger = row.querySelector('.he-icon-trigger');
      const position = row.querySelector('.he-icon-position');
      const sides = position.querySelectorAll('button');
      for (const side of sides) side.onclick = () => {
        if (side.getAttribute('aria-pressed') === 'true') return;
        write({...current(),iconPosition:side.dataset.position});
        refresh();
      };
      function refresh() {
        const d=model.describe(current());
        const picked=model.buttonIcon(current().icon);
        trigger.title=picked.label+' · Schimbă iconița';
        trigger.innerHTML=(picked.svg || icon('close'))+icon('next');
        position.hidden = picked.id === 'none';
        for (const side of sides) side.setAttribute('aria-pressed',String(side.dataset.position===(current().iconPosition || 'end')));
        for (const option of row.querySelectorAll('[data-kind]')) option.setAttribute('aria-pressed',String(option.dataset.kind===d.kind));
        row.querySelector('label').textContent=d.title;
        destination.placeholder=d.placeholder;
        if (destination.value!==d.value) destination.value=d.value;
        row.querySelector('.he-hint').textContent=d.hint;
        row.querySelector('.he-shortcuts').hidden=d.kind!=='link';
        const result=row.querySelector('.he-result');
        result.classList.toggle('error',!d.url);
        result.hidden=!d.status;
        result.innerHTML=d.url?symbol('circle-check'):symbol('info');
        result.append(d.status);
        destination.setAttribute('aria-invalid', String(!!d.value && !d.url));
      }
      caption.value=button.label;
      caption.oninput=()=>write({...current(),label:caption.value});
      destination.oninput=()=>{write(model.editDestination(current(),destination.value));refresh();};
      for (const option of row.querySelectorAll('[data-kind]')) option.onclick=()=>{
        write(model.switchKind(current(),option.dataset.kind)); refresh(); destination.focus(); destination.select();
      };
      for (const option of row.querySelectorAll('[data-href]')) option.onclick=()=>{
        write({...current(),url:option.dataset.href});refresh();
      };
      refresh();
      trigger.popoverTargetElement = chooser;
      trigger.onclick = () => {
        if (chooser.matches(':popover-open') && pickerTrigger !== trigger) hidePicker();
        if (!chooser.matches(':popover-open')) chooseIcon(trigger,i);
      };
      row.querySelector('.he-delete-action').onclick = () => {
        inputCopy('buttons', copy().buttons.filter((_, j) => i !== j));
        buttonFields();
      };
      return row;
    }));
    $('.he-add-button').hidden = buttons.length >= 2;
  }
  $('.he-add-button').onclick = () => {
    inputCopy('buttons', [...copy().buttons, { label: '', url: '/magazin' }]);
    buttonFields();
    $('.he-buttons > div:last-child input').focus();
  };
  function syncTransition() {
    const {type,durationMs} = state.transition;
    const group = $('.he-transition');
    const enough = state.slides.length > 1;
    group.hidden = !enough;
    if (!enough) return;
    for (const button of group.querySelectorAll('[data-transition]')) {
      button.setAttribute('aria-pressed',String(button.dataset.transition===type));
    }
    const input = group.querySelector('input');
    input.parentElement.hidden = type === 'none';
    input.value = durationMs;
    input.style.setProperty('--position',(durationMs - 100) / 2900 * 100 + '%');
    const value = model.seconds(durationMs);
    input.setAttribute('aria-valuetext',value);
    group.querySelector('output').value = value;
    group.querySelector('small').textContent = model.transitions.find(([key])=>key===type)[2];
  }
  function changeTransition(patch) {
    update({...state,transition:{...state.transition,...patch}});
    syncEffects();
    preview();
  }
  let activeSample, sampleTimer;
  function clearSample() {
    clearTimeout(sampleTimer);
    activeSample?.remove();
    activeSample = null;
  }
  async function showSample(button) {
    clearSample();
    if (state.slides.length<2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const type = button.dataset.transition;
    const box = document.createElement('span');
    box.className = 'he-sample';
    const pair = [active(),state.slides[(index+1)%state.slides.length]].map(slide=>{
      const img = new Image();
      img.src = model.url(slide.image);
      img.alt='';
      return img;
    });
    activeSample = box;
    try { await Promise.all(pair.map(img=>img.decode())); } catch { return; }
    if (activeSample !== box) return;
    box.append(...pair);
    button.querySelector('.he-art').append(box);
    const duration = type==='none'?0:state.transition.durationMs;
    const timing = {duration,delay:type==='none'?480:270,easing:'cubic-bezier(.42,0,.2,1)',fill:'both'};
    if (type==='slide' || type==='vertical') {
      const offset = n=>'translate'+(type==='slide'?'X':'Y')+'('+n+'%)';
      pair[0].animate({transform:[offset(0),offset(-100)]},timing);
      pair[1].animate({transform:[offset(100),offset(0)]},timing);
    } else if (type==='wipe') pair[1].animate({clipPath:['inset(0 0 0 100%)','inset(0 0 0 0)']},timing);
    else pair[1].animate({opacity:[0,1],...(type==='zoom'?{transform:['scale(1.13)','scale(1)']}:{})},timing);
    sampleTimer = setTimeout(clearSample,timing.delay+duration+650);
  }
  for (const button of panel.querySelectorAll('[data-transition]')) {
    button.onpointerenter = () => showSample(button);
    button.onfocus = () => { if (button.matches(':focus-visible')) showSample(button); };
    button.onclick = () => {
      if (state.transition.type!==button.dataset.transition) changeTransition({type:button.dataset.transition});
      showSample(button);
    };
  }
  $('.he-transition input').oninput = e => changeTransition({durationMs:+e.target.value});
  $('.he-transition input').onchange = () => showSample($('.he-transition [aria-pressed=true]'));
  $('.he-try-transition').onclick = () => openPreview(0,true);
  function syncEffects() {
    syncTransition();
    const fx = state.effects;
    $('[data-inline="replay"]').hidden = fx.enter==='none';
    $('[data-inline="scroll"]').hidden = fx.scroll==='none';
    const names = [];
    for (const group of panel.querySelectorAll('.he-fx-group[data-group]')) {
      const key = group.dataset.group;
      const selected = fx[key];
      const [,label,hint] = model.motionOptions[key].find(([value]) => value === selected);
      if (selected !== 'none') {
        const value = key === 'enter' ? ' ' + fx.duration + ' s' : selected === 'parallax' ? ' ' + fx.intensity + '%' : '';
        names.push(label + value);
      }
      for (const button of group.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(button.dataset.choice === selected));
      }
      group.querySelector('small').textContent = hint;
      const input = group.querySelector('input');
      input.parentElement.hidden = key === 'scroll' ? selected !== 'parallax' : selected === 'none';
      input.value = fx[input.name];
      input.style.setProperty('--position',(input.value - 1) / (input.max - 1) * 100 + '%');
      const value = input.value + (key === 'scroll' ? '%' : ' s');
      group.querySelector('output').value = value;
      input.setAttribute('aria-valuetext',value);
    }
    if (state.slides.length>1) {
      const {type,durationMs}=state.transition;
      names.push(model.transitions.find(([key])=>key===type)[1] + (type==='none' ? '' : ' '+model.seconds(durationMs)));
    }
    $('.he-expand > span').textContent = names.join(' · ');
  }
  function changeEffect(key,value) {
    if (state.effects[key] === value) return;
    update({...state, effects:{...state.effects, [key]:value}});
    syncEffects();
    preview();
  }
  for (const group of panel.querySelectorAll('.he-fx-group[data-group]')) {
    for (const button of group.querySelectorAll('button')) {
      button.onclick = () => changeEffect(group.dataset.group, button.dataset.choice);
    }
    group.querySelector('input').oninput = e => changeEffect(e.target.name,+e.target.value);
  }
  $('.he-expand').onclick = () => {
    const body = $('#he-effects');
    body.hidden = !body.hidden;
    $('.he-expand').setAttribute('aria-expanded', String(!body.hidden));
  };
  $('.he-test').onclick = () => openPreview(0);
  for (const button of panel.querySelectorAll('[data-inline]')) {
    button.onclick = () => send(compact,{source:'cubis-editor',action:button.dataset.inline});
  }
  const layouts = panel.querySelectorAll('[data-layout]');
  function syncLayout() {
    for (const el of layouts) el.setAttribute('aria-pressed',String(el.dataset.layout===model.mobileLayout(active())));
  }
  for (const el of layouts) el.onclick=()=>{
    update(model.editSlide(state,index,{mobileLayout:el.dataset.layout}));
    syncLayout();
    preview();
  };
  $('.he-layout-test').onclick=()=>openPreview(4);
  function select(i,fromPreview=false) {
    clearSample();
    syncEffects();
    index = i;
    const count = state.slides.length;
    const current = active();
    syncLayout();
    $('.he-replace span').textContent = current ? 'Schimbă imaginea' : 'Adaugă imagine';
    $('.he-switch').setAttribute('aria-checked', String(state.autoplay));
    $('.he-timing label').hidden = !state.autoplay;
    const timing = $('.he-timing input');
    if (document.activeElement !== timing) {
      timing.value = String(state.interval || '').replace('.',',');
      timing.setAttribute('aria-invalid',String(state.interval < 1 || state.interval > 3600));
    }
    $('.he-new').hidden = count === 5;
    $('.he-count').textContent = count + ' / 5';
    $('.he-guide').textContent = count > 1 ? 'Trage miniaturile pentru a schimba ordinea' :
      'Adaugă încă o imagine pentru a alege tranziția';
    $('.he-timing').hidden = count < 2;
    $('.he-row').classList.toggle('single', count === 1);
    $('.he-new').innerHTML = icon('add') + (count===1 ? 'Adaugă imagini' : '');
    $('.he-restore').hidden = count >= 5 || state.slides.some(s=>s.image==='original');
    $('.he-strip').replaceChildren(...state.slides.map((slide, n) => {
      const slot = document.createElement('div');
      slot.className = 'he-slot';
      const item = document.createElement('button');
      item.className = 'he-thumb';
      item.setAttribute('aria-pressed', String(n === index));
      item.setAttribute('aria-label', 'Imaginea ' + (n + 1));
      item.title = 'Trage pentru reordonare sau folosește Alt + săgeți';
      item.innerHTML = '<img draggable="false" alt=""><b>' + (n + 1) + '</b>';
      item.querySelector('img').src = model.url(slide.image);
      item.onclick = () => select(n);
      item.onpointerdown = e => drag(e, n, slot);
      item.onkeydown = e => {
        const to = n + (e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0);
        if (!e.altKey || to === n || !state.slides[to]) return;
        e.preventDefault();
        update(model.move(state, n, to));
        select(to);
        $('.he-strip').children[to].firstElementChild.focus();
      };
      const remove = document.createElement('button');
      remove.className = 'he-remove';
      remove.setAttribute('aria-label', 'Șterge imaginea ' + (n + 1));
      remove.title = remove.getAttribute('aria-label');
      remove.innerHTML = icon('trash');
      remove.onclick = () => deleteSlide(n);
      slot.append(item);
      if (count > 1 || slide.image !== 'original') slot.append(remove);
      return slot;
    }));
    $('.he-segment').hidden = !count;
    $('.he-segment').querySelectorAll('button').forEach((el, n) => {
      el.setAttribute('aria-pressed', String(!!current?.copy === !!n));
      el.onclick = () => { update(model.personalize(state, index, !!n)); select(index); };
    });
    $('.he-help').textContent = current?.copy ? 'Titlul, descrierea și butoanele se aplică doar acestei imagini.' :
      'Modificările se aplică tuturor bannerelor cu texte comune.';
    $('#he-title').value = copy().title;
    $('#he-description').value = copy().description;
    formats.forEach(reset=>reset());
    buttonFields();
    if (!fromPreview) preview();
  }
  function drag(e, from, item) {
    if (e.button !== 0 || state.slides.length < 2) return;
    const items = [...$('.he-strip').children];
    const step = items[1].getBoundingClientRect().left - items[0].getBoundingClientRect().left;
    let to = from, dragging = false;
    // Capture on the button itself so a press without a drag still clicks it.
    e.currentTarget.setPointerCapture(e.pointerId);
    holdingThumbnail = true;
    syncEditing();
    item.onpointermove = event => {
      const diff = event.clientX - e.clientX;
      if (!dragging && Math.abs(diff) < 5) return;
      dragging = true;
      to = Math.max(0, Math.min(items.length - 1, from + Math.round(diff / step)));
      item.classList.add('lifting');
      item.style.transform = 'translate(' + Math.max(-step*from, Math.min(diff, step*(items.length-1-from))) + 'px, -5px) scale(1.05)';
      items.forEach((s, i) => {
        if (i !== from) s.style.transform = 'translateX(' + (i > from && i <= to ? -step : i < from && i >= to ? step : 0) + 'px)';
      });
    };
    item.onpointerup = item.onpointercancel = item.onlostpointercapture = event => {
      item.onpointerup = item.onpointercancel = item.onlostpointercapture = item.onpointermove = null;
      holdingThumbnail = false;
      syncEditing();
      if (!dragging) return;
      item.firstElementChild.onclick = null;
      if (event.type !== 'pointerup') to = from;
      update(model.move(state, from, to));
      select(to);
      $('.he-strip').children[to].animate([{ transform: 'scale(1.045)' }, { transform: 'scale(1)' }], { duration: 185 });
    };
  }
  const simulator = document.createElement('dialog');
  simulator.className = 'he-simulator';
  simulator.setAttribute('aria-label', 'Previzualizare pe dispozitiv');
  simulator.innerHTML = `
    <div class="he-simbar"><strong>Previzualizare</strong><select aria-label="Modelul dispozitivului">
      ${model.devices.map(([name],i) => '<option value="' + i + '">' + name + '</option>').join('')}
      <option value="custom">Personalizat</option>
    </select>
    <div class="he-dimensions"><input aria-label="Lățime în pixeli" type="number" min="240" max="3840"> ×
      <input aria-label="Înălțime în pixeli" type="number" min="240" max="3840"></div>
    <button aria-label="Rotește ecranul" title="Rotește ecranul">${icon('undo')}</button>
    <button aria-label="Închide previzualizarea">${icon('close')}</button></div>
    <div class="he-canvas"><div class="he-device"></div></div>
    <div class="he-simnav"><small></small>
      <span class="he-reduced" hidden>Mișcarea este redusă în setările dispozitivului.</span>
      <div class="he-demo" hidden>
        <button data-demo="replay">${icon('undo')} Reia zoomul</button>
        <button data-demo="scroll">${icon('scroll')} Simulează derularea</button>
      </div>
      <button aria-label="Imaginea anterioară">${icon('back')}</button><b></b>
    <button aria-label="Imaginea următoare">${icon('next')}</button></div>`;
  panel.append(simulator);
  const surface = $('.he-device');
  const device = $('select');
  const [width, height] = simulator.querySelectorAll('input');
  function fit() {
    if (!simulator.open) return;
    const valid = model.dimensions(width.value, height.value);
    const stage = $('.he-canvas');
    const w = stage.clientWidth - 48, h = stage.clientHeight - 44;
    $('.he-device').hidden = !valid;
    $('.he-simnav small').textContent = valid ?
      width.value + ' × ' + height.value + ' px  ·  ' + Math.round(100 * Math.min(1, w / +width.value, h / +height.value)) + '%' :
      'Alege între 240 și 3840 px pe fiecare latură.';
    const frame = surface.querySelector('iframe');
    if (valid && frame) {
      const scale = Math.min(1, w / +width.value, h / +height.value);
      surface.style.width = width.value * scale + 14 + 'px';
      surface.style.height = height.value * scale + 14 + 'px';
      Object.assign(frame.style,{width:width.value+'px',height:height.value+'px',transform:'scale('+scale+')'});
    }
    const count = state.slides.length || 1;
    $('.he-simnav b').textContent = (sample + 1) + ' / ' + count;
    $('.he-simnav').querySelectorAll(':scope > button,b').forEach(el => { el.hidden = count < 2; });
  }
  device.onchange = () => {
    const d = model.devices[device.value];
    if (d) { width.value = d[1]; height.value = d[2]; }
    fit();
  };
  width.oninput = height.oninput = () => { device.value = 'custom'; fit(); };
  $('.he-simbar button:first-of-type').onclick = () => { [width.value, height.value] = [height.value, width.value]; fit(); };
  $('.he-simbar button:last-child').onclick = () => simulator.close();
  simulator.onclose = () => surface.replaceChildren();
  function turn(delta) {
    send(surface,{source:'cubis-editor',action:delta<0?'previous':'next'});
  }
  for (const button of panel.querySelectorAll('[data-demo]')) {
    button.onclick = () => send(surface,{source:'cubis-editor',action:button.dataset.demo});
  }
  $('.he-simnav > button:first-of-type').onclick = () => turn(-1);
  $('.he-simnav > button:last-child').onclick = () => turn(1);
  new ResizeObserver(fit).observe($('.he-canvas'));
  function openPreview(id,testTransition=false) {
    sample = index;
    if (id === 0 || !width.value || device.value === '0' || device.value === '1') {
      device.value = String(id);
      device.onchange();
    }
    $('.he-demo').hidden = $('.he-reduced').hidden = true;
    $('[data-demo="replay"]').hidden = state.effects.enter === 'none';
    $('[data-demo="scroll"]').hidden = state.effects.scroll === 'none';
    mount(surface,'page',testTransition);
    simulator.showModal();
    fit();
  }
  $('.he-desktop').onclick = () => openPreview(0);
  $('.he-phone').onclick = () => openPreview(4);
  const picker = $('input[type=file]');
  $('.he-restore').onclick = () => {
    update({...state,slides:[...state.slides,{image:'original',copy:null}]});
    select(state.slides.length-1);
  };
  function choosePhotos(replace) {
    change = replace;
    picker.multiple = !replace;
    choosingPhoto = true;
    syncEditing();
    picker.click();
  }
  $('.he-new').onclick = () => choosePhotos(false);
  $('.he-replace').onclick = () => choosePhotos(true);
  picker.oncancel = () => { choosingPhoto = false; syncEditing(); };
  picker.onchange = async () => {
    choosingPhoto = false;
    syncEditing();
    const files = Array.from(picker.files);
    picker.value = '';
    if (!files.length || busy) return;
    if (!change && state.slides.length + files.length > 5) return notice('Poți avea cel mult 5 imagini, inclusiv originalul.', true);
    const run = epoch;
    lock(true);
    try {
      const images = await Promise.all(files.map(async file => {
      if (!['image/jpeg','image/webp','image/png'].includes(file.type)) throw Error('Alege un fișier JPG, PNG sau WebP.');
      if (file.size > 4194304) throw Error('Imaginea depășește 4 MB.');
      const image = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const photo = new Image();
      photo.src = image;
      await photo.decode();
      const error = model.photoError(photo.naturalWidth, photo.naturalHeight, file.size);
      if (error) throw Error(error);
      return image;
      }));
      if (run !== epoch) return;
      update(change ? model.editSlide(state, index, {image:images[0]}) :
        { ...state, slides: [...state.slides, ...images.map(image=>({image,copy:null}))] });
      select(change ? index : state.slides.length - 1);
    } catch (e) { if (run === epoch) notice(e.message || 'Imaginea nu poate fi citită.', true); }
    finally { if (run === epoch) lock(false); }
  };
  $('.he-switch').onclick = () => {
    update({ ...state, autoplay: !state.autoplay, interval: state.interval || 7 });
    $('.he-switch').setAttribute('aria-checked', String(state.autoplay));
    $('.he-timing label').hidden = !state.autoplay;
    $('.he-timing input').value = String(state.interval).replace('.',',');
    $('.he-timing input').removeAttribute('aria-invalid');
    preview();
  };
  $('.he-timing input').oninput = e => {
    const interval = model.parseSeconds(e.target.value);
    const invalid = interval<1 || interval>3600;
    e.target.setAttribute('aria-invalid',String(invalid));
    update({...state,interval});
    if (invalid) notice('Alege între 1 și 3600 de secunde, cu cel mult o zecimală.',true);
    preview();
  };
  const deleteSlide = n => ask('Ștergi imaginea ' + (n + 1) + '?', state.slides.length > 1 ?
    'Celelalte bannere își păstrează textele și butoanele.' : 'După salvare, site-ul va folosi imaginea originală și textele comune.', 'Șterge', () => {
      update(model.withSlides(state,state.slides.filter((_, i) => i !== n)));
      select(Math.max(0, Math.min(index - Number(n < index), state.slides.length - 1)));
    });
  $('.he-undo').onclick = () => ask('Renunți la modificări?', 'Vei reveni la ultima versiune salvată.', 'Revino', () => {
    update(original);
    select(0);
  });
  async function load() {
    const run = ++epoch;
    lock(true);
    $('.he-reload').hidden = true;
    notice('Se încarcă bannerele…');
    try {
      const result = await bridge.request();
      if (run !== epoch) return;
      original = model.check(result);
      update(original);
      $('.he-body').hidden = false;
      select(0);
    } catch {
      if (run === epoch) {
        $('.he-reload').hidden = false;
        notice('Nu am putut încărca bannerele. Verifică conexiunea.', true);
      }
    } finally { if (run === epoch) lock(false); }
  }
  $('.he-reload').onclick = () => state !== original ?
    ask('Reîncarci bannerele?', 'Modificările nesalvate vor fi pierdute.', 'Reîncarcă', load) : load();
  $('.he-save').onclick = async () => {
    if (busy || !window.AUTH?.isAdmin?.()) return;
    const run = epoch;
    const token = window.AUTH.getToken();
    lock(true);
    notice('Se salvează…');
    try {
      const result = await model.save(state, async body => {
        if (run !== epoch) throw Error('Sesiune închisă.');
        const res = await bridge.request(token, body);
        if (run === epoch && res.conflict) $('.he-reload').hidden = false;
        if (res.error) throw Error(res.error);
        return res;
      });
      if (run !== epoch) return;
      original = result;
      update(result);
      select(index);
      notice('Bannerele au fost salvate.');
    } catch (e) {
      if (run === epoch) notice(e.message || 'Verifică rețeaua și încearcă din nou.', true);
    } finally { if (run === epoch) { lock(false); $('.he-body').scrollTop = 0; } }
  };
  window.addEventListener('tab-change', e => {
    if (e.detail === 'shop-hero' && !busy && state === original && window.AUTH?.isAdmin?.()) load();
  });
  window.addEventListener('auth-change', () => {
    if (window.AUTH?.isAdmin?.()) return;
    epoch++;
    clearSample();
    hidePicker();
    $('dialog').close('cancel');
    simulator.close();
    lastDraft = original = state = null;
    $('.he-body').hidden = true;
    $('.he-strip').replaceChildren();
    $('.he-inline').replaceChildren();
    lock(false);
  });
})();
