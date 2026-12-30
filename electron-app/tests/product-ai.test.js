const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parseProduct,overview}=require('../../shared/product-ai');
const data={name:'Pachet', price:'119,99',is_active:true, images:[0,1,2,3].map(i=>({base64:'FILE_'+i})),
  variants:[{attribute:'Model',value:'A',image_indices:[0,1],primary_image_index:1},
    {attribute:'Model',value:'B',price:189.99,image_indices:[2,3,1],primary_image_index:3}]};
const read = patch=>parseProduct(JSON.stringify({...data,...patch}));
test('Paste a draft with a shared photograph, independent covers and decimal prices',()=>{
  const p=parseProduct('Răspuns\n```json\n'+JSON.stringify({operation:'createProduct',data})+'\n```');
  assert.equal(p.fields.price,'119.99');
  assert.equal(p.fields.is_active,false);
  assert.deepEqual(p.variants.map(row=>row.image_ids),[[1,0],[3,2,1]].map(row=>row.map(i=>p.images[i].key)));
  assert.match(overview(p),/B · 189.99 lei · copertă foto 4/);
});
test('Only match unambiguous existing names, render description as text',()=>{
  const row={...data,categories:['GoPro','Neclar'],manufacturer:'X',compatibilities:['a'],
    description:'<img onerror=alert(1)>',specifications:[{label:'Tip',value:'5'}]};
  const p=parseProduct(JSON.stringify(row),{categories:[{name:'Gopro',id:'ok'},...['b','c'].map(id=>({id,name:'Neclar'}))],
    manufacturers:[{name:'X',id:'prod'}],brands:[{name:'Marca X',id:'a'}]});
  assert.deepEqual(p.fields.category_ids,['ok']); assert.equal(p.notices.length,1);
  assert.equal(p.fields.manufacturer_id,'prod'); assert.deepEqual(p.fields.brand_ids,['a']);
  assert.ok(!p.fields.description_html.includes('<img')); assert.equal(p.specifications[0].value,'5');
});
test('Reject invalid money, galleries, covers, duplicate options or other API actions',()=>{
  for (const patch of [{price:-1},{images:[{url:'https://example.org/1'}]},{images:Array(13).fill({})},
    {operation:'deleteProduct'},{variants:[data.variants[0],data.variants[0]]},
    ...[{primary_image_index:3},{image_indices:[1,8]},{image_indices:[0,1,1]}].map(v=>({variants:[{...data.variants[0],...v}]}))]) assert.throws(()=>read(patch));
  assert.equal(read({images:[],variants:[]}).images.length,0);
  assert.equal(read({variants:Array.from({length:60},(_,i)=>({...data.variants[0],value:String(i)}))}).variants.length,60);
});
