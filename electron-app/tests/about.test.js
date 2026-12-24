const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = require('../../shared/about');
const view = require('../../website/cubis-about-view');
const build = require('../../scripts/build-about-editor.cjs');

test('packaged Electron frame matches the storefront and editor sources', () => {
  assert.ok(build() === require('../../shared/about-frame.json').html, 'Run node scripts/build-about-editor.cjs');
  const bundle = api.html();
  assert.match(bundle,/data:image\/webp;base64/);
  assert.match(bundle,/data:font\/woff2;base64/);
  assert.doesNotMatch(bundle,/X-Auth-Token|<script src=/i);
  const pkg = require('../package.json');
  const files = pkg.build.files.find(entry => entry.from === '../shared');
  for (const name of ['about.js','about-frame.json','delivery-fonts.json']) assert.ok(files.filter.includes(name));
  const html = fs.readFileSync(path.resolve(__dirname,'../renderer/index.html'),'utf8');
  assert.match(html,/data-tab="shop-about" data-admin-only="true"/);
  assert.match(html,/data-shop-open="shop-about"/);
});

test('mobile Personalizare shows a desktop-only notice without loading an editor or calling the about API', () => {
  const component = name => fs.readFileSync(path.resolve(__dirname,'../../components/'+name+'.tsx'),'utf8');
  const screen = component('ShopModuleScreen'), menu = component('ShopBrandingNavigation');
  assert.match(screen,/<AboutDesktopNotice onBack=/);
  assert.match(menu,/Editare doar pe desktop/);
  assert.match(menu,/Editor disponibil doar în aplicația desktop/);
  assert.doesNotMatch(menu+screen,/ShopAboutManager|shared\/about|about-api\.php|about-frame\.json/);
  assert.doesNotMatch(api.html(),/ReactNativeWebView/);
});

test('default About Us keeps the actual content, contacts and links, without company constants', () => {
  const page = view.defaults();
  assert.equal(page.showMerchant,true);
  assert.equal(view.plain(page.blocks[0].title),'Despre noi');
  assert.equal(page.blocks[0].image.src,'cover');
  assert.match(JSON.stringify(page.blocks),/urmarire-comanda/);
  assert.match(JSON.stringify(page.blocks),/politica-de-retur/);
  assert.doesNotMatch(JSON.stringify(page),/@|RO38384413/);
  assert.equal(view.defaults().blocks[0].image.width,100);
});

test('merchant position is optional, movable after the cover and independent of visibility', () => {
  for (let count = 1; count <= 24; count++) {
    const blocks = Array.from({length:count}, () => view.section());
    const ids = blocks.map((_,i) => i);
    assert.deepEqual(view.sectionOrder({blocks,showMerchant:true}),[...ids,'merchant']);
    for (let merchantIndex = 1; merchantIndex <= count; merchantIndex++) {
      const doc = {blocks,showMerchant:true,merchantIndex};
      const order = view.sectionOrder(doc);
      assert.deepEqual(order,[...ids.slice(0,merchantIndex),'merchant',...ids.slice(merchantIndex)]);
      assert.deepEqual(view.sectionOrder({...doc,showMerchant:false}),ids);
    }
  }
});

test('only shop links and appropriate external links survive rendering', () => {
  for (const href of ['/contact','#firma','https://cubisshop.ro/magazin','mailto:test@example.com','tel:+40720000000']) {
    assert.equal(view.url(href),href);
  }
  for (const href of ['javascript:alert(1)','//example.com','/\\example.com','https://name:password@example.com','data:text/html,test',null]) {
    assert.equal(view.url(href),'');
  }
});

test('editor receives display fields only, never private company fields or the app token',async () => {
  const msg = { source:'cubis-about-editor', type:'load' };
  const result = await api.respond(msg, async () => ({page:null,version:'1'}),
    async () => ({ legal_name:'Shop', phone:'123', iban:'secret',token:'secret',stamp_base64:'secret' }));
  assert.equal(result.company.legal_name,'Shop');
  assert.doesNotMatch(JSON.stringify(result),/secret|iban|token|stamp/);
  assert.equal(await api.respond({ ...msg, source:'wrong' },assert.fail,assert.fail),null);
  assert.equal(await api.respond({ ...msg, type:'delete' },assert.fail,assert.fail),null);
});

