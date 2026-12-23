const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const hero = require('../../shared/hero');

const sprite = fs.readFileSync(path.resolve(__dirname, '../../website/assets/cubis-hero-icons.svg'), 'utf8');
for (const { id, svg } of hero.iconOptions()) {
  if (id === 'none') assert.equal(svg,'');
  else {
    assert.ok(sprite.includes('id="' + id + '"'), 'Missing storefront icon ' + id);
    assert.ok(svg.includes('<svg'));
  }
}
assert.equal(hero.buttonIcon().id, 'arrow-right');
assert.equal(hero.iconOptions('cos de cumparaturi')[0].id, 'shopping-cart');
assert.deepEqual(hero.iconOptions('sageata'), hero.iconOptions('săgeată'));
assert.equal(hero.iconOptions('cart')[0].id, 'shopping-cart');
assert.equal(hero.iconOptions('imaginary123').length, 0);

const common = { title:'Produse', description:'', buttons:[{label:'Vezi', url:'/magazin', icon:'shopping-cart'}] };
const base = { version:'a'.repeat(64), autoplay:true, interval:8, common, slides:[
  { image:'a'.repeat(32), copy:null }, { image:'b'.repeat(32), copy:null }
]};
const draft = hero.editCopy(hero.personalize(base,1,true),1,{buttons:[{...common.buttons[0],icon:'none'}]});
assert.equal(hero.copyFor(draft,0).buttons[0].icon,'shopping-cart');
assert.equal(hero.copyFor(hero.move(draft,1,0),0).buttons[0].icon,'none');
const message = hero.draftMessage({...draft,token:'private'},1,true);
assert.equal(message.index,1);
assert.equal(message.draft.autoplay,true);
assert.equal(hero.draftMessage(draft,1,false).draft.autoplay,true);
assert.equal(message.draft.slides[1].copy.buttons[0].icon,'none');
assert.deepEqual(Object.keys(message.draft).sort(),['autoplay','common','effects','interval','slides','transition']);
assert.equal(message.draft.version,undefined);
const legacy = hero.check(base);
assert.deepEqual(legacy.effects, {scroll:'none', intensity:40, enter:'none', duration:5});
for (const [group,options] of Object.entries(hero.motionOptions)) {
  for (const [id] of options) {
    assert.ok(hero.effectArt(group,id).startsWith('<svg'));
    assert.equal(hero.problem({...base,effects:{...legacy.effects,[group]:id}}),'');
  }
}
const effects = {scroll:'parallax', intensity:75, enter:'zoom-out', duration:10};
for (const invalid of [{intensity:101},{intensity:0},{intensity:3.1},{duration:0},{duration:31},{scroll:'zoom-in'},{enter:'unknown'}]) {
  assert.ok(hero.problem({...base,effects:{...effects,...invalid}}));
}
const transition={type:'slide',durationMs:1050};
const configured = {...base,effects,transition};
assert.deepEqual(hero.draftMessage(configured,1,false).draft.effects,effects);
assert.deepEqual(hero.draftMessage(configured,0,true).draft.effects,effects);
hero.save(configured, async body => {
  assert.deepEqual(body.effects,effects);
  assert.deepEqual(body.transition,transition);
  return body;
}).then(saved=>{
  assert.deepEqual(saved.effects,effects);
  console.log('Hero preview, effects, and action icon contract OK');
}).catch(error=>{console.error(error); process.exitCode = 1;});

const original = hero.check({...base,slides:[]});
assert.equal(original.slides[0].image,'original');
const pair=hero.withSlides(original,[...original.slides,base.slides[0]]);
const positioned=hero.editSlide(pair,1,{mobileLayout:'above'});
assert.equal(hero.mobileLayout(hero.move(positioned,1,0).slides[0]),'above');
assert.equal(hero.draftMessage(positioned,1,false,true).testTransition,true);
assert.equal(hero.draftMessage(original,0,false,true).testTransition,false);
for(const value of ['3.4','3,4']) assert.equal(hero.parseSeconds(value),3.4);
for(const value of ['1.23','3x','1,2.4']) assert.equal(hero.parseSeconds(value),0);
assert.equal(hero.problem({...pair,interval:3.4}),'');
for (const [value,url] of [
  ['exemplu.ro','https://exemplu.ro/'],['https://example.org/a','https://example.org/a'],
  ['tel:0764198917','tel:0764198917'],['+40 726 285 155','tel:+40726285155'],
  ['test@example.org','mailto:test@example.org'],['whatsapp:0726 285 155','https://wa.me/40726285155'],
  ['https://wa.me/40726285155?text=Bun%C4%83','https://wa.me/40726285155?text=Bun%C4%83']
]) assert.equal(hero.normalizeDestination(value),url);
for(const v of ['javascript:1','//example.org','https://user@example.com','tel:abc','mailto:test','/\\example.org','mailto:alex@example.org%0abcc:test@example.org']) assert.ok(!hero.validLink(v),v);
assert.equal(hero.iconOptions('whatsapp').length,2);
const rich={...common,title:'A💙ă'};
let styles=hero.formatText(rich,'title',1,3,{color:'#089AFE'});
styles=hero.formatText({...rich,styles},'title',1,4,{size:125});
assert.deepEqual(styles.title,[{start:1,end:3,color:'#089AFE',size:125},{start:3,end:4,size:125}]);
const edited=hero.editCopy({...pair,common:{...rich,styles}},0,{title:'Z A💙ă'});
assert.equal(edited.common.styles.title[0].start,3);
const wa=hero.editDestination(hero.switchKind({label:'Scrie',url:'/contact'},'whatsapp'),'0726285155');
assert.equal(hero.switchKind(wa,'link').url,'/contact');
const actions = [{...wa,iconPosition:'start'},{label:'Vezi',url:'/magazin',icon:'arrow-right',iconPosition:'end'}];
const perButton = hero.editCopy({...positioned,common:{...common,buttons:actions}},0,{buttons:actions});
const customButtons = hero.editCopy(hero.personalize(perButton,1,true),1,{buttons:actions.slice().reverse()});
const preview = hero.draftMessage(customButtons,1,true).draft;
assert.deepEqual(preview.common.buttons.map(b=>b.iconPosition),['start','end']);
assert.deepEqual(preview.slides[1].copy.buttons.map(b=>b.iconPosition),['end','start']);
assert.equal(hero.switchKind(actions[0],'tel').iconPosition,'start');
hero.save(customButtons,async body=>{
  assert.deepEqual(body.common.buttons,preview.common.buttons);
  assert.deepEqual(body.slides[1].copy.buttons,preview.slides[1].copy.buttons);
  return body;
}).catch(e=>{console.error(e);process.exitCode=1;});
hero.save({...positioned,common:{...common,buttons:[wa]}},async body=>{
  assert.equal(body.upload,undefined);
  assert.equal(body.slides[0].image,'original');
  assert.equal(body.slides[1].mobileLayout,'above');
  assert.deepEqual(body.common.buttons,[{label:'Scrie',url:'https://wa.me/40726285155',icon:'whatsapp'}]);
  return body;
}).catch(e=>{console.error(e);process.exitCode=1;});
