const fonts = require('./delivery-fonts.json');

const defaults = {desktop_px:14, compact_px:12};
const valid = value => Number.isInteger(value) && value >= 10 && value <= 22;
function settings(value) {
  if (!value || !valid(value.desktop_px) || !valid(value.compact_px) ||
      !Number.isSafeInteger(value.revision) || value.revision < 0) return null;
  return {desktop_px:value.desktop_px, compact_px:value.compact_px, revision:value.revision};
}

// Only send public labels and artwork into the sandbox. Never expose the session.
function menuItems(rows) {
  const ids = new Set(rows.map(row => String(row.id)));
  return rows.filter(row => row.is_active !== false &&
    (!row.parent_id || !ids.has(String(row.parent_id)) || row.parent_id === row.id)).map(row => {
    const raw = String(row.name || '');
    const name = raw.length < 8 || raw !== raw.toUpperCase() ? raw :
      raw[0] + raw.slice(1).toLowerCase().replace(/\b(pc|usb|tv|led|ssd|psp|dji)\b/g, part => part.toUpperCase());
    const source = row.menu_icon_source ?? (row.icon_url ? 'icon' : 'thumbnail');
    const url = source === 'icon' ? row.icon_url : source === 'thumbnail' ? row.thumbnail_url : '';
    const tinted = source === 'icon' && row.icon_key;
    const animated = source === 'icon' && row.icon_motion_target !== 'navbar';
    return {name, url:/^https:\/\/cubisshop\.ro\//i.test(url) ? url : '',
      color:tinted ? row.icon_color === 'blue' ? 'blue' : 'black' : 'original',
      motion:animated && ['float','pulse','swing'].includes(row.icon_motion) ? row.icon_motion : 'none',
      trigger:['hover','auto'].includes(row.icon_motion_trigger) ? row.icon_motion_trigger : 'both'};
  });
}

async function reply(message, api) {
  if (message?.source !== 'cubis-mega' || !['load','save'].includes(message.type)) return null;
  const result = {source:'cubis-mega-app', type:message.type};
  try {
    if (message.type === 'load') {
      const data = await api.getMegaMenu();
      if (!Array.isArray(data?.categories)) throw new Error('Nu am putut încărca lista categoriilor.');
      return {...result, settings:settings(data.mega_menu), items:menuItems(data.categories)};
    }
    const next = settings(message.settings);
    if (!next) throw new Error('Alege dimensiuni între 10 și 22 px.');
    const saved = settings(await api.saveMegaMenuSettings(next));
    if (!saved || saved.revision !== next.revision + 1 ||
        saved.desktop_px !== next.desktop_px || saved.compact_px !== next.compact_px) {
      throw new Error('Salvarea nu a fost confirmată. Reîncarcă setările.');
    }
    return {...result,settings:saved};
  } catch (error) {
    return {...result,error:error?.message || 'Nu am putut accesa setările. Încearcă din nou.'};
  }
}

