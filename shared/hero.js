// Shared by Electron and Expo. Keep local picks in memory until the explicit save.
const base = 'https://cubisshop.ro/shop-api/';
const endpoint = base + 'hero-api.php';
const isId = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const url = image => image === 'original' ? defaults : isId(image) ? base + 'uploads/hero/' + image + '.jpg' : image;
const defaults = 'https://cubisshop.ro/assets/cubis-home-hero-desktop.png';
const destinations = {
  link:{label:'Link', icon:'link', placeholder:'/magazin sau exemplu.ro', title:'Adresa paginii', hint:'Alege o pagină de mai jos sau lipește adresa unui site.', error:'Scrie o adresă ca exemplu.ro sau o pagină care începe cu /.', action:'Deschide pagina'},
  tel:{label:'Telefon',icon:'phone',placeholder:'07xx xxx xxx',title:'Număr de telefon',hint:'Scrie numărul cu sau fără +40. Vizitatorul confirmă apelul în telefon.',error:'Folosește între 7 și 15 cifre. Poți include prefixul țării.',action:'Deschide apelul către'},
  mail:{label:'E-mail',icon:'mail',placeholder:'contact@exemplu.ro',title:'Adresa de e-mail',hint:'Scrie adresa la care vrei să primești mesaje. Clientul va putea compune un e-mail.',error:'Verifică adresa. Este nevoie de un nume, @ și domeniu.',action:'Compune un e-mail către'},
  whatsapp:{label:'WhatsApp',icon:'whatsapp',placeholder:'07xx xxx xxx sau +40 7xx xxx xxx',title:'Număr WhatsApp',hint:'Scrie numărul asociat contului WhatsApp. Pentru un număr românesc care începe cu 0 adăugăm automat +40.',error:'Folosește un număr românesc de 10 cifre sau numărul internațional cu prefix.',action:'Deschide conversația cu'}
};
const shortcuts = [['Magazin','/magazin'],['Contact','/contact'],['Despre noi','/despre-noi'],['Urmărire comandă','/urmarire-comanda']];
function inferKind(raw) {
  const value = raw.trim();
  if (/^(?:whatsapp:|(?:https?:\/\/)?(?:www\.)?wa\.me\/)/i.test(value)) return 'whatsapp';
  if (/^mailto:/i.test(value) || /^[^:/\s@]+@/.test(value)) return 'mail';
  if (/^tel:/i.test(value) || /^\+?[\d ()-]{7,}$/.test(value)) return 'tel';
  return 'link';
}
function normalizeDestination(raw,kind=inferKind(raw)) {
  const v=raw.trim();
  if (!v || v.length>512 || /[\\\u0000-\u001f\u007f]|%0[ad]/i.test(v)) return '';
  if (kind==='tel') {
    const number=v.replace(/^tel:/i,'').replace(/[ ().-]/g,'');
    return /^\+?\d{7,15}$/.test(number)?'tel:'+number:'';
  }
  if (kind==='mail') {
    const email=v.replace(/^mailto:/i,'');
    return /^[a-z0-9_+.'-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email) && !email.includes('..') && !/^\.|\.@|[@.]-|-\.|-$/.test(email) ? 'mailto:'+email:'';
  }
  if (kind==='whatsapp') {
    const match=v.replace(/^(?:whatsapp:|(?:https?:\/\/)?(?:www\.)?wa\.me\/)/i,'').match(/^([+\d ().-]+)\/?(\?text=[^\s#]*)?$/);
    if (!match) return '';
    let number=match[1].replace(/[ ().-]/g,'').replace(/^(?:\+|00)/,'');
    if (/^0[1-9]\d{8}$/.test(number)) number='40'+number.slice(1);
    return /^[1-9]\d{7,14}$/.test(number)?'https://wa.me/'+number+(match[2]||''):'';
  }
  if (/\s/.test(v)) return '';
  if (/^\/(?!\/)/.test(v)) return v;
  if (!/^(?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d{1,5})?(?:[/?#]|$)/i.test(v)) return '';
  try {
    const link=new URL(/^https?:\/\//i.test(v)?v:'https://'+v);
    if (link.username || link.password || /(^|\.)-|-(\.|$)/.test(link.hostname)) return '';
    if (/^(?:www\.)?cubisshop\.ro$/i.test(link.hostname)) return /^\/\//.test(link.pathname)?'':link.pathname+link.search+link.hash;
    return link.href;
  } catch { return ''; }
}
const validLink=href=>!!normalizeDestination(href);
function describe(button) {
  const kind=button.kind || inferKind(button.url);
  const meta=destinations[kind];
  const value=button.kind?button.url:button.url.replace(/^(?:tel:|mailto:|whatsapp:|https?:\/\/wa\.me\/)/i,'');
  const url=normalizeDestination(button.url,kind);
  const target=url.replace(/^(?:mailto:|tel:)/i,'').replace(/^https:\/\/wa\.me\/(\d+).*$/,'+$1');
  return {...meta,kind,url,value,status:url?meta.action+' '+target:value.trim()?meta.error:''};
}
function switchKind(button,kind) {
  const current=describe(button);
  if(current.kind===kind) return button;
  const recent={...button.recent,[current.kind]:current.value};
  const phone=kind==='tel'||kind==='whatsapp';
  const fallback=phone && ['tel','whatsapp'].includes(current.kind)?current.value.split('?')[0]:'';
  const icon=(!button.icon || ['arrow-right','link','mail','phone','whatsapp','whatsapp-brand'].includes(button.icon))?
    (kind==='link'?'arrow-right':destinations[kind].icon):button.icon;
  return {...button,kind,recent,icon,url:recent[kind]??fallback};
}
function transportCopy(copy) {
  if (!copy) return null;
  return {...copy,buttons:copy.buttons.map(button=>{
    const {label,icon,iconPosition}=button;
    return {label,url:describe(button).url,icon,...(iconPosition ? {iconPosition} : {})};
  })};
}

const minWidth = 800, minHeight = 360, maxMP = 16, maxMB = 4;
const photoGuide = {
  recommended: '1920 × 720 px',
  minimum: minWidth + ' × ' + minHeight + ' px',
  resolution: maxMP + ' MP',
  formats: 'JPG, PNG sau WebP',
  size: maxMB + ' MB',
};

function photoError(width, height, size) {
  if (size > maxMB * 1024 * 1024) return 'Imagine prea mare. Alege un fișier de maximum ' + photoGuide.size + '.';
  if (width < minWidth || height < minHeight || width <= height || width * height > maxMP * 1000000)
    return 'Alege o imagine orizontală de minimum ' + photoGuide.minimum + ' și cel mult ' + photoGuide.resolution + '.';
  return '';
}

const defaultEffects = { scroll:'none', intensity:40, enter:'none', duration:5 };
const defaultTransition = {type:'fade', durationMs:550};
const transitions = [
  ['none','Instant','Imaginea se schimbă imediat, fără animație.'],
  ['fade','Estompare','Imaginea următoare apare treptat peste cea curentă.'],
  ['slide','Glisare','Bannerele glisează spre stânga sau spre dreapta.'],
  ['vertical','Verticală','Bannerele glisează în sus sau în jos.'],
  ['wipe','Cortină','O margine în mișcare dezvăluie imaginea următoare.'],
  ['zoom','Zoom','Imaginea următoare pornește mărită și se așază în cadru.'],
];
const seconds = ms => String(ms / 1000).replace('.',',') + ' s';
function withSlides(state,slides) {
  return {...state,slides:slides.length ? slides : [{image:'original',copy:null}]};
}
function check(config) {
  if (!config || !/^[a-f0-9]{64}$/.test(config.version) || !Array.isArray(config.slides) ||
      config.slides.length > 5 || !config.slides.every(s => s?.image === 'original' || isId(s?.image)) || !config.common)
    throw Error('Nu am putut încărca bannerele.');
  return withSlides({ autoplay:false, interval:7, ...config, effects:{...defaultEffects,...config.effects},
    transition:{...defaultTransition,...config.transition} },config.slides);
}

function copyFor(state, index) {
  return state.slides[index]?.copy || state.common;
}

function editCopy(state, index, changes) {
  const before = copyFor(state,index);
  const copy = { ...before, ...changes };
  for (const field of ['title','description']) {
    if (before[field] === copy[field] || !before.styles?.[field]) continue;
    const old = before[field], next = copy[field];
    let start = 0, tail = 0;
    while (start < Math.min(old.length,next.length) && old[start] === next[start]) start++;
    while (tail < Math.min(old.length,next.length)-start && old[old.length-1-tail] === next[next.length-1-tail]) tail++;
    const units = styleUnits(before, field);
    const inherited = units[start] || units[start-1];
    units.splice(start,old.length-start-tail,...Array(next.length-start-tail).fill(inherited));
    copy.styles = {...copy.styles,[field]:packStyles(next,units)};
  }
  if (!state.slides[index]?.copy) return { ...state, common: copy };
  return editSlide(state, index, { copy });
}

function editSlide(state, index, fields) {
  return { ...state, slides: state.slides.map((s, i) => i === index ? { ...s, ...fields } : s) };
}

function personalize(state, index, custom) {
  const slide = state.slides[index];
  if (!slide || !!slide.copy === custom) return state;
  return editSlide(state, index, custom ? { copy: slide.draft || state.common } : { copy: null, draft: slide.copy });
}

function move(state, from, to) {
  const slides = state.slides.slice();
  if (from === to || !slides[from] || !slides[to]) return state;
  slides.splice(to, 0, slides.splice(from, 1)[0]);
  return { ...state, slides };
}

function problem(state) {
  const {type,durationMs} = state.transition || defaultTransition;
  if (!transitions.some(([key])=>key===type) || !Number.isInteger(durationMs) || durationMs<100 || durationMs>3000 || durationMs%50)
    return 'Alege o tranziție între 0,1 și 3 secunde.';
  if (state.slides.filter(s=>s.image==='original').length>1) return 'Bannerul original este deja în carusel.';
  const { scroll, intensity, enter, duration } = state.effects || defaultEffects;
  if (!['none','parallax','fixed'].includes(scroll) || !['none','zoom-in','zoom-out'].includes(enter))
    return 'Alege un efect disponibil.';
  if (!Number.isInteger(intensity) || intensity < 1 || intensity > 100) return 'Alege o intensitate între 1 și 100%.';
  if (!Number.isInteger(duration) || duration < 1 || duration > 30) return 'Alege o durată între 1 și 30 de secunde.';
  if (state.slides.length > 5) return 'Poți adăuga până la 5 imagini.';
  if (state.autoplay && (!Number.isInteger(state.interval*10) || state.interval < 1 || state.interval > 3600))
    return 'Introdu între 1 și 3600 de secunde, cu cel mult o zecimală.';
  const fields = [state.common, ...state.slides.map(s => s.copy)];
  for (const [i, copy] of fields.entries()) {
    if (!copy) continue;
    const prefix = i === 0 ? 'Texte comune · ' : 'Banner ' + i + ' · ';
    if (!copy.title.trim() || copy.title.length > 90) return prefix + 'Scrie un titlu de maximum 90 de caractere.';
    if (copy.description.length > 220) return prefix + 'Scurtează descrierea la 220 de caractere.';
    for (const button of copy.buttons) {
      if (!button.label.trim() || button.label.length > 32) return prefix + 'Completează textul butonului.';
      const destination=describe(button);
      if (!destination.url || destination.url.length>512) return prefix + destination.error;
    }
  }
  return '';
}

async function save(state, request) {
  const message = problem(state);
  if (message) throw Error(message);
  const { version, common } = state;
  const slides = [];
  for (const slide of state.slides) {
    let image = slide.image;
    if (image !== 'original' && !isId(image)) {
      const result = await request({ version, upload: image });
      if (!isId(result.image)) throw Error('Încărcarea fotografiei nu a reușit.');
      image = result.image;
    }
    slides.push({ image, copy: transportCopy(slide.copy), mobileLayout:slide.mobileLayout });
  }
  const interval = state.interval >= 1 && state.interval <= 3600 ? state.interval : 7;
  return check(await request({ version, common:transportCopy(common), slides, autoplay: state.autoplay, interval, effects:state.effects, transition:state.transition }));
}
module.exports = { destinations,shortcuts,describe,switchKind,normalizeDestination,endpoint, defaults, url, validLink, check, photoGuide, photoError, copyFor, editCopy, editSlide, personalize, move, problem, save };

// CSS viewport presets from Chromium DevTools' EmulatedDevices.ts. These aren't hardware pixels.
const devices = [
  ['Desktop', 1440, 900], ['Laptop', 1280, 720], ['iPhone SE', 375, 667], ['iPhone 12 Pro', 390, 844],
  ['iPhone 15 Pro', 393, 852], ['iPhone 16 Pro', 402, 874], ['iPhone 16 Pro Max', 440, 956],
  ['Pixel 7', 412, 915], ['Pixel 9', 412, 924], ['Samsung Galaxy A55', 360, 800], ['Samsung Galaxy S20 Ultra', 412, 915],
];
function dimensions(width, height) {
  return [width, height].every(v => Number.isInteger(+v) && +v >= 240 && +v <= 3840);
}


const { icons } = require('./hero-icons.json');
const iconList = [{ id:'none', label:'Fără iconiță', svg:'' }, ...Object.entries(icons).map(([id,{label,paths}]) => ({
  id, label, svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>'
}))];
function buttonIcon(id) {
  return iconList.find(row => row.id === id) || iconList[1];
}
const searchKey = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/-/g,' ');
function iconOptions(query='') {
  const words = searchKey(query.trim()).split(/\s+/);
  return iconList.filter(row => words.every(word => searchKey(row.label+' '+row.id).includes(word)));
}
function draftMessage(state, index, inline, testTransition=false) {
  const { common, autoplay, interval, slides } = state;
  return { source:'cubis-editor', index, testTransition:!inline && testTransition && slides.length>1, draft: {
    common:transportCopy(common), autoplay:autoplay && !problem(state), interval,
    effects:state.effects, transition:state.transition,
    slides:slides.map(({image,copy,mobileLayout}) => ({image,copy:transportCopy(copy),mobileLayout}))
  }};
}
Object.assign(module.exports, { devices, dimensions, buttonIcon, iconOptions, draftMessage });

module.exports.motionOptions = {
  scroll: [
    ['none', 'Fără efect', 'Imaginea se deplasează odată cu pagina.'],
    ['parallax', 'Parallax', 'Cu cât crești intensitatea, cu atât fundalul se mișcă mai lent.'],
    ['fixed', 'Fundal fix', 'Fundalul rămâne pe loc, iar textul se derulează peste el.'],
  ],
  enter: [
    ['none', 'Fără efect', 'Imaginea apare direct la dimensiunea normală.'],
    ['zoom-in', 'Zoom in', 'Imaginea se apropie treptat la deschiderea paginii.'],
    ['zoom-out', 'Zoom out', 'Imaginea se retrage treptat până la dimensiunea normală.'],
  ],
};

// Tiny illustrated motion samples, shared by the desktop and phone editors.
const palettes = {
  none: ['#dbe6f2','#f6f9fc','#c4d2e3','#a3b8cf','#849ebc','#6785a6'],
  parallax: ['#70bdff','#defaff','#96d4fe','#54abf5','#2785eb','#1155c9'],
  fixed: ['#59d1e5','#d8ffff','#89daee','#40b7d5','#168aba','#0a6298'],
  'zoom-in': ['#a69afa','#faeaff','#c0b4fd','#9784ef','#7963dc','#5035b4'],
  'zoom-out': ['#7aa7ff','#f4f4ff','#acbcff','#879cf9','#546fdf','#3549b0']
};
module.exports.effectArt = (group,id,indicator) => {
  const [sky,haze,far,ridge,near,ink] = palettes[id];
  const gradient = 'sky-'+group+'-'+id;
  const zoomIn = id === 'zoom-in';
  const trees = [[6,48,13],[10,49,9],[17,51,17],[24,54,10],[115,53,11],[121,52,16],[126,50,8],[133,48,17],[139,46,12]];
  const sign = indicator || {
    none: '',
    parallax:'M60 26v14m-5-5 5 5 5-5m19 5V18m-5 5 5-5 5 5',
    fixed:'M69 21v7l-4 4v1h14v-1l-4-4v-7m-7 0h8m-4 12v7',
    'zoom-in':'M75 26l9-9m-8 0h8v8M69 33l-9 9m8 0h-8v-8',
    'zoom-out':'M84 17l-9 9m8 0h-8v-8M60 42l9-9m-8 0h8v8'
  }[id];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 58" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="${gradient}" x1="0%" y1="0%" x2="0%" y2="84%"><stop stop-color="${sky}"/><stop offset="1" stop-color="${haze}"/></linearGradient></defs>
    <path d="M0 0H144V58H0Z" fill="url(#${gradient})"/>
    <g transform="${zoomIn?'translate(-16 -7) scale(1.23)':'scale(1)'}">
      <circle cx="40" cy="19" r="13" fill="#ffffff" opacity=".23"/>
      <circle cx="40" cy="19" r="8" fill="#fffcf1"/>
      <path d="M7 16h21a4 4 0 0 0-5-3 5.5 5.5 0 0 0-10 1 4 4 0 0 0-6 2M91 11h20a4 4 0 0 0-5-2 5 5 0 0 0-9 0 5 5 0 0 0-6 2" fill="#ffffff" opacity=".72"/>
      <path d="M0 32 19 22 38 31 56 19 76 32 94 18 115 30 134 22 144 30V65H0Z" fill="${far}"/>
      <path d="M0 28 16 32 31 22 48 36 58 31 76 42 97 25 103 29 114 20 130 33 144 27V65H0Z" fill="${ridge}"/>
      <path d="m23 27 8-5 9 7-7-3-2 2-2-2zm83 0 8-7 9 7-7-2-2 2-3-3z" fill="#ffffff" opacity=".75"/>
      <path d="M0 25Q36 47 60 43T102 38Q123 34 144 22V72H0Z" fill="${near}"/>
      <path d="M0 40Q29 54 62 52T108 47Q131 41 144 36V75H0Z" fill="${ink}"/>
      <g fill="${ink}">${trees.map(([x,y,h])=>`<path transform="translate(${x} ${y-h}) scale(${h/16})" d="M0 0-3 7h1l-2 4h1l-2 5H5l-2-5h1L2 7h1Z"/>`).join('')}</g>
    </g>
    ${sign?`<g><circle cx="72" cy="29.5" r="19" fill="${ink}" opacity=".66"/><path d="${sign}" stroke="#fff" fill="none" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></g>`:''}
  </svg>`;
};

// Both editors pass UTF-16 offsets. Keep the saved format compact and independent of HTML.
function styleUnits(copy,field) {
  const units = Array(copy[field].length);
  for (const range of copy.styles?.[field] || []) units.fill(range,range.start,range.end);
  return units;
}
function packStyles(value,units) {
  const ranges = [];
  for (let i=0;i<value.length;) {
    const {color,size} = units[i] || {};
    const end = i + (value.codePointAt(i)>65535 ? 2 : 1);
    const prev = ranges[ranges.length-1];
    if (color || size) {
      if (prev && prev.end===i && prev.size===size && prev.color===color) prev.end=end;
      else ranges.push({start:i,end,...(color && {color}),...(size && {size})});
    }
    i=end;
  }
  return ranges;
}
const colors = ['#09285C','#087FF5','#FFFFFF','#111827','#008766','#F97316','#E11D48','#7C3AED'];
function styleAt(copy,field,offset) {
  return copy.styles?.[field]?.find(r=>r.start<=offset && offset<r.end) || {};
}
function formatText(copy,field,start,end,patch) {
  const value = copy[field];
  const units = styleUnits(copy,field);
  if (start===end) { start=0; end=value.length; }
  for (let i=start;i<end;i++) units[i]={...units[i],...patch};
  return {...copy.styles,[field]:packStyles(value,units)};
}
Object.assign(module.exports,{transitions,seconds,withSlides,colors,styleAt,formatText});

// Electron and Expo Web both use native input/textarea selection. A tap past
// the last glyph can retain a selection, and a rapid click can select it again.
module.exports.observeTextSelection = (input, sync) => {
  let down;
  const start = e => {
    down = e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey
      ? { x:e.clientX, y:e.clientY, time:e.timeStamp, start:input.selectionStart, end:input.selectionEnd }
      : null;
  };
  const cancel = () => { down = null; };
  // Touch browsers can shift the synthetic click towards the text. Detect
  // dragging from the pointer events themselves, before that adjustment.
  const move = e => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) cancel();
  };
  const finish = e => {
    const press = down;
    cancel();
    const {selectionStart:a, selectionEnd:b} = input;
    if (!press || !e.detail || e.shiftKey || a === b || e.timeStamp - press.time > 400) return;

    const hit = input.ownerDocument.caretPositionFromPoint?.(e.clientX, e.clientY);
    const caret = hit?.offsetNode === input ? hit : null;
    const rect = caret?.getClientRect?.();
    // Electron 28 lacks caretPositionFromPoint. In a multi-click sequence
    // the previous click already placed the caret at the end of the field.
    const pastEnd = rect
      ? caret.offset === input.value.length && (e.clientX > rect.right + 1 || e.clientY > rect.bottom)
      : e.detail > 1 && press.start === press.end && press.end === input.value.length;
    const retained = e.detail === 1 && a === press.start && b === press.end;
    if (pastEnd || retained) {
      const offset = pastEnd ? input.value.length : caret?.offset ?? b;
      input.setSelectionRange(offset, offset);
    }
  };
  const listeners = {pointerdown:start, pointermove:move, pointerup:move, pointercancel:cancel, click:finish};
  const updates = ['focus','select','selectionchange','keyup','pointerup','click'];
  for (const [name,fn] of Object.entries(listeners)) input.addEventListener(name,fn);
  for (const name of updates) input.addEventListener(name,sync);
  return () => {
    for (const [name,fn] of Object.entries(listeners)) input.removeEventListener(name,fn);
    for (const name of updates) input.removeEventListener(name,sync);
  };
};

module.exports.transitionArt = type => {
  const signs = {
    none: 'M65 20v18m6-18 10 9-10 9Z',
    fade: 'M63 24h18m-15 5h12m-9 5h6',
    slide:'M60 29h24m-6-6 6 6-6 6m-12-12-6 6 6 6',
    vertical:'M72 17v24m-6-6 6 6 6-6m-12-12 6-6 6 6',
    wipe:'M68 19v20m5-10h10m-5-5 5 5-5 5',
    zoom:'M71 21a7 7 0 1 0 .1 0M76 33l6 6M68 28h6m-3-3v6'
  };
  return module.exports.effectArt('transition-'+type,type==='none'?'none':type==='zoom'?'zoom-in':type==='vertical'?'fixed':'parallax',signs[type]);
};

module.exports.mobileLayout = slide => slide.mobileLayout || (slide.image==='original'?'above':'overlay');

module.exports.parseSeconds = value=>/^\d{1,4}(?:[.,]\d?)?$/.test(value.trim()) ? Number(value.trim().replace(',','.')) : 0;
module.exports.editDestination = (button,value)=>{
  const inferred=inferKind(value);
  if (inferred!=='link' && (describe(button).kind==='link' || /^(tel:|mailto:|whatsapp:|https?:\/\/wa\.me\/)/i.test(value))) {
    return {...switchKind(button,inferred),url:describe({url:value}).value,kind:inferred};
  }
  return {...button,kind:describe(button).kind,url:value};
};
