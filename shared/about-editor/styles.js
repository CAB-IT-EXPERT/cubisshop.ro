// The text and actions are shared. Only appearance can be overridden on a device.
function chooseScope() {
  openModal('Stiluri pe dispozitive','<p>Alege unde se aplică formatarea textului și stilul secțiunii. Textul, imaginile și acțiunile rămân comune.</p><div id="devices"></div><p>Mobil se aplică până la 740 px. Un stil specific are prioritate față de cel comun. Folosește „Șterge stilul” ca să revii la stilul comun pentru textul selectat.</p>');
  for (const [k,name] of Object.entries(modes)) {
    const b = button(null,name,k === 'mobile' ? 'phone' : k === 'desktop' ? 'desktop' : 'type',true);
    b.setAttribute('aria-pressed',String(k === scope));
    b.onclick = () => { scope = k; modal.close(); render(); reveal(); };
    $('#devices').append(b);
  }
}
function layoutPatch(changes, reset = false) {
  if (scope === 'all') return changes;
  const custom = { ...current()[scope] };
  const draft = view.stylesFor(current(),scope);
  for (const [key,value] of Object.entries(changes)) {
    if (value === undefined || value === current()[key]) delete custom[key];
    else if (draft[key] !== value) custom[key] = value;
  }
  return { [scope]:reset || !Object.keys(custom).length ? undefined : custom };
}
const styleKeys = ['font','weight','italic','underline','strike','bold','color','size','mark','tracking','casing'];
function currentStyle() {
  const part = view.stylesFor(styleAt(selected.start),scope);
  return Object.fromEntries(styleKeys.filter(k => part[k] !== undefined).map(k => [k,part[k]]));
}
function typography() {
  const style = currentStyle();
  const base = getComputedStyle(fieldNode());
  const sample = view.plain(fieldRuns()).slice(...textRange()).trim().slice(0,50) || 'Povestea noastră';
  openModal('Font și stil',[
    '<div class="type-specimen"><span></span></div>',
    '<div class="choices" id="families"></div>',
    '<div class="flex"><label>Grosime<select id="weight"><option value="">Automată</option><option value="400">Normal · 400</option><option value="500">Mediu · 500</option><option value="600">Semialdin · 600</option><option value="700">Aldin · 700</option><option value="800">Extra · 800</option></select></label>',
    '<label>Litere<select id="casing"><option value="none">Originale</option><option value="uppercase">MAJUSCULE</option><option value="lowercase">minuscule</option><option value="capitalize">Inițiale Mari</option></select></label></div>',
    '<label><span class="photo-label">Spațiu între litere<output id="tracking-value"></output></span><input id="tracking" type="range" min="-20" max="100"></label>',
    '<div class="flex"><button id="slant" type="button"><em>Cursiv</em></button><button type="button" class="outline" id="reset-font">Automat</button></div>',
    '<p id="type-tip"></p>',
  ].join(''),() => {
    modal.close();
    format(patch);
  },'Aplică','type-modal');
  const patch = {};
  const specimen = $('.type-specimen span');
  specimen.textContent = sample;
  $('#type-tip').textContent = modes[scope] + ' · ' + (selected.end > selected.start ? 'Text selectat' : 'Întregul câmp') + '. Fonturile de sistem pot varia pe dispozitive.';
  $('#weight').value = style.weight || (style.bold === undefined ? '' : style.bold ? 800 : 400);
  $('#casing').value = style.casing || 'none';
  $('#tracking').value = style.tracking || 0;
  function refresh() {
    const display = { ...style,...patch };
    specimen.style.cssText = '';
    specimen.style.fontWeight = base.fontWeight;
    specimen.style.letterSpacing = base.letterSpacing;
    view.styleRun(specimen.style,{ ...display, size:undefined, mark:undefined, color:undefined });
    for (const b of $$('#families button')) b.setAttribute('aria-pressed',String(b.dataset.font === (display.font || 'sans')));
    $('#tracking-value').textContent = display.tracking == null ? 'Automat' : display.tracking / 10 + ' px';
    $('#slant').setAttribute('aria-pressed',String(!!display.italic));
  }
  for (const [key,label] of Object.entries(fontNames)) {
    const b = button(null,label,null,true);
    b.style.fontFamily = view.fonts[key];
    b.dataset.font = key;
    b.onclick = () => { patch.font = key; refresh(); };
    $('#families').append(b);
  }
  $('#weight').onchange = e => { patch.weight = Number(e.target.value) || undefined; patch.bold = undefined; refresh(); };
  $('#tracking').oninput = e => { patch.tracking = Number(e.target.value); refresh(); };
  $('#casing').onchange = e => { patch.casing = e.target.value; refresh(); };
  $('#slant').onclick = () => { patch.italic = !(patch.italic ?? style.italic); refresh(); };
  $('#reset-font').onclick = () => {
    modal.close();
    format({ font:undefined, weight:undefined, bold:undefined, italic:undefined, tracking:undefined, casing:undefined });
  };
  refresh();
}
function presets() {
  const saved = page.presets || [];
  const style = currentStyle();
  const base = getComputedStyle(fieldNode());
  if (!style.size) style.size = Math.min(96,Math.max(10,Math.round(parseFloat(base.fontSize))));
  if (!style.weight && style.bold === undefined) style.weight = Math.min(800,Math.max(400,Math.round(Number(base.fontWeight)/100)*100));
  if (!style.color) style.color = '#' + base.color.match(/\d+/g).slice(0,3).map(v => Number(v).toString(16).padStart(2,'0')).join('');
  openModal('Stilurile mele',[
    '<p>Aplică un stil textului selectat sau salvează aspectul de la începutul selecției pentru a-l refolosi.</p>',
    '<div class="stack" id="saved-styles"></div><label>Nume stil<input maxlength="40" id="preset-name" placeholder="De exemplu, Titlu de categorie"></label>',
  ].join(''),() => {
    const name = $('#preset-name').value.trim();
    if (!name) return invalid('Dă un nume stilului.');
    const others = saved.filter(s => s.name !== name);
    if (others.length >= 24) return invalid('Poți păstra cel mult 24 de stiluri.');
    change({ ...page, presets:[...others,{ name,style }] });
    notify('Stilul a fost adăugat în pagină.');
  },'Păstrează stilul');
  for (const preset of saved) {
    const line = document.createElement('div');
    line.className = 'stack-row';
    const b = button(null,preset.name,null,true);
    b.className = 'entry';
    const sample = document.createElement('span');
    sample.textContent = 'Aa';
    view.styleRun(sample.style,{ ...preset.style,size:20 });
    b.prepend(sample);
    b.onclick = () => { modal.close(); format({ ...Object.fromEntries(styleKeys.map(k => [k,undefined])), ...preset.style }); };
    const remove = button(null,'Șterge stilul','trash');
    remove.onclick = () => { change({ ...page, presets:saved.filter(p => p !== preset) }); presets(); };
    line.append(b,remove);
    $('#saved-styles').append(line);
  }
  $('#saved-styles').hidden = !saved.length;
  $('#preset-name').oninput = e => { accept.textContent = saved.some(p => p.name === e.target.value.trim()) ? 'Actualizează stilul' : 'Păstrează stilul'; };
}

