import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { cubisClient, executeTool, tools } from '../../scripts/cubis-automation.mjs';
import { checkMcp, checkMcpGallery } from './mcp_http_test.mjs';

const env = process.env;
const dir = dirname(env.CUBIS_TEST_DB_DIR || '');
assert.match(basename(dir), /^cubis-flow-[a-f0-9]{32}$/);
assert.ok(env.CUBIS_TEST_PASSWORD && Number(env.CUBIS_TEST_PORT)>1023);
const source = fileURLToPath(new URL('../',import.meta.url));
const root = join(dir,'http');
const api = join(root,'shop-api');
mkdirSync(api,{recursive:true});
for (const name of readdirSync(source)) {
  if (name.endsWith('.php') && !name.includes('.local.')) copyFileSync(join(source,name),join(api,name));
}
writeFileSync(join(api,'config.local.php'),`<?php
// Only the disposable PHP server reads this fixture. External network functions are disabled.
CubisSmartBillService::setTransport(function($method,$url){
    parse_str(parse_url($url, PHP_URL_QUERY) ?? '',$query);
    $path=parse_url($url,PHP_URL_PATH);
    $stock=['QA-BLUE'=>22,'QA-RED'=>9];
    if($method==='GET' && str_ends_with($path,'/products')){
        $sku=$query['code'];
        $data=['data'=>isset($stock[$sku])?[['id'=>'test-'.$sku,'code'=>$sku,'name'=>$sku]]:[]];
    } elseif ($method==='GET' && str_ends_with($path,'/stocks')){
        $sku=$query['productCode'];
        $data=['list'=>[['warehouse'=>['warehouseName'=>'Central'],'products'=>[['productCode'=>$sku,'quantity'=>$stock[$sku]]]]]];
    } else throw new RuntimeException('Unexpected fixture request.');
    return ['status'=>200,'body'=>json_encode($data,JSON_THROW_ON_ERROR)];
});
return ['website_generation_enabled'=>false,'smartbill_inventory_authority'=>false,
  'smartbill_v1_email'=>'test@example.invalid','smartbill_v1_token'=>'fixture','smartbill_v3_token'=>'fixture',
  'smartbill_cif'=>'RO12345678','smartbill_read_enabled'=>true];`);