test('save checks authentication, endpoint and stale version responses', async t => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  global.fetch = async (target, options) => {
    assert.equal(target,'https://example.test/shop-api/about-api.php');
    assert.equal(options.headers['X-Auth-Token'],'qa');
    assert.equal(options.method,'POST');
    assert.equal(JSON.parse(options.body).version,'old');
    return Response.json({ error:'Conflict' },{status:409});
  };
  const input = { type:'save', page:view.defaults(), version:'old' };
  assert.ok((await api.request('','',input)).error);
  const response = await api.request('https://example.test/shop-api/','qa',input);
  assert.equal(response.conflict,true);
  assert.equal(response.error,'Conflict');
});

// The following matrices exercise the same DOM-independent functions used in
// the admin and the shop. Test every combination inside each bounded domain.
test('font, weight, tracking, casing and emphasis survive device overrides', () => {
  let total = 0;
  for (const font of Object.keys(view.fonts)) for (const weight of [400,500,600,700,800])
    for (const tracking of [-20,0,100]) for (const casing of ['none','uppercase','lowercase','capitalize'])
      for (let mask=0;mask<8;mask++) for (const size of [10,18,96]) {
        const mobile = {font,weight,tracking,casing,size,italic:!!(mask&1),underline:!!(mask&2),strike:!!(mask&4)};
        const run = {text:'Ș',color:'#003d77',mobile,desktop:{size:52}};
        const s = {};
        view.styleRun(s,view.stylesFor(run,'mobile'));
        assert.equal(s.fontFamily,view.fonts[font]);
        assert.equal(s.fontWeight,String(weight));
        assert.equal(s.letterSpacing,tracking/10+'px');
        assert.equal(s.fontStyle,mobile.italic ? 'italic':'normal');
        assert.equal(s.textTransform,casing);
        assert.equal(s.fontSize,size+'px');
        assert.equal(s.color,run.color);
        assert.equal((s.textDecorationLine||'').includes('underline'),mobile.underline);
        assert.equal((s.textDecorationLine||'').includes('line-through'),mobile.strike);
        assert.equal(view.stylesFor(run,'desktop').size,52);
        assert.equal(view.stylesFor(run,'all').size,undefined);
        total++;
      }
  assert.equal(total,11520);
});

test('CSS compiles every named element under its own root and disallows global or third party rules', () => {
  for (const name of [...view.classNames,'bloc-echipa']) {
    const rule = view.compileCss('.'+name+', .coperta .'+name+':hover { color: #07f; }','ab-scope-3');
    assert.equal(rule.split('#ab-scope-3 ').length,3);
  }
  for (const css of [
    'body { color:red }','.cs-newsletter { color:red }', '.titlu, footer { color:red }',
    '.titlu + header { color:red }','.titlu {position:fixed}', '@import "evil";',
    '.titlu {background:url(https://example.test/x)}', '.titlu{color:red} .subtitlu {',
    '.titlu{content:"";}', '.buton{font-size:var(--external)}',
    '.buton{color:red}</style><script>window.close()</script>', '.titlu{background:image-set("a" 1x)}',
    '.titlu{color:red; background-image:u\\72l(x)}','.titlu{color:red} * {padding: 20px}',
  ]) assert.throws(() => view.compileCss(css));
  assert.match(view.compileCss('/* local */ .sectiune > .continut {background:linear-gradient(45deg, #acf, white);font-size:clamp(16px, 2vw, 22px)}'),/clamp/);
});

test('buttons use current store contact settings, including WhatsApp opt-out', async () => {
  const load = company => api.respond({ source:'cubis-about-editor', type:'load' },
    async () => ({page:null, version:'0'}), async () => company);
  const number = '0722 000 111';
  for (const flag of [false,true]) {
    const {company} = await load({phone:number,whatsapp_enabled:flag,email:'info@example.org'});
    const expected = { phone:'tel:0722000111', email:'mailto:info@example.org',
      whatsapp:flag ? 'https://wa.me/40722000111' : '',url:'/magazin' };
    for (const action in expected) {
      const item = view.action('Test','/magazin',{ action });
      assert.equal(view.destination(item,company),expected[action]);
      if (action !== 'url') assert.equal(view.destination(item,{}),'');
    }
  }
  assert.equal(view.buttonsOf({button:view.runs('Magazin'),href:'/magazin'})[0].href,'/magazin');
});
