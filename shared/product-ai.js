'use strict';

// Pure conversion shared by Electron and Expo. No network or CRM actions.
const prompt = 'Pregătește o fișă Cubis Shop în română pentru produsul și fotografiile mele. Răspunde doar cu un obiect JSON {"operation":"createProduct","data":{"name":"…","price":119.99,"sku":"","short_description":"","description":"","meta_title":"","meta_description":"","categories":[],"manufacturer":"","compatibilities":[],"specifications":[{"group":"General","label":"…","value":"…"}],"questions":[],"images":[{"base64":"FILE_0","alt_text":"…"},{"base64":"FILE_1","alt_text":"…"}],"variants":[{"attribute":"Culoare","value":"Roșu","price":119.99,"image_indices":[0,1],"primary_image_index":1}]}}. Exemplul arată formatul. Cere-mi numele și prețul în lei dacă lipsesc. Nu inventa date, specificații, stoc sau prețuri. Folosește denumirile exacte ale categoriilor, producătorului și compatibilităților. Descriere în text simplu. Folosește [] când nu există fotografii, opțiuni sau liste. Maximum 12 fotografii în ordinea trimisă, FILE_0, FILE_1 etc. și maximum 60 de valori distincte pentru un singur atribut. Indicii sunt poziții de la zero în galeria completă. Coperta fiecărei opțiuni trebuie să fie printre imaginile ei. Nu trimite fișiere, adrese URL sau chei.';

function parseProduct(text, refs = {}) {
  const fail = s => { throw new Error(s); };
  if (text.length > 200000) fail('Lipește doar JSON-ul cu pozițiile pozelor, fără fișiere.');
  let obj;
  try { obj = JSON.parse((text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1] ?? text).trim()); }
  catch { fail('Copiază tot obiectul JSON, inclusiv acoladele de la început și sfârșit.'); }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) || (obj.operation != null && obj.operation !== 'createProduct')) fail('Poți importa doar un produs nou.');
  const d = obj.data ?? obj;
  const str = v => typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
  const array = (v, n, label) => v == null ? [] : Array.isArray(v) && v.length <= n ? v : fail('Verifică lista „' + label + '” (maximum ' + n + ').');
  const amount = (v, label, required = false, zero = false) => {
    const value = str(v).replace(',', '.');
    if (!required && !value) return '';
    if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(value) || (!zero && Number(value) <= 0)) fail('Verifică prețul sau suma pentru ' + label + '.');
    return value;
  };
  const name = str(d.name).replace(/[\r\n]+/g,' ');
  if (!name || name.length > 180) fail('Numele produsului trebuie să aibă între 1 și 180 de caractere.');
  const price = amount(d.price, 'produs', true);
  const notices = [];
  function resolve(values, list, label) {
    const ids = [];
    for (const raw of values) {
      const term = str(raw);
      if (!term) continue;
      const exact = (list || []).find(item => item.id === term);
      const matches = exact ? [exact] : (list || []).filter(item => item.name.trim().toLowerCase() === term.toLowerCase());
      if (matches.length !== 1) notices.push(label + ' „' + term + '” trebuie aleasă manual.');
      else if (!ids.includes(matches[0].id)) ids.push(matches[0].id);
    }
    return ids;
  }
  const category_ids = resolve(array(d.category_ids ?? d.categories ?? [d.category_id],100,'Categorii'),refs.categories,'Categoria');
  const brand_ids = resolve(array(d.brand_ids ?? d.compatibilities,200,'Compatibilități'),refs.brands,'Compatibilitatea');
  const manufacturer_id = resolve([d.manufacturer_id || d.manufacturer],refs.manufacturers,'Firma producătoare')[0] || null;
  const images = array(d.images,12,'Imagini').map((im,i) => {
    if (!im || typeof im !== 'object' || im.url || im.id || (im.base64 != null && im.base64 !== 'FILE_'+i)) fail('La fotografia ' + (i+1) + ' folosește FILE_' + i + '. Alegi fișierul aici.');
    return {alt_text:str(im.alt_text) || name, key:'ai-photo-' + i};
  });
  const seen = new Set();
  let attribute;
  const variants = array(d.variants,60,'Opțiuni').map((v,i) => {
    const value = str(v?.value), attr = str(v?.attribute);
    if (!attr || !value || (attribute && attribute !== attr) || seen.has(value.toLowerCase())) fail('Verifică opțiunea ' + (i+1) + '. Folosește același atribut și valori diferite.');
    attribute = attr;
    seen.add(value.toLowerCase());
    const ix = array(v.image_indices,12,'Imagini pentru '+value);
    const cover = v.primary_image_index ?? ix[0];
    if (v.image_ids || v.primary_image_id || new Set(ix).size !== ix.length || ix.some(n=>!Number.isInteger(n) || !images[n]) || (cover !== undefined && !ix.includes(cover))) fail('Verifică galeria și coperta pentru „'+value+'”. Numără de la 0, fără poziții repetate.');
    const color = str(v.color);
    if (color && (!/^#[a-f0-9]{6}$/i.test(color) || ix.length)) fail('Alege fotografii sau un cod de culoare #RRGGBB pentru „'+value+'”.');
    const order = ix.length ? [cover,...ix.filter(n=>n!==cover)] : [];
    return {attribute, value, sku:str(v.sku), price:amount(v.price,value), color, image_ids:order.map(n=>images[n].key)};
  });
  if (variants.some(v=>v.sku)) notices.push('Pentru opțiunile cu SKU alege și gestiunea SmartBill în formular.');
  const specifications = array(d.specifications,100,'Specificații').map(s=>({group:str(s?.group)||'General',label:str(s?.label),value:str(s?.value)}));
  const questions = array(d.questions,100,'Întrebări').map(q=>({question:str(q?.question),answer:str(q?.answer)}));
  if (specifications.some(s=>!s.label || !s.value) || questions.some(q=>!q.question || !q.answer)) fail('Completează perechile din specificații sau întrebări.');
  const stock_quantity = str(d.stock_quantity) || '0';
  if (!/^\d{1,9}$/.test(stock_quantity)) fail('Stocul trebuie să fie un număr întreg pozitiv sau zero.');
  const plain = str(d.description) || str(d.description_html).replace(/<(?:br\s*\/?|\/p|\/li)>/gi,'\n').replace(/<[^>]*>/g,'').trim();
  const description_html = plain ? '<p>'+plain.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\r?\n/g,'<br>')+'</p>' : '';
  if (str(d.discount_type) && !['percent','fixed'].includes(d.discount_type)) fail('Reducerea poate fi percent sau fixed.');
  const fields = {name, price, sku:str(d.sku), ean:str(d.ean), short_description:str(d.short_description), description_html,
    meta_title:str(d.meta_title), meta_description:str(d.meta_description), stock_quantity,
    discount_type:d.discount_type || 'percent', discount_value:amount(d.discount_value,'reducere',false,true),
    is_active:false, manufacturer_id, category_ids, category_id:category_ids[0] || null, brand_ids};
  return {fields, images, variants, specifications, questions, notices};
}

function overview(p) {
  return [p.fields.name+' · '+p.fields.price+' lei',p.images.length+' fotografii · '+p.variants.length+' opțiuni',
    ...p.variants.map(v=>v.value+' · '+(v.price || p.fields.price)+' lei'+(v.image_ids.length?' · copertă foto '+(p.images.findIndex(img=>img.key===v.image_ids[0])+1):'')), ...p.notices].join('\n');
}
module.exports = {parseProduct, prompt, overview};
