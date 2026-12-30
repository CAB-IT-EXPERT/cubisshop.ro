const fonts = require('./delivery-fonts.json');

// The editor never receives a session token and cannot choose an HTTP endpoint.
const intents = new Set(['list','create','edit','history','pause','resume','revoke','rotate']);
async function reply(message, api) {
  if (message?.source !== 'cubis-keys' || !Number.isSafeInteger(message.seq)) return null;
  const response = {source:'cubis-keys-app',seq:message.seq};
  try {
    if (message.type === 'copy' && /^cubis_[a-f0-9]{64}$/.test(message.text)) {
      await api.copy(message.text);
      return {...response,value:{ok:true}};
    }
    if (message.type !== 'request' || !intents.has(message.body?.intent)) return null;
    const value = await api.automationKeys(message.body);
    if (message.body.intent === 'list' && (!Array.isArray(value?.catalog) || !Array.isArray(value?.keys))) {
      throw new Error('Actualizează API-ul magazinului pentru a folosi cheile.');
    }
    return {...response,value};
  } catch (error) {
    return {...response,error:error?.message || 'Cererea nu a putut fi finalizată. Verifică legătura cu magazinul.'};
  }
}

function editorHtml() {
  return String.raw`<!doctype html>
<html lang="ro"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'">
<title>API și chei · Cubis Shop</title>
<style>
${fonts.style}
*{box-sizing:border-box}[hidden]{display:none!important}
:root{--ink:#112f52;--blue:#065edb;--muted:#516f8d;--line:#dce7f3;--soft:#edf5ff;--green:#00775b;--red:#b82e48;font:14px/1.5 Manrope,Arial,sans-serif;background:#f4f8fd;color:var(--ink);-webkit-text-size-adjust:100%}
body,h1,h2,h3,p{margin:0}body{overflow-wrap:anywhere}
main{width:min(1060px,100%);margin:auto;padding:20px 30px 38px}
h1{font-size:clamp(23px,3vw,30px);letter-spacing:-.04em;font-weight:750}
h2{font-size:18px;font-weight:730;letter-spacing:-.03em}h3{font-size:15px;letter-spacing:-.01em}p,small{color:var(--muted)}small{font-size:12px;display:block}
strong,b{font-weight:700}svg{width:19px;height:19px;flex-shrink:0;vertical-align:middle}
button,input,select{font:inherit;color:inherit;touch-action:manipulation}
button,.button{background:white;border:1px solid var(--line);font-size:13px;font-weight:680;cursor:pointer;min-height:40px;padding:8px 14px;display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:11px;transition:background .16s,box-shadow .16s,color .16s}
button:hover{background:#f1f7ff;color:var(--blue)}button:active{transform:translateY(1px)}:focus-visible{outline:3px solid #6ab4ff;outline-offset:3px}
button.primary{color:white;background:linear-gradient(112deg,#1178ee,#0554d7);border:0;box-shadow:0 5px 13px #0065df26}button.primary:hover{box-shadow:0 5px 16px #0664d949}
button.plain{color:var(--blue);background:transparent;border-color:transparent;padding-inline:5px}
button.danger{color:var(--red)}button[disabled]{opacity:.5;pointer-events:none}
.row,.split,.actions,nav{display:flex;align-items:center;gap:12px}.split,nav{justify-content:space-between}.row>*,.split>*{min-width:0}.actions{gap:7px;flex-wrap:wrap}
nav{margin-bottom:14px}nav button{min-height:36px}.box{border:1px solid var(--line);background:#fff;border-radius:18px;padding:20px;box-shadow:0 4px 15px #1a4f8605}
.mark{width:42px;height:42px;display:inline-flex;align-items:center;justify-content:center;flex:none;border-radius:13px;background:var(--soft);color:var(--blue)}.mark svg{width:22px;height:22px}
header{margin-bottom:24px}header.box{position:relative;overflow:hidden;padding:24px;background:radial-gradient(ellipse at right top,#cdf6ff,transparent 58%),linear-gradient(130deg,#fff 28%,#e0efff);border-color:#d1e4fa}
header .mark{background:#075ed8;color:#fff;box-shadow:0 6px 16px #126be62b;width:52px;height:52px;border-radius:16px}
header .mark svg{width:26px;height:26px}header p{max-width:550px;margin-top:3px}
.section{margin:22px 0 11px}.section h2{display:flex;gap:9px;align-items:center}
.bulk{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.bulk .actions{margin-left:auto}
.bulk button{min-height:38px;padding:8px 11px;gap:7px}
.bulk [data-do=all]{color:var(--blue);border-color:#bdd9ff;background:#f2f8ff}
.bulk [data-do=all]:hover{background:#e5f1ff}
.bulk [data-do=all]:disabled{color:var(--green);background:#e6f9f4;border-color:#a6e2d3;opacity:1}
.bulk button svg{width:17px;height:17px}
.reviewList{border:1px solid var(--line);border-radius:13px;margin:12px 0;overflow:auto;max-height:34vh;overscroll-behavior:contain}
.reviewList details+details{border-top:1px solid var(--line)}
.reviewList summary{display:flex;align-items:center;gap:6px;padding:10px 12px;font-size:13px;font-weight:650;cursor:pointer;background:#f7fbff;list-style:none}
.reviewList summary::-webkit-details-marker{display:none}
.reviewList summary svg{width:15px;height:15px;color:var(--blue)}
.reviewList details[open] summary svg{transform:rotate(90deg)}
.reviewList .record{margin:0 12px}
.reviewList .tag{margin-left:auto}
@media(max-width:520px){.section.bulk{gap:7px}.bulk .actions{display:grid;grid-template-columns:1fr 1fr;width:100%;gap:6px}.section.bulk button{padding:8px 3px;min-height:42px;font-size:13px}.section.bulk button svg{width:15px}.dock strong{font-size:13px}}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.template{text-align:left;align-items:stretch;flex-direction:column;justify-content:start;padding:17px;border-radius:16px;gap:5px;font-weight:500;box-shadow:0 3px 13px #082c5805}
.template:hover{background:white;border-color:#94c8fb;box-shadow:0 6px 20px #2c77c516}.template .split{color:var(--blue);margin-bottom:6px}.template strong{font-size:15px}
.teal{background:#e2f9f4;color:#008369}.navy{color:#335488;background:#ecf0fc}
.tag{display:inline-flex;gap:6px;align-items:center;font-size:12px;line-height:20px;padding:2px 9px;border-radius:20px;background:var(--soft);color:var(--blue);font-weight:650;white-space:nowrap;flex-shrink:0}
.ok{color:var(--green);background:#e4f8f2}.warn{background:#fff3de;color:#975500}.off{color:#53647d;background:#edf1f6}
.key{margin:10px 0}.key .split{flex-wrap:wrap}.key h3{font-size:16px}.key .actions{margin-top:14px;border-top:1px solid var(--line);padding-top:12px}.meta{display:flex;gap:6px 16px;flex-wrap:wrap;font-size:12px;color:var(--muted);margin-top:12px}
.empty{border:1px dashed #bbd4ed;background:#ffffffb8;border-radius:16px;padding:18px;gap:14px}
.hint{background:#e7f2ff;color:#315d93;font-size:13px;padding:13px 15px;border-radius:13px;margin:14px 0;display:flex;gap:10px;align-items:flex-start}
.notice{color:#944715;background:#fff2df}.error{background:#ffedf1;color:var(--red)}
#feedback:empty{display:none}#feedback{position:sticky;top:8px;z-index:6;box-shadow:0 4px 14px #22406a14}
label.field{display:grid;gap:6px;color:#2d4d70;font-size:13px;font-weight:650}
input:not([type=checkbox]),select{min-height:44px;border:1px solid #ccdcef;background:#fbfdff;border-radius:10px;padding:8px 12px;width:100%;font-weight:500;font-size:14px;min-width:0}
input[type=checkbox]{appearance:auto;width:20px;height:20px;accent-color:var(--blue);flex-shrink:0;margin:0;cursor:pointer}
.fields{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:14px}
.filter{display:flex;align-items:center;position:relative;flex:1}.filter svg{position:absolute;left:13px;color:var(--muted)}.filter input[type=search]{padding-left:41px;background:white}
.tools{margin:12px 0;gap:8px}.tools button.active{background:#e1efff;color:var(--blue);border-color:#97bdff}
.group{margin:9px 0;padding:0;overflow:hidden;border-radius:15px}
.group>button{width:100%;background:#fff;min-height:58px;border:none;border-radius:0;text-align:left;justify-content:space-between;padding:11px 15px;font-size:14px}
.group>button:hover{background:#f7fbff}.group .mark{width:34px;height:34px;border-radius:10px}.group .mark svg{width:18px;height:18px}
.group .arrow{color:var(--muted)}.group.open .arrow{transform:rotate(90deg)}
.choice{display:flex;align-items:flex-start;gap:11px;cursor:pointer;padding:12px 17px;border-top:1px solid #e8eef6;font-size:13px;font-weight:550}
.choice:has(input:checked){background:#f0f7ff;color:#0a509f}.choice:hover{background:#f5faff}
.choice .risk{color:#a6610b;width:16px;height:16px;margin-left:auto;margin-top:2px}.choice small{margin-top:3px;font-size:11px;font-weight:500}
.dock{position:sticky;bottom:0;padding:13px 16px calc(13px + env(safe-area-inset-bottom));margin:15px 0 0;background:#fffffffa;box-shadow:0 -6px 22px #11355b0b;border:1px solid var(--line);border-radius:16px}
.dock strong{color:var(--blue)}.dock .primary{min-height:44px}
dialog{background:white;border-radius:20px;border:1px solid var(--line);padding:22px;color:var(--ink);width:min(480px,94vw);max-height:88vh;box-shadow:0 24px 80px #04295b40}
dialog::backdrop{background:#09284863;backdrop-filter:blur(4px)}dialog p{margin:12px 0}dialog .actions{justify-content:flex-end;margin-top:16px}dialog .choice{padding:10px 0}
code,pre{font:13px/1.6 Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;background:#f1f6fd;color:#234c78;padding:9px;border-radius:9px;display:block;margin:8px 0}pre{user-select:text}
.record{padding:10px 0;border-bottom:1px solid var(--line);font-size:13px}.record:last-child{border:0}.guide h3{margin:18px 0 4px}
#token{font-family:monospace;background:#eff6ff}body.busy button,body.busy input{pointer-events:none}body.busy{cursor:progress}
@media(min-width:850px){.choice{font-size:14px}.groupRows{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.groupRows .choice:nth-child(even){border-left:1px solid var(--line)}}
@media(max-width:680px){main{padding:10px 12px 24px}header.box{padding:17px;align-items:stretch;flex-direction:column}.box:not(.group){padding:15px}.grid,.fields{grid-template-columns:1fr;gap:9px}.template{padding:13px;gap:1px;display:grid;grid-template-columns:44px minmax(0,1fr) 16px;align-items:center;column-gap:11px}.template .split{display:contents}.template .mark{grid-row:1/3;grid-column:1}.template .split>svg{grid-column:3;grid-row:1/3}.template strong,.template small{grid-column:2}.section{margin-top:18px}header .mark{width:43px;height:43px}header p{font-size:13px}nav{margin-bottom:8px}.key .actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.key .actions button{padding:9px 5px;gap:6px;font-size:13px}.key .actions button:last-child:nth-child(odd){grid-column:1/-1}.tools{flex-wrap:wrap}.tools .filter{flex-basis:100%}.tools button{width:100%;min-height:35px}.group>button{padding:10px 11px}.choice{padding:13px 12px}.dock{margin-inline:-5px;padding:11px 12px calc(11px + env(safe-area-inset-bottom));gap:8px}.dock button{padding-inline:10px}input:not([type=checkbox]),select{font-size:16px}.dock small{font-size:11px}.key .mark{display:none}.key .split{gap:8px}.key .row{max-width:100%}dialog{padding:17px}.section h2{font-size:17px}.section button{padding:4px;gap:4px}.group .row{gap:8px}.group .tag{padding:1px 7px}.key .actions button svg{width:16px}.key .actions button.danger{flex-basis:100%}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
</style></head>
<body><main><nav><button id="back" class="plain">Înapoi</button><button id="guide">Cum conectez?</button></nav>
<div id="feedback" role="status" aria-live="polite"></div><div id="view"><div class="box">Se încarcă lista cheilor…</div></div></main>
<dialog id="modal" aria-labelledby="modalHeading"></dialog>
<script>
'use strict';
const $=id=>document.getElementById(id);
const view=$('view'),modal=$('modal'),feedback=$('feedback');
const paths={
 key:'M21 8a5 5 0 1 0-9.65 1.84L3 18.2V22h4v-3h3v-3h2l3.1-3.1A5 5 0 0 0 21 8ZM17 7h.01',
 copy:'M9 9h12v12H9zM15 5V3H3v12h2',back:'M19 12H5m7-7-7 7 7 7',
 right:'m9 6 6 6-6 6',plus:'M5 12h14M12 5v14',check:'m5 12 4 4 10-10',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5m0-9v.3',
 package:'m3 7 9-5 9 5v10l-9 5-9-5V7Zm0 0 9 5 9-5M12 12v10M7 5l9 5v4',
 tag:'M3 3h10l9 9-10 10-9-9V3ZM8 8h.1',
 tune:'M4 6h5m5 0h6M4 18h10m5 0h1M9 3v6h5V3zM14 15v6h5v-6z',
 shield:'M12 2 4 5v6c0 5 3 8 8 11 5-3 8-6 8-11V5zM9 12l2 2 4-5',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 search:'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2 6 6 6',
 history:'M3 5v5h5m-5 0a9 9 0 1 1 2 8M12 7v5l3 2',
 pause:'M7 5v14M17 5v14',play:'M6 4v16l13-8Z',close:'M6 6l12 12M6 18 18 6',
 trash:'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15m-9 4v6m4-6v6',
 edit:'m3 16 13-13 5 5L8 21H3ZM13 6l5 5',
 refresh:'M20 5v5h-5m5 0a8 8 0 1 0-2 8',book:'M12 6v15M3 4q5-2 9 2 4-4 9-2v15q-4-2-9 2-4-4-9-2Z',
 users:'M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM3 20v-1a7 6 0 0 1 14 0v1M17 4q5 3 0 6m2 3q4 2 3 7',
 download:'M4 16v5h16v-5M12 3v13m-5-5 5 5 5-5',
 database:'M3 6a9 4 0 1 0 18 0 9 4 0 1 0-18 0ZM3 6v12a9 4 0 0 0 18 0V6M3 12a9 4 0 0 0 18 0',
 wallet:'M4 7h16v14H4a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3h12v4M21 11h-7v6h7z',
 file:'M6 2h8l5 5v15H5V2ZM14 2v6h5M9 12h6m-6 5h4'
};
const icon=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(paths[name]||paths.file)+'"/></svg>';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const mark=(name,color='')=>'<span class="mark '+color+'">'+icon(name)+'</span>';
const btn=(id,label,pic,style='')=>'<button type="button" class="'+style+'" data-do="'+id+'">'+(pic?icon(pic):'')+esc(label)+'</button>';
const hint=(message,style='')=>'<div class="hint '+style+'">'+icon('info')+'<span>'+esc(message)+'</span></div>';
const tag=(label,style='')=>'<span class="tag '+style+'">'+esc(label)+'</span>';
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const date=raw=>raw?new Date(raw.replace(' ','T')+'Z').toLocaleString('ro-RO',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'';
const presets=[
 ['package','De împachetat','Produse, cantități și livrare. Fără nume, adrese sau sume.',['packingList'],'teal'],
 ['tag','Produse în lucru','Citește catalogul și creează produse cu poze. Tu alegi când le publici.',['listCategories','listManufacturers','listBrands','listProductOptions','getProduct','createProduct','manageProductImages'],''],
 ['tune','Aleg eu permisiunile','Pornești fără acces. Alegi exact ce poate face aplicația. ',[],'navy']
];
let keys=[],catalog=[],draft=null,selectedOnly=false,expanded=new Set(),pending=null,seq=0,secret='',busy=false;
const send=message=>{
 const packet={source:'cubis-keys',...message};
 if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify(packet));
 else window.parent.postMessage(packet,'*');
};
function receive(event){
 if(!window.ReactNativeWebView && event.source!==window.parent)return;
 let msg=event.data;
 if(typeof msg==='string'){try{msg=JSON.parse(msg)}catch{return}}
 if(msg?.source!=='cubis-keys-app')return;
 if(msg.type==='back'){back();return}
 if(!pending||msg.seq!==pending.seq)return;
 const p=pending;pending=null;clearTimeout(p.timer);
 if(msg.error)p.reject(new Error(msg.error));else p.resolve(msg.value);
}
window.addEventListener('message',receive);document.addEventListener('message',receive);
function request(body,copy=false){
 return new Promise((resolve,reject)=>{
  const id=++seq;
  const timer=setTimeout(()=>{if(pending?.seq===id){pending=null;reject(new Error('Nu am primit răspuns. Reîncarcă lista înainte de a repeta acțiunea.'))}},30000);
  pending={seq:id,resolve,reject,timer};
  send(copy?{type:'copy',seq:id,text:secret}:{type:'request',seq:id,body});
 });
}
function notify(text,bad=false){
 feedback.className=text?'hint '+(bad?'error':''):'';
 feedback.textContent=text;
 if(text&&bad)window.scrollTo(0,0);
}
async function run(fn){
 if(busy)return;
 busy=true;notify('');document.body.classList.add('busy');view.setAttribute('aria-busy','true');
 try{await fn()}catch(err){
  if(modal.open) {const msg=document.createElement('p');msg.className='error';msg.textContent=err.message;modal.append(msg)}
  else notify(err.message,true);
 }finally{busy=false;document.body.classList.remove('busy');view.removeAttribute('aria-busy')}
}
function dialog(title,content,iconName='info'){
 modal.innerHTML='<div class="split"><div class="row">'+mark(iconName)+'<h2 id="modalHeading">'+esc(title)+'</h2></div>'+btn('close','Închide','','plain')+'</div>'+content;
 if(!modal.open)modal.showModal();
}
function closeDialog(){
 const refresh=!!secret;secret='';confirmAction=null;modal.close();modal.replaceChildren();
 if(refresh)run(()=>load('Cheia a fost actualizată.'));
}
modal.addEventListener('cancel',e=>{e.preventDefault();if(!busy)closeDialog()});
function back(){
 if(busy)return;
 if(modal.open){closeDialog();return}
 if(draft){dialog('Renunți la editare?','<p>Modificările nesalvate se vor pierde.</p><div class="actions">'+btn('close','Continuă editarea')+btn('discard','Renunță','','danger')+'</div>');return}
 send({type:'back'});
}
function guide(){
 dialog('Cum conectez o aplicație?', '<section class="guide"><h3>1. Alege ce poate face</h3><p>Generează câte o cheie pentru fiecare automatizare. Pentru lista de mâine, folosește modelul „De împachetat” și programează citirea în aplicația ta.</p>'+
 '<h3>2. Păstrează cheia privată</h3><p>La o acțiune GPT, importă schema de mai jos și alege autentificarea prin cheie API, tip Bearer. Introdu cheia în setările de autentificare. Nu o scrie în conversație.</p>'+
 '<code>https://cubisshop.ro/shop-api/automation-openapi.php</code>'+
 '<h3>3. Verifică legătura</h3><p>Pentru un program extern, trimite POST cu date JSON și cheia în antetul Authorization, tip Bearer. Claude și Gemini au nevoie de un instrument conectat de aplicație.</p>'+
 '<code>https://cubisshop.ro/shop-api/automation.php</code><pre>{"operation":"describe"}</pre><p>Primești doar operațiile permise. Verifică accesările în Istoric. Poți opri cheia oricând.</p></section>','book');
}
function card(k){
 const state=k.revoked_at?['Revocată','off']:k.expired?['Expirată','warn']:k.enabled?['Activă','ok']:['În pauză','warn'];
 const meta=[k.token_hint+'••••',k.grants.length+(k.grants.length===1?' permisiune':' permisiuni'),k.revoked_at?'Revocată pe '+date(k.revoked_at):k.expires_at?'Expiră pe '+date(k.expires_at):'Fără expirare',k.last_used_at?'Ultima folosire '+date(k.last_used_at):'Nefolosită'];
 return '<article class="key box" data-key="'+esc(k.id)+'"><div class="split"><div class="row">'+mark('key')+'<h3>'+esc(k.name)+'</h3></div>'+tag(...state)+'</div><div class="meta">'+meta.map(x=>'<span>'+esc(x)+'</span>').join('')+'</div><div class="actions">'+
 (k.revoked_at?'':btn('edit','Editează','edit')+(k.expired?'':btn(k.enabled?'pause':'resume',k.enabled?'Pauză':'Reactivează',k.enabled?'pause':'play'))+btn('rotate','Înlocuiește','refresh'))+
 btn('history','Istoric','history')+(k.revoked_at?'':btn('revoke','Revocă','trash','danger'))+'</div></article>';
}
function home(){
 draft=null;notify('');
 view.innerHTML='<header class="box split"><div class="row">'+mark('key')+'<div><h1>API și chei</h1><p>Conectează un asistent AI sau altă aplicație la magazin. Tu alegi ce poate vedea și ce poate schimba.</p></div></div>'+btn('preset2','Cheie nouă','plus','primary')+'</header>'+
 '<div class="section"><h2>Cu ce vrei să începi?</h2></div><div class="grid">'+presets.map(([pic,title,desc,_,color],i)=>'<button data-do="preset'+i+'" class="template"><span class="split">'+mark(pic,color)+icon('right')+'</span><strong>'+esc(title)+'</strong><small>'+esc(desc)+'</small></button>').join('')+'</div>'+
 '<div class="section split"><h2>Cheile mele '+tag(keys.length)+'</h2>'+btn('refresh','Reîncarcă','refresh','plain')+'</div>'+
 (keys.length? keys.map(card).join(''):'<div class="row empty">'+mark('shield','teal')+'<div><h3>Nicio cheie creată</h3><p>Alege un model de mai sus. Poți verifica toate permisiunile înainte de generare.</p></div></div>');
 window.scrollTo(0,0);
}
async function load(message){
 try{
 const result=await request({intent:'list'}); keys=result.keys;catalog=result.catalog;
 home();if(message)notify(message);
 }catch(e){view.innerHTML='<div class="box">'+btn('refresh','Încearcă din nou','refresh')+'</div>';throw e}
}
function edit(k,preset=2){
 const [,title,,defaults]=presets[preset];
 draft={key:k,grants:new Set(k?.grants||defaults)};
 selectedOnly=false;expanded=new Set();notify('');
 view.innerHTML='<header><h1>'+(k?'Editează cheia':'Cheie nouă')+'</h1><p>Dă-i un nume pe care îl vei recunoaște în lista de acces.</p></header>'+
 '<div class="fields box"><label class="field">Numele cheii<input id="name" maxlength="90" autocomplete="off" placeholder="Ex. Asistent pentru catalog" value="'+esc(k?.name||(preset===2?'':title))+'"></label><label class="field">Durata accesului<select id="days">'+
 (k?'<option value="">Păstrează termenul actual</option>':'')+[[1,'O zi'],[7,'7 zile'],[30,'30 de zile'],[90,'90 de zile'],[365,'Un an'],[0,'Fără expirare']].map(([d,t])=>'<option value="'+d+'" '+(!k&&d===90?'selected':'')+'>'+t+'</option>').join('')+'</select></label></div>'+
 '<div class="section bulk"><h2>Ce poate face?</h2><div class="actions">'+btn('all','Selectează tot','check')+btn('clear','Deselectează tot')+'</div></div>'+
 '<p id="allInfo">„Selectează tot” include toate cele '+catalog.length+' de permisiuni, chiar și pe cele ascunse de căutare. Lacătul indică drepturile sensibile.</p>'+
 '<div class="row tools"><label class="filter">'+icon('search')+'<input autocomplete="off" aria-label="Caută o permisiune" type="search" id="search" placeholder="Caută produse, facturi, bannere…"></label>'+btn('selected','Doar cele alese','check')+'</div>'+
 '<div id="groups"></div><div class="dock split"><div id="count" aria-live="polite"></div>'+btn('review',k?'Verifică și salvează':'Verifică și creează','right','primary')+'</div>';
 view.querySelector('[data-do="all"]').setAttribute('aria-describedby','allInfo');
 $('search').oninput=renderGroups;
 $('groups').onchange=e=>{
  const id=e.target.dataset.grant;if(!id)return;
  if(e.target.checked)draft.grants.add(id);else draft.grants.delete(id);
  if(selectedOnly){renderGroups();return}
  refreshCount();const part=e.target.closest('.group');
  const group=catalog.find(c=>c.id===id).group;
  part.querySelector('.tag').textContent=groupCount(group);
 };
 renderGroups();window.scrollTo(0,0);
}
const chosen=()=>catalog.filter(x=>draft.grants.has(x.id));
const groupCount=g=>{const all=catalog.filter(x=>x.group===g);return all.filter(x=>draft.grants.has(x.id)).length+' / '+all.length};
function refreshCount(){
 const items=chosen(), total=items.length, sensitive=items.filter(x=>x.sensitive).length;
 const all=view.querySelector('[data-do="all"]');
 all.disabled=total===catalog.length;
 view.querySelector('[data-do="clear"]').disabled=!draft.grants.size;
 $('count').innerHTML='<strong>'+total+(total===1?' drept ales':' drepturi alese')+'</strong><small>'+(sensitive?sensitive+' cu acces sensibil':'Fără drepturi sensibile')+'</small>';
 view.querySelector('[data-do="review"]').disabled=!total;
}
function renderGroups(){
 const q=norm($('search').value.trim());
 const items=catalog.filter(x=>(!selectedOnly||draft.grants.has(x.id))&&norm([x.label,x.id,x.group,...(x.fields||[])].join(' ')).includes(q));
 const names=Array.from(new Set(catalog.map(x=>x.group)));
 const pics=['tag','package','package','wallet','tune','download','users','file','file','shield','package','file','users','database'];
 const html=names.map((group,i)=>{
  const rows=items.filter(x=>x.group===group);
  if(!rows.length)return '';
  const open=expanded.has(group)||!!q||selectedOnly;
  return '<section class="box group '+(open?'open':'')+'"><button type="button" aria-expanded="'+open+'" data-do="group" data-group="'+esc(group)+'"><span class="row">'+mark(pics[i])+'<span>'+esc(group)+'</span></span><span class="row">'+tag(groupCount(group))+'<span class="arrow">'+icon('right')+'</span></span></button>'+
  (open?'<div class="groupRows">'+rows.map(x=>'<label class="choice"><input type="checkbox" data-grant="'+esc(x.id)+'" '+(draft.grants.has(x.id)?'checked':'')+'><span>'+esc(x.label)+(x.fields?'<small>'+esc(x.fields.join(', '))+'</small>':'')+'</span>'+(x.sensitive?'<span class="risk" title="Acces sensibil" aria-label="Acces sensibil">'+icon('lock')+'</span>':'')+'</label>').join('')+'</div>':'')+'</section>';
 }).join('');
 $('groups').innerHTML=html||hint('Nu am găsit permisiuni. Schimbă termenul de căutare sau afișează toate opțiunile.');
 const filter=view.querySelector('[data-do="selected"]');
 filter.classList.toggle('active',selectedOnly);filter.setAttribute('aria-pressed',String(selectedOnly));
 refreshCount();
}
function reviewList(items){
 const rows=list=>list.map(x=>'<div class="record row">'+icon(x.sensitive?'lock':'check')+'<span>'+esc(x.label)+'</span></div>').join('');
 if(items.length<=8)return '<div>'+rows(items)+'</div>';
 const names=Array.from(new Set(items.map(x=>x.group)));
 return '<div class="reviewList">'+names.map(name=>{
  const list=items.filter(x=>x.group===name);
  return '<details><summary>'+icon('right')+'<span>'+esc(name)+'</span>'+tag(list.length)+'</summary>'+rows(list)+'</details>';
 }).join('')+'</div>';
}
function review(){
 if(!$('name').value.trim()){$('name').focus();notify('Scrie un nume pentru această cheie.',true);return}
 const items=chosen(),sensitive=items.filter(x=>x.sensitive);
 dialog('Verifică accesul','<p><b>'+esc($('name').value)+'</b> · '+esc($('days').selectedOptions[0].textContent)+'</p>'+
 (sensitive.length?hint(items.length===catalog.length?'Ai ales toate cele '+items.length+' de drepturi, inclusiv acces la clienți, bani, facturi și ștergeri. Verifică secțiunile înainte de confirmare.':'Aceste drepturi pot dezvălui date sau modifica magazinul. Verifică fiecare acțiune marcată cu lacăt.','notice'):'')+
 reviewList(items)+
 (sensitive.length?'<label class="choice"><input type="checkbox" id="accept">Permit aceste acțiuni sensibile pentru aplicația aleasă.</label>':'')+
 '<div class="actions">'+btn('close','Înapoi')+btn('save',draft.key?'Salvează':'Generează cheia','key','primary')+'</div>','shield');
 if($('accept')){
  const save=modal.querySelector('[data-do="save"]');save.disabled=true;$('accept').onchange=()=>save.disabled=!$('accept').checked;
 }
}
function reveal(value){
 secret=value;draft=null;
 view.innerHTML='<div class="box">Închide fereastra după ce ai salvat cheia.</div>';
 dialog('Cheia este gata','<p>Copiaz-o acum în setările private ale aplicației. După închidere nu o mai poți vedea.</p><input readonly type="password" id="token" autocomplete="off" aria-label="Cheie privată"><div class="actions">'+btn('show','Arată cheia')+btn('copy','Copiază','copy','primary')+'</div>'+
 hint('Nu o pune în chat, într-un fișier public sau într-o captură. Dacă ai pierdut-o, alege „Înlocuiește”.')+
 '<div class="actions">'+btn('close','Am salvat cheia','check')+'</div>','key');
 $('token').value=value;
}
const lifecycle={
 pause:['Pui cheia în pauză?','Aplicația pierde imediat accesul. O poți reactiva oricând.','Pune în pauză'],
 resume:['Reactivezi cheia?','Aplicația va avea din nou permisiunile acordate.','Reactivează'],
 rotate:['Înlocuiești cheia?','Cheia veche se oprește imediat. Copiază noua cheie în aplicația conectată. Durata și permisiunile se păstrează.','Înlocuiește'],
 revoke:['Revoci definitiv cheia?','Aplicația va pierde accesul. Cheia nu va mai putea fi reactivată. Istoricul rămâne vizibil.','Revocă definitiv']
};
const labels={'key.create':'Cheie creată','key.edit':'Acces schimbat','key.rotate':'Cheie înlocuită','key.pause':'Pauză','key.resume':'Reactivare','key.revoke':'Revocare',describe:'Verificarea permisiunilor',unknown:'Acțiune necunoscută'};
let confirmAction=null;
async function click(action,target){
 const key=keys.find(k=>k.id===target.closest('[data-key]')?.dataset.key);
 if(action.startsWith('preset'))return edit(null,Number(action.slice(-1)));
 if(action==='edit')return edit(key);
 if(action==='refresh')return load();
 if(action==='discard'){closeDialog();home();return}
 if(action==='selected'){selectedOnly=!selectedOnly;renderGroups();return}
 if(action==='all'||action==='clear'){
  draft.grants=new Set(action==='all'?catalog.map(x=>x.id):[]);
  $('search').value='';selectedOnly=false;renderGroups();return;
 }
 if(action==='group'){
  const group=target.dataset.group;
  if($('search').value||selectedOnly){target.closest('.group').querySelector('.groupRows').hidden=target.getAttribute('aria-expanded')==='true';
   const open=target.getAttribute('aria-expanded')!=='true';target.setAttribute('aria-expanded',String(open));target.closest('.group').classList.toggle('open',open);return}
  if(expanded.has(group))expanded.delete(group);else expanded.add(group);
  renderGroups();return;
 }
 if(action==='review')return review();
 if(action==='save'){
  const k=draft.key;
  const result=await request({intent:k?'edit':'create',id:k?.id,revision:k?.revision,name:$('name').value.trim(),days:$('days').value===''?null:Number($('days').value),grants:chosen().map(x=>x.id),confirmed:!!$('accept')?.checked});
  if(result.secret)return reveal(result.secret);
  closeDialog();await load('Drepturile au fost actualizate.');return;
 }
 if(action==='show'){const inp=$('token');inp.type=inp.type==='password'?'text':'password';target.textContent=inp.type==='password'?'Arată cheia':'Ascunde';return}
 if(action==='copy'){await request(null,true);target.innerHTML=icon('check')+'Copiată';return}
 if(action==='history'){
  const {events}=await request({intent:'history',id:key.id});
  dialog('Istoric · '+key.name,'<p>Ultimele 50 de acțiuni, fără conținutul cererilor.</p>'+events.map(e=>{
   const name=labels[e.operation]||catalog.find(x=>x.id===e.operation)?.label||e.operation;
   const good=e.status>=200&&e.status<300;
   return '<div class="split record"><div>'+esc(name)+'<small>'+date(e.created_at)+'</small></div>'+tag(good?'Reușit':+e.status===403?'Refuzat':+e.status===0?'În lucru':'Eroare '+e.status,good?'ok':'warn')+'</div>';
  }).join(''),'history');return;
 }
 if(lifecycle[action]){
  confirmAction={intent:action,id:key.id,revision:key.revision};
  const [title,desc,label]=lifecycle[action];dialog(title,'<p><b>'+esc(key.name)+'</b></p><p>'+desc+'</p><div class="actions">'+btn('close','Renunță')+btn('confirm',label,'',action==='revoke'?'danger':'primary')+'</div>','shield');return;
 }
 if(action==='confirm'){
  const result=await request(confirmAction);confirmAction=null;
  if(result.secret)return reveal(result.secret);
  closeDialog();await load('Starea cheii a fost actualizată.');
 }
}
$('back').innerHTML=icon('back')+'Înapoi';$('guide').innerHTML=icon('book')+'Cum conectez?';
$('back').onclick=back;$('guide').onclick=guide;
document.addEventListener('click',event=>{
 const target=event.target.closest('[data-do]');if(!target||busy)return;
 if(target.dataset.do==='close'){closeDialog();return}
 run(()=>click(target.dataset.do,target));
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&$('token'))$('token').type='password'});
run(()=>load());
</script></body></html>`;
}

module.exports = {editorHtml, reply};