const probe = createServer().listen(0,'127.0.0.1');
await once(probe,'listening');
const host='127.0.0.1:'+probe.address().port;
await new Promise(resolve=>probe.close(resolve));
const base = 'http://'+host+'/shop-api/';
const childEnv = Object.fromEntries(Object.entries(env).filter(([k])=>!k.startsWith('CUBIS_')));
const server = spawn(process.argv[2],['-d','extension=gd','-d','extension=zip','-d','display_errors=0','-d',
  'disable_functions=stream_socket_client,fsockopen,curl_exec,mail','-d','allow_url_fopen=0','-S',host,'-t',root], {
  env:{...childEnv,CUBIS_ALLOWED_ORIGINS:'http://'+host,CUBIS_DB_HOST:'127.0.0.1',CUBIS_DB_PORT:env.CUBIS_TEST_PORT,CUBIS_DB_NAME:'cabitro_cubisshop.ro',
    CUBIS_DB_USER:'root', CUBIS_DB_PASS:env.CUBIS_TEST_PASSWORD, CUBIS_PUBLIC_API_URL:base.slice(0,-1),CUBIS_WEBSITE_URL:'http://'+host},
  cwd:root,windowsHide:true,stdio:['ignore','ignore','pipe']
});
let errors='';
server.stderr.on('data', chunk=>{ errors+=(String(chunk).split('\n').filter(l=>/error|warning|Cubis Shop API/i.test(l))).join('\n'); });
const hash = text=>createHash('sha256').update(env.CUBIS_TEST_PASSWORD+text).digest('hex');
const endpoint=base+'automation.php';
async function manage(intent,body={},expected=200,who='owner'){
  const r=await fetch(base+'api-v2.php?action=automationKeys',{method:'POST',
    headers:{'Content-Type':'application/json','X-Auth-Token':hash(who)},body:JSON.stringify({intent,...body})});
  const payload=await r.json();
  assert.equal(r.status,expected,intent+' '+r.status+' '+(payload.error||''));
  return payload;
}
async function create(grants,name='Test'){
  const {secret,id}=await manage('create',{name,grants,confirmed:true});
  assert.match(secret,/^cubis_[a-f0-9]{64}$/);
  return {id,call:cubisClient(secret,endpoint).call,secret};
}
const deny = async (result,status=403)=>assert.rejects(result,err=>err.status===status);
try {
  for(let i=0;i<60;i++){
    try { if((await fetch(base+'automation-openapi.php')).ok)break; } catch {}
    await delay(80);
  }
  const spec=await (await fetch(base+'automation-openapi.php')).json();
  assert.equal((await fetch(endpoint,{method:'POST',body:'{"operation":"describe"}'})).status,401);
  assert.equal((await fetch(endpoint+'?action=health')).status,405);
  assert.equal(spec.components.securitySchemes.bearerAuth.scheme,'bearer');
  assert.equal(spec.paths['/automation.php'].post['x-openai-isConsequential'],true);
  const {catalog,keys:initial}=await manage('list');
  const excluded=op=>/nir/i.test(op)||['getProductPurchaseHistory','getProductFifoLayers','previewProductFifo','dataReceipts'].includes(op);
  assert.ok(catalog.every(x=>!excluded(x.id)));
  const handlers=readFileSync(join(api,'api.php'),'utf8').split('if ($action === \'saveMegaMenuSettings\'')[1];
  const definition=readFileSync(join(api,'automation-catalog.php'),'utf8');
  const actions=new Set(Array.from(definition.matchAll(/'([a-zA-Z0-9]+)' => \['(?:GET|POST|PUT|PATCH|DELETE|scope)'/g),m=>m[1]));
  assert.ok(catalog.every(x=>actions.has(x.id)));
  for (const [,action] of handlers.matchAll(/\$action === '(\w+)'/g)){
    if(!action.includes('Boomag') && action!=='markInvoiceSpvSent' && !excluded(action))assert.ok(actions.has(action),'Missing '+action);
  }
  const legacy=initial.find(k=>k.name==='Legacy'),expired=initial.find(k=>k.expired);
  assert.deepEqual(legacy.grants,['packingList']);
  assert.equal(legacy.has_copy,false);
  const legacyToken='cubis_'+hash('legacy'),legacyApi=cubisClient(legacyToken,endpoint);
  const ref={id:legacy.id,revision:legacy.revision};
  assert.deepEqual((await legacyApi.call('describe')).operations.map(x=>x.id),['packingList']);
  for(const name of ['listNirs','getNir','exportNir','dataReceipts','getProductPurchaseHistory','copySecret','saveSecret'])await deny(legacyApi.call(name));
  await manage('create',{name:'old',grants:['listNirs']},422);
  await manage('copySecret',{id:expired.id,revision:expired.revision},409);
  await manage('copySecret',ref,422);
  await manage('saveSecret',{...ref,secret:'cubis_'+hash('other')},422);
  await manage('saveSecret',{...ref,secret:legacyToken},409,'other');
  await manage('saveSecret',{...ref,secret:legacyToken});
  ref.revision++;
  await manage('saveSecret',{...ref,secret:legacyToken},422);
  await manage('copySecret',ref,409,'other');
  await manage('copySecret',ref,403,'staff');
  assert.ok((await manage('copySecret',ref,200,'ownerPhone')).secret===legacyToken);
  assert.ok(!JSON.stringify(await manage('list')).includes('token_encrypted'));
  assert.ok(!JSON.stringify(await manage('history',{id:ref.id})).includes(legacyToken));
  await manage('pause',ref);ref.revision++;
  await manage('copySecret',ref,409);
  await manage('resume',ref);ref.revision++;
  assert.ok((await manage('copySecret',ref)).secret===legacyToken);
  const replacement=await manage('rotate',ref);
  await manage('copySecret',ref,409);ref.revision++;
  assert.ok((await manage('copySecret',ref)).secret===replacement.secret && replacement.secret!==legacyToken);
  await deny(legacyApi.call('describe'),401);
  await manage('revoke',ref);ref.revision++;
  await manage('copySecret',ref,409);
  assert.equal((await manage('list')).keys.find(k=>k.id===ref.id).has_copy,false);
  console.log('PASS old key import, no external NIR permissions, private copy from second session, audit, isolation and invalidation');
  await manage('list',{},403,'staff');
  await manage('create',{name:'Empty',grants:[]},422);
  await manage('create',{name:'Sensitive',grants:['deleteProduct']},422);
  await manage('create',{name:'Invalid',grants:['automationKeys']},422);
  await deny(cubisClient('cubis_'+hash('expired'),endpoint).call('packingList'),401);
  const allIds=catalog.map(entry=>entry.id);
  await manage('create',{name:'Toate fără confirmare',grants:allIds},422);
  const all=await create(allIds,'Toate drepturile disponibile');
  assert.deepEqual((await all.call('describe')).operations.map(x=>x.id),allIds);
  await manage('revoke',{id:all.id,revision:1});
  await deny(all.call('describe'),401);
  console.log('PASS select all, confirmation, description of all enabled rights, revoke');
  await checkMcp({base,manage,create});
  const pack=await create(['packingList']);
  const state=await manage('list');
  assert.ok(!JSON.stringify(state).includes(pack.secret) && !JSON.stringify(state).includes('token_hash'));
  assert.equal((await manage('list',{},200,'other')).keys.length,0);
  await manage('revoke',{id:pack.id,revision:1},409,'other');
  const permitted=await pack.call('describe');
  assert.deepEqual(permitted.operations.map(o=>o.id),['packingList']);
  for (const action of ['listOrders','listUsers','getOrder','automationKeys','dataOrders','adminLogin','publicCheckout','unknown','publishProducts']){
    await deny(pack.call(action));
  }
  const queue=await pack.call('packingList');
  assert.deepEqual(queue.orders.filter(x=>x.order_number.startsWith('QA-')).map(x=>x.order_number).sort(),['QA-CARD','QA-CASH']);
  assert.ok(!JSON.stringify(queue).includes('Private'));
  assert.equal(queue.orders.find(x=>x.order_number==='QA-CASH').items[0].quantity,2);
  console.log('PASS external HTTP client without CRM session, limited packing data, roles and isolation, '+catalog.length+' permissions');
  const args={operation:'packingList'};
  for (const [provider,event] of Object.entries({
    openai:{name:tools.openai.name,arguments:JSON.stringify(args),call_id:'1'},
    anthropic:{name:tools.anthropic.name,input:args,id:'2'},
    google:{functionCall:{name:tools.google.functionDeclarations[0].name,args}}
  })){
    const result=await executeTool(pack,provider,event,op=>op==='packingList');
    assert.ok(JSON.stringify(result).includes('QA-CASH'));
    await assert.rejects(executeTool(pack,provider,event,()=>false));
  }
  console.log('PASS simulated OpenAI, Claude and Gemini tool calls with the real local API');
  const key={id:pack.id,revision:1};
  await manage('pause',key);
  await deny(pack.call('describe'),401);
  await manage('resume',key,409);
  await manage('resume',{...key,revision:2});
  const next=await manage('rotate',{...key,revision:3});
  await deny(pack.call('describe'),401);
  const rotated=cubisClient(next.secret,endpoint);
  await rotated.call('packingList');
  await manage('edit',{...key,revision:4,name:'Read',grants:['dataProducts'],confirmed:true});
  await deny(rotated.call('packingList'));
  const {rows}=await rotated.call('dataProducts',{fields:['id','name'],limit:2});
  assert.ok(rows.every(r=>Object.keys(r).length===2));
  await deny(rotated.call('dataProducts',{fields:['cost_price']}),422);
  await deny(rotated.call('dataProducts',{where:{unknown:1}}),422);
  await manage('revoke',{...key,revision:5});
  await deny(rotated.call('describe'),401);
  await manage('resume',{...key,revision:6},409);
  const log=(await manage('history',key)).events;
  assert.ok(log.some(e=>+e.status===403) && log.some(e=>e.operation==='packingList' && +e.status===200));
  console.log('PASS pause, resume, rotation, scope edits, database projections, audit and permanent revocation');
  const rights=['listCategories','createCategory','getProduct','createProduct','updateProduct','exportCatalog'];
  const cat=await create(rights);
  const parent=await cat.call('createCategory',{}, {name:'Accesorii test'});
  const sub=await cat.call('createCategory',{}, {name:'Protecții test',parent_id:parent.id});
  assert.ok((await cat.call('listCategories')).some(c=>c.id===sub.id && c.parent_id===parent.id));
  const product={name:'Carcasă API test',sku:'CS-LOCAL-API',price:99,stock_quantity:7,category_ids:[sub.id]};
  const pic={alt_text:'Test',base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='};
  await deny(cat.call('createProduct',{}, {...product,is_active:true}));
  await deny(cat.call('createProduct',{}, {...product,images:[pic]}));
  const draft=await cat.call('createProduct',{},product);
  assert.equal(+draft.is_active,0);
  assert.ok(!('cost_price' in draft));
  await deny(cat.call('updateProduct',{id:draft.id},{...product,is_active:true}));
  await manage('edit',{id:cat.id,revision:1,name:'Catalog',confirmed:true,grants:[...rights,'publishProducts','manageProductImages']});
  const saved=await cat.call('updateProduct',{id:draft.id},{...product,is_active:true,images:[pic]});
  const live=await cat.call('getProduct',{id:saved.id});
  assert.ok(+live.is_active===1 && live.images.length===1 && live.category_id===sub.id);
  // Use 12 distinct real files in all three accepted formats, from the repository only.
  const assets = ['brands/kukirin.webp','brands/ninebot.png','brands/ugreen.png',
    'anpc-sal.png','cab-it-original.png','cubis-about-cover.webp','cubis-account-parcel.webp',
    'cubis-favicon.png','cubis-popular-brands-strip.png','cubis-privacy-shield.png',
    'garantie-legala-ue-ro.png','mufe-si-porturi-de-incarcare.jpg'];
  const gallery = assets.map((name,i)=>({alt_text:'Fotografie '+i,
    base64:readFileSync(join(source,'../website/assets',name)).toString('base64')}));
  assert.equal(new Set(gallery.map(x=>x.base64)).size,12);
  await checkMcpGallery({base,create,product,images:gallery.slice(0,4)});
  const variants = [
    {attribute:'Culoare',value:'Albastru',color:'#0033aa',price:'134,99',sku:'QA-BLUE',image_indices:[0,2,3,1],primary_image_index:3},
    {attribute:'Culoare',value:'Roșu',color:'#FF0000',price:'158.50',sku:'QA-RED',image_indices:[7,4,5,6]},
    {attribute:'Culoare',value:'Alb',color:'#ffffff',image_indices:[10,8,9,11]}
  ];
  const payload = {...product,sku:'QA-GALERIE',name:'Galerie și opțiuni',variant_warehouse_id:'W1',images:gallery,
    variants, is_active:true,short_description:'Mai multe culori',meta_title:'Galerie de test',
    specifications:[{group:'Detalii',label:'Material',value:'Silicon'}]};
  const writer=await create(['createProduct','getProduct','publishProducts','updateProduct']);
  await deny(writer.call('createProduct',{},payload));
  const details=(await cat.call('describe')).operations.find(x=>x.id==='createProduct');
  assert.equal(details.photos.example.primary_image_index,1);
  const created = await cat.call('createProduct',{},payload);
  const fetchPublic = async id=>{
    const res=await fetch(base+'api-v2.php?action=publicProduct&id='+encodeURIComponent(id));
    assert.equal(res.status,200);return await res.json();
  };
  const id = created.id;
  const full = await cat.call('getProduct',{id});
  assert.equal(full.images.length,12);
  assert.equal(full.variants.length,3);
  assert.equal(full.stock_quantity,7);
  assert.equal(full.specifications[0].value,'Silicon');
  assert.equal(full.meta_title,payload.meta_title);
  assert.equal(new Set(full.images.map(x=>x.id)).size,12);
  for (const [i,image] of full.images.entries()) {
    assert.equal(image.sort_order,i);
    assert.equal(image.alt_text,gallery[i].alt_text);
    assert.ok(image.url.startsWith(base+'uploads/products/'));
    const res=await fetch(image.url,{redirect:'error'});
    assert.equal(res.status,200);
    assert.equal(Buffer.from(await res.arrayBuffer()).toString('base64'),gallery[i].base64);
  }
  for(const [i,choice] of full.variants.entries()){
    const requested=variants[i];
    assert.equal(choice.value,requested.value);
    assert.equal(choice.color,requested.color.toUpperCase());
    assert.equal(choice.sku,requested.sku??null);
    assert.equal(choice.price,[134.99,158.5,null][i]);
    assert.equal(choice.stock_quantity,[22,9,null][i]);
    const order=i===0?[3,0,2,1]:requested.image_indices;
    assert.deepEqual(choice.image_ids,order.map(n=>full.images[n].id));
    assert.equal(choice.primary_image_id,choice.image_ids[0]);
    assert.equal(choice.image_url,full.images[order[0]].url);
  }
  const shop = await fetchPublic(id);
  assert.deepEqual(shop.images,full.images);
  // The storefront adds the computed campaign price only for options with their own price.
  const storefrontVariants=full.variants.map(x=>x.price===null?x:{...x,promotion_price:null});
  assert.deepEqual(shop.variants,storefrontVariants);
  console.log('PASS 12 distinct JPG/PNG/WebP files fetched byte-for-byte, 3 variants, prices, colors, mocked SmartBill stock, shared stock and public product');
  const reordered = full.images.map(({id,alt_text})=>({id,alt_text})).reverse();
  const editGallery={...payload,images:reordered};
  delete editGallery.variants;
  await cat.call('updateProduct',{id},editGallery);
  const after = await fetchPublic(id);
  assert.deepEqual(after.images.map(x=>x.id),reordered.map(x=>x.id));
  assert.deepEqual(after.variants,storefrontVariants);
  // Change only the red cover by persistent ID. Gallery is intentionally omitted.
  const coverEdit={...payload,variants:structuredClone(after.variants)};
  delete coverEdit.images;
  const red=coverEdit.variants[1];
  red.primary_image_id=red.image_ids[2];
  await deny(writer.call('updateProduct',{id},coverEdit));
  await cat.call('updateProduct',{id},coverEdit);
  const updated=await fetchPublic(id);
  assert.deepEqual(updated.images,after.images);
  assert.deepEqual(updated.variants[0],after.variants[0]);
  assert.deepEqual(updated.variants[2],after.variants[2]);
  assert.deepEqual(updated.variants[1].image_ids,[red.primary_image_id,...red.image_ids.filter(x=>x!==red.primary_image_id)]);
  assert.equal(updated.variants[1].image_url,full.images[5].url);
  assert.equal(updated.variants[1].primary_image_id,red.primary_image_id);
  const badCover=structuredClone(coverEdit);
  badCover.variants[1].primary_image_id=after.variants[2].primary_image_id;
  await deny(cat.call('updateProduct',{id},badCover),422);
  badCover.variants[1].primary_image_id=live.images[0].id;
  await deny(cat.call('updateProduct',{id},badCover),422);
  await deny(cat.call('updateProduct',{id},{...editGallery,variants:[{...variants[1],primary_image_index:0}]}),422);
  await deny(writer.call('updateProduct',{id},{...coverEdit,variants:[]}));
  const plainEdit={...coverEdit,variants:updated.variants.map(({id,value,attribute,price,color,sku})=>({id,value,attribute,price,color,sku}))};
  await writer.call('updateProduct',{id},plainEdit);
  assert.deepEqual((await fetchPublic(id)).variants,updated.variants);
  console.log('PASS explicit cover by index, changing just one cover by image ID, protected associations, unchanged other options, foreign image rejection');
  if(env.CUBIS_TEST_BROWSER==='1') await (await import('./automation_ui_test.mjs')).storefront(base,updated);
  const many=Array.from({length:60},(_,i)=>({attribute:'Model', value:'Model '+(i+1), image_indices:[i%12]}));
  const manyProduct=await cat.call('createProduct',{}, {...payload, name:'Test limită',sku:'QA-60',variants:many});
  const readMany=await fetchPublic(manyProduct.id);
  assert.equal(readMany.variants.length,60);
  assert.ok(readMany.variants.every((v,i)=>v.primary_image_id===readMany.images[i%12].id));
  for (const invalid of [{images:[...reordered,reordered[0]]},{variants:[...many,{attribute:'Model',value:'În plus'}]},
    {variants:[{...variants[0],image_indices:[12]}]},{variants:[variants[0],variants[0]]},
    {variants:[{...variants[0],sku:'QA-NONEXISTENT'}]}, {images:[{base64:'??'}]}]) {
    await deny(cat.call('updateProduct',{id},{...editGallery,...invalid}),422);
  }
  assert.deepEqual((await fetchPublic(id)).variants,updated.variants);
  assert.deepEqual((await fetchPublic(id)).images,after.images);
  console.log('PASS gallery reorder, 60 options, rejected 13th image, 61st option, invalid image, duplicate, unavailable SKU or out-of-range references');
  const file=await cat.call('exportCatalog',{}, {kind:'categories'});
  assert.ok(file.content_base64.length>100);
  const registry=await create(['exportCategories']);
  assert.ok((await registry.call('exportCategories')).content_base64.length>100);
  await deny(registry.call('exportBrands'));
  await deny(registry.call('exportCatalog',{}, {kind:'brands'}));
  await deny(cat.call('exportInvoiceRegistry'));
  const inventory=await create(['getInventoryExportEstimate','exportInventoryLedger','listProductSupplierReferences']);
  const counts=await inventory.call('getInventoryExportEstimate');
  const ledger=await inventory.call('exportInventoryLedger');
  assert.equal(ledger.movement_count,counts.movement_count);
  assert.equal(ledger.document_count,counts.document_count);
  assert.ok(ledger.content_base64.length>100);
  assert.ok(Array.isArray(await inventory.call('listProductSupplierReferences',{id})));
  console.log('PASS external stock export, estimates and supplier references');
  console.log('PASS category tree, draft, publish with photograph, read back and export');
  const settings=await create(['getAbout','saveAbout','getPhone','getWhatsApp','getMegaMenuSettings','saveMegaMenuSettings','getDelivery','saveDelivery','getFilters','getHero','getBranding','getSocial','getCompliance']);
  for(const action of ['getPhone','getWhatsApp','getFilters','getHero','getBranding','getSocial','getCompliance'])await settings.call(action);
  const start=await settings.call('getAbout');
  const page={blocks:[{title:[{text:'Despre George'}],body:[{text:'Test local'}],button:[{text:'Magazin'}],href:'/magazin',icon:'camera',hidden:false,image:null,align:'center',line:160,background:'#ffffff'}],showMerchant:false,merchantTitle:[{text:'Comerciant'}]};
  await settings.call('saveAbout',{}, {version:start.version,page});
  assert.equal((await settings.call('getAbout')).page.blocks[0].title[0].text,'Despre George');
  await deny(settings.call('saveAbout',{}, {version:start.version,page}),409);
  const menu=await settings.call('getMegaMenuSettings');
  await settings.call('saveMegaMenuSettings',{}, {...menu,desktop_px:17});
  assert.equal((await settings.call('getMegaMenuSettings')).desktop_px,17);
  const delivery=await settings.call('getDelivery');
  await settings.call('saveDelivery',{}, {version:delivery.version,delivery:'Rapid',returns:'14 zile',payment:'Card'});
  assert.equal((await settings.call('getDelivery')).delivery,'Rapid');
  await deny(settings.call('savePhone'));
  console.log('PASS personalization, About page, delivery and conflict handling');
  const readActions=['listOrdersPage','listOrders','listInvoices','listCustomers','listUsers','listNewsletterSubscribers','listPromotions',
    'listShippingMethods','getPaymentSettings','getCompanySettings','listCompanySettings','listReceiptLocations',
    'listManufacturers','listBrands','listProductSources','listProductReviews','listInventory','listInventoryMovements',
    'listSuppliers','listProducts','listProductOptions','listProductOptionIds','listWarehouses','getSpvConnection',
    'getInvoiceThemeSettings','getInvoiceAutomationSettings','getDashboardStats','getShopNotificationSummary','listShopNotifications'];
  const readOnly=await create(readActions);
  for(const name of readActions) {
    try { await readOnly.call(name); } catch(error) {console.error('Read failure',name,error.status);throw error}
  }
  console.log('PASS '+readActions.length+' additional CRM read operations');
  const operations=await create(['salesSummary','getOrder','updateOrder','listUsers','createUser','updateUser','deleteUser']);
  assert.ok((await operations.call('salesSummary')).by_created_date.length);
  assert.equal((await operations.call('getOrder',{id:'QA-CASH'})).order_number,'QA-CASH');
  await deny(operations.call('updateOrder',{id:'QA-CASH'},{payment_status:'paid'}));
  await deny(operations.call('updateOrder',{id:'QA-CASH'},{status:'cancelled'}));
  await deny(operations.call('createUser',{}, {role:'admin'}));
  await deny(operations.call('updateUser',{id:'other'},{role:'user'}));
  await deny(operations.call('deleteUser',{id:'owner'}));
  assert.ok(!JSON.stringify(await operations.call('listUsers')).includes('password'));
  const staff=await operations.call('createUser',{}, {username:'operatorQA',role:'user',password:hash('operator')});
  await operations.call('updateUser',{id:staff.id},{platform_access:'both'});
  const audit=await create(['getAppAccess','getCurrentUser','updateOwnProfile','issueInvoice','exportInvoiceRegistry']);
  assert.ok((await audit.call('getAppAccess')).some(u=>u.id===staff.id&&u.platform_access==='both'));
  assert.equal((await audit.call('getCurrentUser')).id,'owner');
  await deny(audit.call('updateOwnProfile',{}, {password:'no'}),422);
  await deny(audit.call('issueInvoice',{}, {send_email:true}));
  await deny(audit.call('exportInvoiceRegistry',{}, {include_documents:true}));
  await operations.call('deleteUser',{id:staff.id});
  for(let i=0;i<catalog.length;i+=48){
    const reader=await create(['packingList']);
    for(const entry of catalog.slice(i,i+48))if(entry.id!=='packingList')await deny(reader.call(entry.id));
  }
  console.log('PASS denied every unrelated permission using only packingList');
  console.log('PASS financial summary, order, payment and administrator boundaries');
  const limited=await create(['packingList']);
  // A fixed minute boundary can occur during the first batch.
  let throttled=false;
  for(let i=0;i<121&&!throttled;i++){
    try { await limited.call('describe'); } catch(e) { if(e.status!==429)throw e; throttled=true; }
  }
  assert.equal(throttled,true);
  console.log('PASS per-key rate limit');
  if(env.CUBIS_TEST_BROWSER==='1') await (await import('./automation_ui_test.mjs')).check(base,hash);
  assert.equal(errors,'');
} finally {
  server.kill();
  if(errors)console.error(errors.slice(-1200));
}
