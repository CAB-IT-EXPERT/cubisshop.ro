// npm ci && npm run build in scripts/category-icons. The store never downloads this archive.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const groups = require('./topics.cjs');
const sets = Object.keys(require('./package.json').devDependencies);
const {strict:assert} = require('node:assert');
// External images default to black. Native SVG previews inherit the selected ink.
const ink = 'currentColor';
const custom = {
  scooter: '<circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/><path d="M5 18 9 3H6m3 0h3m-6 10 4 5h6m-2-4a6 6 0 0 1 7-1"/>',
  shock: '<path d="M8 3h8M8 21h8M12 3v3m0 12v3M7 6h10l-10 4h10L7 14h10L7 18h10"/>',
  tire: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><path d="m12 6 1-4m-1 16-1 4M6 12l-4-1m16 1 4 1M8 8 6 4m10 4 4-2m-4 10 2 4M8 16l-4 2"/>',
  brake: '<circle cx="12" cy="12" r="3"/><path d="M11 3a9 9 0 1 0 10 10M14 2v5a6 6 0 0 1 3 3h5a10 10 0 0 0-8-8ZM6 12h.1M8 8h.1M8 16h.1M12 18h.1M16 16h.1"/>',
  strap:'<rect x="7" y="8" width="10" height="8" rx="2"/><path d="m8 8 1-6h6l1 6M8 16l1 6h6l1-6m-4-5v2"/>',
  'sd-card':'<path d="M7 2h11a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7l3-4M9 10V7m3 3V5m3 5V5M8 17h8"/>',
};

const rules = Object.entries(groups).flatMap(([group, entries]) => entries.map(([label, names, synonyms]) =>
  ({group, label, pattern: new RegExp('(?:^|-)(?:'+names+')(?:-|$)'), synonyms})));
const symbols = new Set(), options = [], credits = [];
function add(prefix, name, svg) {
  if (symbols.has(svg)) return;
  if (/<(?!\/?(?:svg|path|circle|ellipse|rect|line|polyline|polygon|g)\b)|(?:url\(|[&]|\son\w+=|href|style=|javascript:|data:)/i.test(svg)) return;
  const topic = rules.findIndex(r=>r.pattern.test(name));
  if (topic<0) return;
  symbols.add(svg);
  // Favor the familiar, unmodified symbol over status/action variations.
  const variant = name.replace(/(?:^|-)(?:outline|regular|baseline|line|round|sharp|twotone|thin|duotone|light|bold|solid|fill|filled|24)(?=-|$)/g,'');
  const rank = variant.split('-').filter(Boolean).length + (/(?:^|-)(off|error|disabled|remove|alert|cancel|bad|minus|delete|slash|lock|plus|check|add|warning|broken|x)(-|$)/.test(name)?3:0);
  options.push({key:prefix+':'+name, topic, rank, svg});
}
for(const [id,body] of Object.entries(custom)) add('cubis',id,'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="'+ink+'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+body+'</svg>');
for (const set of sets) {
  const {icons,width=16,height=width,prefix} = require(set+'/icons.json');
  const info = require(set+'/info.json');
  credits.push([info.name, info.author.name, info.author.url, info.license.spdx].join(' • '));
  for (const [name,icon] of Object.entries(icons)) {
    if (icon.hidden || (prefix==='fluent' && !name.includes('-24-'))) continue;
    if (!/^[a-z0-9-]+$/.test(name)) continue;
    add(prefix,name,'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+(icon.width||width)+' '+(icon.height||height)+'">'+icon.body+'</svg>');
  }
}
// Interleave the subjects rather than filling the first page with one family of symbols.
const selected = [];
for(const general of [false,true]) {
  const queues = rules.map(()=>[]);
  for (const item of options) if ((rules[item.topic].group==='general')===general) queues[item.topic].push(item);
  for(const queue of queues) queue.sort((a,b)=>a.rank-b.rank);
  const target = general ? 7361 : 17175;
  console.log({general, available:queues.flat().length, target});
  let count = 0;
  while(count < target) {
    const before = count;
    for(const queue of queues) {
      if(queue.length && count<target) { selected.push(queue.shift()); count++; }
    }
    assert(count > before,'Not enough distinct icons');
  }
}
const counts = Object.fromEntries(Object.keys(groups).map(group=>[group,selected.filter(it=>rules[it.topic].group===group).length]));
console.log(counts);
const featured = ['cubis:scooter','lucide:camera','lucide:watch','tabler:device-gamepad-2','lucide:laptop','lucide:battery-charging',
  'lucide:plug','lucide:cable','lucide:video','cubis:strap','cubis:tire','cubis:brake','cubis:sd-card','lucide:usb','lucide:circuit-board','lucide:wrench',
  'lucide:smartphone','lucide:battery','lucide:plug-zap','cubis:shock','lucide:shield','tabler:bike','lucide:backpack','lucide:bell'];
// Start suggestions for the shop's main product families with specific symbols.
// Example: a search for ceasuri should start with watches, ahead of alarms and timers.
const core = /^(Ceas de mână|Cameră foto|Laptop|Baterie|Consolă|Trotinetă electrică)$/;
function priority({key,topic,rank}) {
  const pinned=featured.indexOf(key);
  if(pinned>=0) return pinned;
  return core.test(rules[topic].label) && rank<=2 ? featured.length : featured.length+1;
}
selected.sort((a,b)=>priority(a)-priority(b));
assert(featured.every(key=>selected.some(item=>item.key===key)));
// Length-prefixed metadata and TSV index, then individually compressed vectors.
// Only the requested page is inflated by PHP. No SQL import or runtime CDN dependency.
let table = '';
const bodies = selected.map(({key,topic,svg})=>{
  const paints = Array.from(svg.matchAll(/\b(?:stroke|fill|color)="([^"]+)"/g), match => match[1]);
  assert(paints.includes(ink) && paints.every(color => color === ink || color === 'none'), key+' is not monochrome');
  const data = zlib.deflateRawSync(Buffer.from(svg));
  table += [key,topic,data.length].join('\t')+'\n';
  return data;
});
const size = data=>{ const buf=Buffer.alloc(4); buf.writeUInt32LE(Buffer.byteLength(data)); return buf; };
const metadata = JSON.stringify(rules.map(({group,label,synonyms})=>[group,label,synonyms]));
const notices = fs.readFileSync(path.join(__dirname,'LICENSES.txt'),'utf8');
const archive = Buffer.concat([size(metadata),Buffer.from(metadata),size(table),Buffer.from(table),...bodies,
  Buffer.from('\nIcons via Iconify. Converted to individual monochrome SVGs.\n'+credits.join('\n')+'\n'+notices)]);
fs.writeFileSync(path.join(__dirname,'../../shop-api/category-icons.pack'),archive);