function editorHtml() {
  return `<!doctype html>
<html lang="ro"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src https://cubisshop.ro; base-uri 'none'; form-action 'none'">
<title>Mega Menu · Personalizare</title>
<style>
${fonts.style}
* {box-sizing:border-box}
:root {color:#0a2852;background:#f4f8fd;font:14px/1.5 Manrope,Arial,sans-serif;--blue:#0865d7;--line:#dce7f4;--muted:#56708e;--size:14px}
body,h1,h2,p {margin:0}
body {-webkit-text-size-adjust:100%}
button,input {font:inherit;touch-action:manipulation}
button {border:1px solid transparent;display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:40px;padding:0 12px;color:var(--blue);font-weight:650;cursor:pointer;background:transparent;border-radius:11px}
button:disabled {opacity:.48;cursor:default}
button:not(:disabled):hover {background:#e8f3ff}
:focus-visible {outline:3px solid #65adff;outline-offset:2px}
svg {fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none;width:18px;height:18px}
[hidden]{display:none!important}
main {max-width:940px;padding:26px 26px 50px;margin:auto}
header,.between,.actions,.step,.live {display:flex;align-items:center;gap:10px}
header,.between {justify-content:space-between}
header {margin-bottom:20px}
#back,#refresh,.step button {background:white;border-color:var(--line)}
#save {background:#0768df;color:white;padding:0 19px;box-shadow:0 4px 12px #0768df20}
#save:not(:disabled):hover {background:#075ac2}
.layout {display:grid;grid-template-columns:1fr 380px;gap:18px;align-items:start}
.card,.example {border:1px solid var(--line);border-radius:22px;background:#fff;box-shadow:0 8px 26px #20447206;min-width:0}
.card {padding:26px}
.heading {display:flex;align-items:center;gap:12px}
.heading i {padding:12px;border-radius:14px;color:var(--blue);background:#eaf4ff;display:flex}
.heading svg {width:23px;height:23px}
h1 {font-size:24px;letter-spacing:-.7px;line-height:1.2}
h2 {font-size:15px;font-weight:700}
.sub {color:var(--muted);margin:14px 0 20px;font-size:13px}
.choices {display:grid;grid-template-columns:1fr 1fr;padding:4px;background:#edf4fc;border-radius:14px;gap:4px}
.choices button {color:#536e8b;font-size:13px;min-height:44px;padding:5px}
.choices [aria-pressed=true] {background:white;color:var(--blue);box-shadow:0 1px 5px #143b651a;border-color:#dbe8f6}
#viewport {font-size:12px;margin:7px 0 19px;color:var(--muted);text-align:center}
.step {justify-content:space-between;gap:0;min-width:150px;border-radius:12px;background:#f5f9ff}
.step button {min-width:40px;padding:0}
output {color:#045eca;font-size:17px;font-weight:750;font-variant-numeric:tabular-nums}
input[type=range] {display:block;width:100%;margin:12px 0 0;height:34px;background:transparent;cursor:pointer;appearance:none;accent-color:#0865d7}
input::-webkit-slider-runnable-track {height:7px;border-radius:9px;background:linear-gradient(to right,#0568df,#1babe7 var(--percent),#e2edf8 var(--percent))}
input::-webkit-slider-thumb {appearance:none;height:22px;width:22px;border-radius:50%;border:4px solid white;margin-top:-7px;background:#0768df;box-shadow:0 0 0 1px #91bdf4,0 2px 6px #164f9340}
input:active::-webkit-slider-thumb {box-shadow:0 0 0 6px #0768df20}
.scale {font-size:12px;color:var(--muted);font-weight:600}
#reset {font-size:12px;padding:0 7px;min-height:30px}
#status {border-top:1px solid var(--line);margin-top:20px;padding-top:16px;font-size:13px;color:var(--muted)}
#status[data-error=true] {color:#a5362e}
.example {padding:16px 18px 20px}
.live {font-size:12px;font-weight:700;color:#08765d;padding:4px 10px;background:#e6f8f2;border-radius:30px;gap:6px}
.live:before {content:'';width:7px;height:7px;border-radius:100%;background:#15b487}
.stage {margin-top:16px;padding:16px 0;display:grid;justify-items:center;border-radius:16px;background:#f3f8fe}
.paper {padding:18px 0 18px 18px;width:min(100%,302px);background:white;border:1px solid var(--line);border-radius:22px;box-shadow:0 6px 20px #1739600a}
#rail {width:100%;max-height:min(65vh,640px);overflow:auto;padding-right:14px;border-right:1px solid #e6edf7;scrollbar-width:thin;color:#08265b}
#rail button {display:flex;text-align:left;justify-content:flex-start;align-items:center;min-height:60px;width:100%;gap:12px;padding:10px 12px;border:0;border-radius:14px;font:700 var(--size)/1.4 Manrope,Arial,sans-serif;overflow-wrap:anywhere;color:inherit}
#rail button:is(:hover,:focus-visible,.active) {background:#eaf5ff;color:#0065da}
#rail button span {min-width:0}
#rail img {width:25px;height:25px;flex:none;object-fit:contain}
#rail img.black {filter:brightness(0)}
#rail img.blue {filter:url(#blue)}
#rail svg {width:16px;height:16px;margin-left:auto}
#rail .all {color:#006ae6;margin-top:6px;border-top:1px solid var(--line);border-radius:0}
#rail .all svg {margin:0;width:32px;height:32px;padding:5px}
.compact .paper {width:min(100%,260px)}
.compact #rail button {padding-inline:8px;gap:8px}
@media (prefers-reduced-motion:no-preference) {
 #rail img:not([data-trigger=hover]) {animation:var(--effect) .92s ease-in-out}
 #rail button:is(:hover,:focus-visible,:active) img:not([data-trigger=auto]) {animation:var(--effect) .92s ease-in-out, var(--effect) .92s ease-in-out}
}
@keyframes float {50%{transform:translateY(-12%)}}
@keyframes pulse {50%{transform:scale(1.13)}}
@keyframes swing {25%{transform:rotate(-12deg)}75%{transform:rotate(12deg)}}
@media(max-width:820px) {
 main {max-width:520px;padding:12px 12px 32px}
 header {margin-bottom:12px}
 .layout {grid-template-columns:minmax(0,1fr);gap:12px}
 .card,.example {padding:16px;border-radius:17px}
 .heading i {padding:9px}
 h1 {font-size:20px}
 .sub {margin:9px 0 12px}
 #viewport {margin:5px 0 10px}
 #status {margin-top:10px;padding-top:9px;font-size:12px}
 #refresh,.step button {min-width:38px;padding:0}
 #save {padding:0 12px}
 #back {padding:0 8px;font-size:13px}
 .actions {gap:6px}
 .between {gap:4px}
 .stage {margin-top:10px;padding:8px 0}
 .step {min-width:132px}
 .choices button {font-size:12px}
 #rail {max-height:430px}
}
@media(max-width:365px) {
 main {padding:8px}
 .card {padding:12px}
 .example {padding:11px 6px}
 .stage {padding:0}
 #save svg {display:none}
}
</style></head>
<body>
<svg width="0" height="0" style="position:absolute;width:0;height:0"><defs>
<filter id="blue" color-interpolation-filters="sRGB"><feFlood flood-color="#006ae6"/><feComposite in2="SourceAlpha" operator="in"/></filter>
</defs></svg>
<main>
<header>
 <button id="back"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>Personalizare</button>
 <div class="actions">
  <button id="refresh" title="Reîncarcă" aria-label="Reîncarcă"><svg viewBox="0 0 24 24"><path d="M20 5v6h-6M4 19v-6h6M5 8a8 8 0 0 1 15 3M4 13a8 8 0 0 0 15 3"/></svg></button>
  <button id="save" disabled><svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>Salvează</button>
 </div>
</header>
<div class="layout">
 <section class="card">
  <div class="heading"><i><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M10 4v16M6 9h1m-1 4h1m-1 4h1"/></svg></i><h1>Mega Menu</h1></div>
  <p class="sub">Ajustează textul din coloana stângă, inclusiv „Toate produsele”. Meniul de pe telefon rămâne neschimbat.</p>
  <div class="choices" role="group" aria-label="Lățimea ecranului">
   <button id="desktop" aria-pressed="true"><svg viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4M8 21h8"/></svg>Desktop</button>
   <button id="compact" aria-pressed="false"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="13" rx="2"/><path d="M2 20h20"/></svg>Laptop</button>
  </div>
  <p id="viewport"></p>
  <div class="between"><h2><label for="size">Mărime text</label></h2>
   <div class="step"><button id="minus" aria-label="Micșorează textul"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>
    <output id="value" for="size"></output>
    <button id="plus" aria-label="Mărește textul"><svg viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></svg></button>
   </div>
  </div>
  <input id="size" type="range" min="10" max="22" step="1">
  <div class="between scale"><span>10 px</span><button id="reset"></button><span>22 px</span></div>
  <p id="status" role="status"></p>
  <div id="confirm" hidden><p>Renunți la modificările nesalvate?</p><button id="stay">Continuă editarea</button><button id="discard">Renunță</button></div>
 </section>
 <section class="example">
  <div class="between"><h2>Previzualizare</h2><span class="live">În timp real</span></div>
  <div class="stage"><div class="paper"><div id="rail"></div></div></div>
 </section>
</div>
</main>
<script>
const $=id=>document.getElementById(id);
const defaults=${JSON.stringify(defaults)}, channel='cubis-mega';
let saved=null, draft={...defaults}, screenKey='desktop_px', busy=false, action=null;
const send=type=>{
 const data={source:channel,type};
 if(type==='save') data.settings=draft;
 if(type==='dirty') data.value=dirty()||busy;
 if(window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(data));
 else window.parent.postMessage(data,'*');
};
function dirty(){
 const base=saved||defaults;
 return base.desktop_px!==draft.desktop_px||base.compact_px!==draft.compact_px;
}
function setStatus(text,error=false){
 $('status').textContent=text;
 $('status').dataset.error=String(error);
}
function paint(){
 const compact=screenKey==='compact_px', size=draft[screenKey];
 document.body.classList.toggle('compact',compact);
 $('desktop').setAttribute('aria-pressed',String(!compact));
 $('compact').setAttribute('aria-pressed',String(compact));
 $('viewport').textContent=compact?'Ecrane de la 901 la 1280 px':'Ecrane de peste 1280 px';
 $('rail').style.setProperty('--size',size+'px');
 $('size').value=size;
 $('size').setAttribute('aria-valuetext',size+' pixeli');
 $('size').style.setProperty('--percent',((size-10)/12*100)+'%');
 $('value').textContent=size+' px';
 $('reset').textContent='Implicit · '+defaults[screenKey]+' px';
 $('size').disabled=$('refresh').disabled=busy;
 $('minus').disabled=busy||size<=10;
 $('plus').disabled=busy||size>=22;
 $('reset').disabled=busy||size===defaults[screenKey];
 $('save').disabled=busy||!saved||!dirty();
 send('dirty');
 if(!busy && saved) setStatus(dirty()?'Modificări nesalvate':'Dimensiuni salvate · '+saved.desktop_px+' px / '+saved.compact_px+' px');
}
function setSize(value){
 if(busy)return;
 draft[screenKey]=Math.min(22,Math.max(10,value));
 $('confirm').hidden=true;
 paint();
}
function load(){
 busy=true;paint();setStatus('Se încarcă meniul…');send('load');
}
function leave(next){
 if(busy && saved)return;
 if(!dirty())return next();
 action=next;$('confirm').hidden=false;
}
$('back').onclick=()=>leave(()=>send('back'));
$('refresh').onclick=()=>leave(load);
$('stay').onclick=()=>{$('confirm').hidden=true;};
$('discard').onclick=()=>{$('confirm').hidden=true;action?.();};
$('desktop').onclick=()=>{screenKey='desktop_px';paint();};
$('compact').onclick=()=>{screenKey='compact_px';paint();};
$('size').oninput=e=>setSize(Number(e.target.value));
$('minus').onclick=()=>setSize(draft[screenKey]-1);
$('plus').onclick=()=>setSize(draft[screenKey]+1);
$('reset').onclick=()=>setSize(defaults[screenKey]);
$('save').onclick=()=>{busy=true;$('confirm').hidden=true;paint();setStatus('Se salvează…');send('save');};
function draw(items){
 const rail=$('rail');rail.replaceChildren();
 for(const item of items) {
  const row=document.createElement('button');
  if(!rail.children.length)row.className='active';
  if(item.url){
   const image=document.createElement('img');image.alt='';image.className=item.color;
   image.style.setProperty('--effect',item.motion);image.dataset.trigger=item.trigger;
   image.onerror=()=>image.remove();image.src=item.url;row.append(image);
  }
  const label=document.createElement('span');label.textContent=item.name;row.append(label);
  row.insertAdjacentHTML('beforeend','<svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>');
  row.onmouseenter=row.onclick=row.onfocus=()=>{rail.querySelector('.active')?.classList.remove('active');row.classList.add('active');};
  rail.append(row);
 }
 rail.insertAdjacentHTML('beforeend','<button class="all" type="button"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>Toate produsele</button>');
}
function receive(event){
 if(event.source&&event.source!==window.parent)return;
 let data=event.data;
 if(typeof data==='string'){try{data=JSON.parse(data);}catch{return;}}
 if(data?.source!=='cubis-mega-app')return;
 if(data.type==='back')return $('back').click();
 if(!busy || !['save','load'].includes(data.type))return;
 busy=false;
 if(data.error){paint();setStatus(data.error,true);return;}
 saved=data.settings;draft={...(saved||defaults)};
 if(data.items)draw(data.items);
 paint();
 if(!saved)setStatus('Previzualizare disponibilă. Salvarea necesită actualizarea API-ului.');
 else if(data.type==='save')setStatus('Dimensiunile au fost salvate.');
}
window.addEventListener('message',receive);
document.addEventListener('message',receive);
load();
</script></body></html>`;
}

module.exports = {editorHtml,reply,menuItems};