function customCss() {
  const draft = { all:'', mobile:'', desktop:'', ...page.css };
  let tab = scope, size = scope === 'mobile' || (scope === 'all' && main.clientWidth < 740) ? 'mobile' : 'desktop';
  let root, timer;
  openModal('CSS personalizat',[
    '<div class="code-tools">',
      '<p>Se aplică doar conținutului din „Despre noi”. Meniul, newsletterul și subsolul sunt separate.</p>',
      '<div id="devices"></div>',
      '<textarea id="code" rows="9" maxlength="8000" spellcheck="false" aria-label="Reguli CSS" placeholder=".titlu { color: #075be7; }"></textarea>',
      '<div class="stack-row"><button type="button" class="light" id="example">Inserează exemplu</button><span class="space"></span><output id="css-length"></output></div>',
      '<details><summary>Clase și proprietăți disponibile</summary><p id="tokens"></p><p id="properties"></p><p>Combină clasele prin spațiu sau virgulă. Poți folosi :hover, culori, fonturi locale, spațiere, dimensiuni, margini, umbre și degradeuri. Nu sunt acceptate resurse externe sau reguli cu @. Pentru o secțiune anume, dă-i un nume în opțiunile ei.</p></details>',
    '</div>',
    '<div class="code-preview"><div class="stack-row">Previzualizare<span class="space"></span><button type="button" id="css-mobile" aria-label="Vezi pe mobil"></button><button type="button" id="css-desktop" aria-label="Vezi pe desktop"></button></div>',
      '<div id="css-preview"><div id="css-paper" inert></div></div></div>',
  ].join(''),() => {
    for (const key of Object.keys(modes)) {
      try { view.compileCss(draft[key],'ab-check',true); }
      catch (err) { show(key); return invalid(modes[key] + ' · ' + err.message); }
    }
    change({ ...page, css:draft });
    render();
  },'Aplică CSS','code-modal');
  const box = $('#code'), paper = $('#css-paper'), frame = $('#css-preview');
  const names = page.blocks.filter(block => block.name).map(block => 'bloc-' + block.name);
  $('#tokens').textContent = [...view.classNames,...names].map(k => '.' + k).join('   ');
  $('#properties').textContent = [...view.allowedProperties].join(' · ');
  function refresh() {
    if (!modal.open || !paper.isConnected) return;
    try {
      for (const key of ['all',size]) view.compileCss(draft[key],'ab-check',true);
      view.applyCss(root,draft,size);
      $('#invalid').hidden = true;
    } catch (e) { invalid(e.message); }
  }
  function resize() {
    const width = size === 'mobile' ? 390 : 1200;
    paper.style.width = width + 'px';
    paper.style.padding = size === 'mobile' ? '16px' : '0';
    paper.style.zoom = String(Math.min(1,frame.clientWidth/width));
  }
  function draw() {
    $('#css-mobile').setAttribute('aria-pressed',String(size === 'mobile'));
    $('#css-desktop').setAttribute('aria-pressed',String(size === 'desktop'));
    resize();
    root = view.render(paper,page,{ ...options,device:size });
    refresh();
  }
  function show(key) {
    tab = key;
    if (key !== 'all') size = key;
    box.value = draft[key];
    $('#css-length').textContent = box.value.length + ' / 8000';
    for (const b of $$('#devices button')) b.setAttribute('aria-pressed',String(b.dataset.mode === key));
    draw();
  }
  for (const [k,name] of Object.entries(modes)) {
    const b = button(null,name,null,true);
    b.dataset.mode = k;
    b.onclick = () => show(k);
    $('#devices').append(b);
    if (k === 'all') continue;
    const toggle = $('#css-' + k);
    toggle.append(view.symbol(k === 'mobile' ? 'phone' : 'desktop'));
    toggle.onclick = () => { size = k; draw(); };
  }
  box.oninput = () => {
    draft[tab] = box.value;
    $('#css-length').textContent = box.value.length + ' / 8000';
    clearTimeout(timer);
    timer = setTimeout(refresh,100);
  };
  $('#example').onclick = () => {
    box.value += (box.value ? '\n' : '') + '.coperta .titlu {\n  color: #0853b6;\n  letter-spacing: -0.03em;\n}\n.buton {\n  border-radius: 32px !important;\n}\n';
    box.oninput();
  };
  show(tab);
  const observer = new ResizeObserver(resize);
  observer.observe(frame);
  releaseDialog = () => { clearTimeout(timer); observer.disconnect(); };
}
