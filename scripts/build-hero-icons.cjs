// Regenerate the admin search library and the storefront sprite from the same Lucide release.
const fs = require('node:fs');
const path = require('node:path');
const {parse} = require('@babel/parser');
const root = path.join(__dirname, '..');
const source = path.join(root, 'node_modules/lucide-react-native');
const labels = {
  'arrow-right':'Săgeată dreapta', 'chevron-right':'Chevron dreapta', 'chevrons-right':'Săgeți duble',
  'arrow-up-right':'Săgeată diagonală', 'circle-arrow-right':'Săgeată în cerc', 'move-right':'Săgeată lungă',
  'arrow-down':'Săgeată jos', 'chevron-down':'Chevron jos', 'external-link':'Link extern',
  'shopping-cart':'Coș de cumpărături', 'shopping-bag':'Sacoșă de cumpărături', 'shopping-basket':'Coș de produse',
  store:'Magazin', package:'Pachet', boxes:'Produse', 'layout-grid':'Categorii', list:'Listă',
  search:'Caută', 'sliders-horizontal':'Filtre', 'scan-barcode':'Cod de bare',
  tag:'Etichetă', percent:'Reducere', 'badge-percent':'Promoție', 'ticket-percent':'Cupon de reducere',
  gift:'Cadou', 'ticket':'Voucher', 'credit-card':'Plată cu cardul', wallet:'Portofel',
  heart:'Favorite', star:'Stea', sparkles:'Noutăți', flame:'Oferte fierbinți', zap:'Fulger', crown:'Premium',
  truck:'Livrare', 'package-check':'Comandă livrată', 'map-pin':'Locație', clock:'Program', calendar:'Calendar',
  'rotate-ccw':'Retur', 'shield-check':'Garanție', lock:'Securitate', check:'Bifă', 'circle-check':'Confirmare',
  info:'Informații', 'circle-question-mark':'Ajutor', headset:'Suport clienți', phone:'Telefon', mail:'E-mail',
  'message-circle':'Mesaj', 'messages-square':'Conversație', send:'Trimite', user:'Cont', users:'Clienți',
  house:'Acasă', globe:'Website', link:'Legătură', share:'Distribuie', download:'Descarcă',
  'file-text':'Document', 'book-open':'Ghid', play:'Redare video', image:'Fotografie', camera:'Cameră foto',
  video:'Cameră video', bike:'Bicicletă', car:'Mașină', watch:'Ceas', headphones:'Căști', gamepad:'Consolă',
  smartphone:'Telefon mobil', laptop:'Laptop', monitor:'Monitor', 'battery-charging':'Acumulator', plug:'Încărcător',
  cable:'Cablu', wrench:'Service', settings:'Setări', compass:'Descoperă', eye:'Vezi', plus:'Adaugă'
};
const icons = {};
for (const [id,label] of Object.entries(labels)) {
  const file = path.join(source,'dist/esm/icons',id+'.js');
  const ast = parse(fs.readFileSync(file,'utf8'),{sourceType:'module'});
  const nodes = ast.program.body.find(n=>n.type==='VariableDeclaration').declarations[0].init.arguments[1].elements;
  const paths = nodes.map(({elements:[tag, attrs]})=>{
    const args = attrs.properties.filter(p=>p.key.name!=='key').map(p=>p.key.name+'="'+p.value.value+'"');
    return '<'+tag.value+' '+args.join(' ')+'/>';
  }).join('');
  icons[id]={label,paths};
}
// Reuse the WhatsApp silhouette from the CRM order details.
const whatsapp = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.981.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.895 6.99c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.14 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z';
icons.whatsapp = {label:'WhatsApp · culoarea textului',paths:'<path fill="currentColor" stroke="none" d="'+whatsapp+'"/>'};
icons['whatsapp-brand'] = {label:'WhatsApp · verde și alb',paths:'<path fill="#25D366" stroke="none" d="M12 1a11 11 0 1 1-5.7 20.4L1 23l1.6-5.2A11 11 0 0 1 12 1Z"/><path fill="#fff" stroke="none" d="'+whatsapp+'"/>'};
const license = fs.readFileSync(path.join(source,'LICENSE'),'utf8');
const sprite = Object.entries(icons).map(([id,{paths}]) => '<symbol viewBox="0 0 24 24" id="'+id+'">'+paths+'</symbol>').join('\n');
fs.writeFileSync(path.join(root,'website/assets/cubis-hero-icons.svg'),'<svg xmlns="http://www.w3.org/2000/svg">\n<!--'+license.replace(/--+/g,'—')+'-->\n'+sprite+'\n</svg>\n');
fs.writeFileSync(path.join(root,'shared/hero-icons.json'),JSON.stringify({license,icons},null,2)+'\n');
