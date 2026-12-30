const assert = require('node:assert/strict');
const { iconSearchQuery, iconName } = require('../../shared/catalog');
for (const [phrase,query] of [
  ['camion','truck'], ['Livrare rapidă','truck fast'], ['CURiER','truck delivery'],
  ['cutii','box livrare'], ['retur','undo'], ['săgeată înapoi','undo'], ['sageata inapoi','undo'],
  ['plată cu cardul','credit plata'], ['plata cu cardul','credit plata'], ['portofel','wallet'],
  ['plată ramburs','cash plata'], ['LACĂT','lock lacat'], ['scut','shield'], ['telefon','telefon'],
]) assert.equal(iconSearchQuery(phrase),query);
assert.equal(iconSearchQuery('card',true),'credit plata');
assert.equal(iconSearchQuery('card'),'card');
assert.equal(iconName({key:'tabler:wallet',label:'Husă'}),'Portofel');
const { categoryIconChanges:changes, categoryIconDraft:draft, iconGroups, iconMotions, iconColors, homeImageChoice, menuImageChoice, menuImagePreference } = require('../../shared/catalog');
const cleared = {...draft(),cleared:true};
assert.equal(menuImagePreference(null,draft()),null);
assert.equal(menuImagePreference(null,cleared),'none');
assert.equal(menuImagePreference('thumbnail',cleared),'thumbnail');
assert.equal(menuImagePreference('none',draft({icon_key:'lucide:watch'})),'none');
assert.equal(menuImageChoice(menuImagePreference(null,cleared),true,false),'none');
assert.equal(menuImageChoice(null,true,false),'thumbnail');
assert.equal(menuImageChoice(null,true,true),'icon');
assert.equal(menuImageChoice(null,false,false),'none');
assert.equal(menuImageChoice('none',true,true),'none');
assert.equal(menuImageChoice('none',true,false),'none');
assert.equal(menuImageChoice('none',false,true),'none');
assert.equal(menuImageChoice('icon',true,false),'none');
assert.equal(menuImageChoice('thumbnail',false,true),'none');
for (const preferred of ['icon','thumbnail']) {
  assert.equal(menuImageChoice(preferred,true,true),preferred);
  assert.equal(menuImageChoice(preferred,false,false),'none');
  assert.equal(homeImageChoice(preferred,true,true),preferred);
  assert.equal(homeImageChoice(preferred,true,false),'thumbnail');
  assert.equal(homeImageChoice(preferred,false,true),'icon');
  assert.equal(homeImageChoice(preferred,false,false),null);
}
const current = { icon_key: 'lucide:watch', icon_url: 'https://example.test/watch.svg', icon_motion:'swing' };
const {iconMotionTriggers,iconMotionTargets,iconMotionHelp,iconMotionPlacement} = require('../../shared/catalog');
assert.equal(draft(current).trigger,'both');
assert.equal(draft(current).target,'both');
assert.equal(draft({icon_motion_trigger:'invalid'}).trigger,'both');
assert.equal(draft({icon_motion_target:'invalid'}).target,'both');
assert.deepEqual(iconMotionTriggers.map(([k])=>k), ['auto','hover','both']);
assert.deepEqual(iconMotionTargets.map(([k])=>k), ['navbar','mega','both']);
for (const [trigger] of iconMotionTriggers) for (const [target] of iconMotionTargets) {
  const updated = {...draft(current),trigger,target};
  const saved = {...current,...changes(current,updated)};
  assert.deepEqual(draft(saved), updated);
  assert.deepEqual(changes(saved,updated), {});
  assert.deepEqual(changes(saved,{...updated,key:'lucide:star'}), {icon_key:'lucide:star'});
  assert.deepEqual(changes(saved,{...updated,motion:'none'}), {icon_motion:'none'});
  assert.deepEqual(draft({...saved,...changes(saved,draft(current))}), draft(current));
  assert.ok(iconMotionHelp(trigger) && iconMotionPlacement(target,false,'icon'));
}
assert.match(iconMotionPlacement('navbar',true,'icon'),/principale/);
assert.match(iconMotionPlacement('both',false,'thumbnail'),/alege „Iconiță”/);
assert.deepEqual(changes(undefined,draft()),{});
assert.deepEqual(changes(current,draft(current)),{});
assert.deepEqual(changes(current,draft()),{icon_remove:true});
assert.deepEqual(changes(current,{...draft(current),motion:'pulse'}),{icon_motion:'pulse'});
assert.deepEqual(iconColors.map(c=>c.id),['black','blue']);
assert.equal(draft().color,'black');
const tint = {...current,icon_color:'blue'};
assert.deepEqual(changes(current,draft(tint)),{icon_color:'blue'});
assert.deepEqual(changes(tint,draft(current)),{icon_color:'black'});
assert.deepEqual(changes(tint,{...draft(tint),key:'lucide:camera'}),{icon_key:'lucide:camera'});
assert.deepEqual(changes(undefined,{...draft(),key:'lucide:camera',color:'blue'}),{icon_key:'lucide:camera',icon_color:'blue'});
assert.deepEqual(changes(tint,draft()),{icon_remove:true});
for (const extra of [{uri:'data:image/svg+xml,...'},{svg:'<svg/>',uri:''}]) {
  const next={key:'cubis:scooter',...extra,motion:'float'};
  assert.deepEqual(changes(current,next),{icon_key:'cubis:scooter',icon_motion:'float'});
}
assert.deepEqual(changes(current,{key:'',uri:'data:image/webp;base64,abc',motion:'swing'}),{icon_base64:'data:image/webp;base64,abc'});
for (const ext of ['png','webp']) {
  const uri = 'data:image/'+ext+';base64,abc';
  const upload = {icon_url:'https://example.test/own.'+ext,icon_key:null,icon_color:'blue'};
  assert.deepEqual(changes(tint,{...draft(tint),key:'',uri,color:'black'}),{icon_base64:uri});
  assert.deepEqual(changes(upload,{...draft(upload),color:'black',motion:'float'}),{icon_motion:'float'});
  assert.deepEqual(changes(upload,{...draft(upload),key:'lucide:watch',color:'black'}),{icon_key:'lucide:watch',icon_color:'black'});
}
assert.equal(iconGroups.length,10);
assert.deepEqual(iconMotions.map(x=>x[0]),['none','float','pulse','swing']);
console.log('category icons: shared editor OK');
