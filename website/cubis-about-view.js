// The site and the isolated desktop editor share one document, typography and layout.
(() => {
  const fonts = { sans: 'Manrope, Arial, sans-serif', serif: 'Georgia, serif', mono: 'monospace', humanist: 'Trebuchet MS, sans-serif', classic:'Times New Roman, serif', system:'system-ui, sans-serif', arial:'Arial, sans-serif', verdana:'Verdana, sans-serif' };
  const icons = {
    search: 'M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
    package: 'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
    heart: 'M12 21 3 12C-2 4 7 0 12 6c5-6 14-2 9 6Z',
    star: 'm12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
    truck: 'M2 17V5h13v12H9m-7 0h2M15 9h4l3 4v4h-1m-13 1a2 2 0 1 1-4 0 2 2 0 1 1 4 0m13 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    chat: 'M21 12a9 9 0 0 1-13 8l-6 2 2-6a9 9 0 1 1 17-4M8 12h.2m3.7 0h.2m3.7 0h.2',
    shield: 'M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM8 12l3 3 5-6',
    camera: 'M3 6h4l2-3h6l2 3h4q1 0 1 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 1-2M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
    store: 'M2 10l3-6h14l3 6q0 5-5 2-2 3-5 0-2 3-5 0-5 3-5-2ZM4 14v7h16v-7m-11 7v-5h6v5',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
    people: 'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21v-2q0-5 8-5t8 5v2M17 5a4 4 0 0 1 0 7m2 3q3 1 3 6',
    check: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0m-13 0 3 3 6-7',
    building: 'M2 21h20M6 21V3h10v18M16 9h5v12M3 21V11h3M10 7h2m-2 4h2m-2 4h2m-2 6v-3h2v3',
    mail:'M2 5h20v14H2ZM2 6l10 8L22 6',
    call:'M3 4q0-2 2-2h3l2 6-3 2q2 5 7 7l2-3 6 2v3q0 3-3 3Q4 20 3 4Z',
    cart:'M2 3h3l3 13h11l3-9H6m4 13h.1m7.9 0h.1',
    pin:'M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    play:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M10 8l6 4-6 4Z',
    gift:'M3 8h18v4H3ZM5 12v9h14v-9M12 8v13M12 8Q3 8 6 3q4-3 6 5 2-8 6-5 3 5-6 5',
    arrow: 'M4 12h16m-7-7 7 7-7 7',
  };
  const runs = text => text ? [{ text }] : [];
  const plain = parts => parts.map(p => p.text).join('');
  const photo = src => ({ src, alt: '', caption: '', position: 'right', ratio: 'auto', width: 100, zoom: 100, x: 50, y: 50 });

  const action = (label = 'Contactează echipa', href = '/contact', options = {}) => ({
    label: typeof label === 'string' ? runs(label) : label, href, action:'url', newTab:false, icon:'arrow',
    before:false, variant:'solid', color:'#075be7', radius:11, ...options,
  });
  const buttonsOf = block => block.buttons || (block.button?.length ? [action(block.button,block.href)] : []);
  function destination(item, company = {}) {
    switch (item.action) {
      case 'phone': return url('tel:' + (company.phone || '').replace(/[^\d+]/g,''));
      case 'email': return url('mailto:' + company.email);
      case 'whatsapp': return /^[1-9]\d{7,14}$/.test(company.whatsapp_number) ? 'https://wa.me/' + company.whatsapp_number : '';
      case 'url': return url(item.href);
      default: return '';
    }
  }
  const stylesFor = (data, device) => device && data[device] ? { ...data, ...data[device] } : data;
  function styleRun(s, part) {
    if (part.color) s.color = part.color;
    if (part.mark) s.backgroundColor = part.mark;
    if (part.size) s.fontSize = part.size + 'px';
    if (fonts[part.font]) s.fontFamily = fonts[part.font];
    if (part.weight) s.fontWeight = String(part.weight);
    else if (typeof part.bold === 'boolean') s.fontWeight = part.bold ? '800' : '400';
    if (part.italic !== undefined) s.fontStyle = part.italic ? 'italic' : 'normal';
    if (part.tracking !== undefined) s.letterSpacing = part.tracking / 10 + 'px';
    if (part.casing) s.textTransform = part.casing;
    if (part.underline || part.strike) s.textDecorationLine = [part.underline || part.link ? 'underline' : '', part.strike ? 'line-through' : ''].join(' ');
  }

  // Restrict CSS to the document vocabulary. User classes are data tokens, never actual
  // selectors or class names on the host. A separate root is allocated for every preview.
  const allowedProperties = new Set('color background background-color background-image background-position background-size font-family font-weight font-style font-size font-variant line-height letter-spacing word-spacing text-align text-transform text-decoration text-decoration-color text-decoration-line text-decoration-style text-decoration-thickness text-underline-offset text-shadow text-indent text-wrap white-space overflow-wrap word-break padding padding-top padding-bottom padding-left padding-right padding-inline padding-block margin margin-top margin-bottom margin-left margin-right margin-inline margin-block border border-bottom border-top border-left border-right border-color border-width border-style border-radius box-shadow gap column-gap row-gap justify-content align-items width max-width min-height height max-height aspect-ratio object-fit object-position opacity stroke-width'.split(' '));
  const classNames = 'coperta sectiune titlu subtitlu paragraf continut imagine fotografie legenda butoane buton eticheta iconita tabel antet celula despartitor comerciant titlu-firma link fragment lista element'.split(' ');
  let scopeId = 0;
  function compileCss(source, id = 'ab-preview', checkValues = false) {
    if (!source) return '';
    if (typeof source !== 'string' || source.length > 8000) throw Error('Limita este de 8.000 de caractere pentru fiecare filă.');
    let rest = source.replace(/\/\*[\s\S]*?\*\//g,' ').trim(), result = '';
    while (rest) {
      const rule = /^([^{}]+)\{([^{}]*)\}/.exec(rest);
      if (!rule) throw Error('Închide fiecare regulă între acolade. Nu folosi reguli cu @ sau reguli imbricate.');
      rest = rest.slice(rule[0].length).trim();
      const names = rule[1].split(',').map(raw => {
        const name = raw.trim();
        if (!/^\.[a-z][a-z0-9-]{0,39}(?:(?:\s+|\s*>\s*)\.[a-z][a-z0-9-]{0,39}){0,5}(?::hover)?$/.test(name))
          throw Error('Selector neacceptat. Folosește clase precum .coperta .titlu sau .buton:hover.');
        return '#' + id + ' ' + name.replace(/\.([a-z][a-z0-9-]*)/g, (_, key) => {
          if (!classNames.includes(key) && !key.startsWith('bloc-')) throw Error('Clasă necunoscută în Despre noi — .' + key);
          return '[data-ab~="' + key + '"]';
        });
      });
      const declarations = [];
      for (const raw of rule[2].split(';')) {
        if (!raw.trim()) continue;
        const pair = /^([a-z-]+)\s*:\s*([^:]+)$/.exec(raw.trim());
        if (!pair || !allowedProperties.has(pair[1])) throw Error('Proprietate CSS neacceptată — ' + raw.slice(0,40).split(':')[0].trim());
        const value = pair[2].trim();
        if (!/^[a-z0-9#.,%()\s+*/-]+(?:!important)?$/i.test(value) || /\/\*|\*\//.test(value)
          || /[()]/.test(value.replace(/\b(?:rgba?|hsla?|clamp|calc|min|max|linear-gradient|radial-gradient)\([^()]*\)/gi,'')))
          throw Error('Valoare neacceptată pentru ' + pair[1] + '. Folosește culori, dimensiuni sau fonturi locale.');
        if (checkValues && !CSS.supports(pair[1], value.replace(/!important$/i,''))) throw Error('Verifică valoarea proprietății ' + pair[1] + '.');
        declarations.push(pair[1] + ':' + value);
      }
      result += names.join(',') + '{' + declarations.join(';') + '}\n';
    }
    return result;
  }
  function applyCss(root, css, device) {
    root.querySelector('style')?.remove();
    if (!css) return;
    const style = el('style');
    try {
      style.textContent = compileCss(css.all, root.id) + compileCss(css[device], root.id);
      if (style.textContent) root.append(style);
    } catch { /* Invalid imported rules never reach the page. */ }
  }
  function tag(node, classes) {
    node.dataset.ab = classes;
    return node;
  }
  const section = (values = {}) => ({
    title: [], body: [], buttons: [], icon: '', hidden: false, align: 'left', line: 155,
    background: '', image: null, ...values,
  });
  const defaults = () => ({
    showMerchant: true,
    merchantTitle: runs('Datele comerciantului'),
    blocks: [
      section({
        title: [{ text: 'Despre ' }, { text: 'noi', color: '#095cf0' }],
        body: runs('La Cubis Shop găsești piese pentru trotinete electrice și accesorii pentru camere foto și video, ceasuri, console de jocuri, PC-uri și laptopuri.'),
        buttons: [action('Explorează magazinul','/magazin')],
        image: { ...photo('cover'), alt: 'Aparat foto, acumulator, ceas inteligent, controller și cablu USB-C' },
      }),
      section({
        icon: 'search', title: runs('Cum alegi piesa potrivită'),
        body: [
          { text: 'Începe cu modelul exact al dispozitivului. Pentru un acumulator foto, caută codul de pe bateria veche și verifică modelele din fila „Compatibilitate” a produsului.\nDacă ai dubii, ' },
          { text: 'scrie-ne', link: '/contact' }, { text: ' înainte de comandă. Trimite-ne modelul dispozitivului și un link către produs.' },
        ],
      }),
      section({
        icon: 'package', title: runs('După ce ai comandat'),
        body: [
          { text: 'Poți ' }, { text: 'urmări comanda', link: '/urmarire-comanda' },
          { text: ' folosind numărul ei și adresa de e-mail de la plasarea comenzii. Găsești aici detalii despre ' },
          { text: 'livrare și plată', link: '/livrare-si-plata' }, { text: ', ' },
          { text: 'garanții', link: '/garantii-si-reclamatii' }, { text: ' și ' },
          { text: 'retur', link: '/politica-de-retur' }, { text: '. ' }, { text: 'Contactează echipa', link: '/contact' }, { text: ' dacă ai nevoie de ajutor.' },
        ],
      }),
    ],
  });

  function url(value) {
    if (typeof value !== 'string' || value.length > 600 || /[\s\\\x00-\x1f\x7f]/.test(value)) return '';
    if (/^\/(?!\/)|^#[\w-]+$|^tel:\+?\d{6,15}$|^mailto:[^@/?]+@[^@/?]+\.[^@/?]+$/.test(value)) return value;
    if (value.startsWith('https://')) {
      try {
        const parsed = new URL(value);
        if (!parsed.username && !parsed.password && parsed.hostname) return value;
      } catch { return ''; }
    }
    return '';
  }
  function el(tag, name, text) {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (text) node.textContent = text;
    return node;
  }
  function symbol(name) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    node.setAttribute('viewBox', '0 0 24 24');
    node.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(node.namespaceURI, 'path');
    path.setAttribute('d', icons[name] || '');
    node.append(path);
    return node;
  }
  function rich(node, parts, edit, device) {
    node.replaceChildren();
    for (const part of parts) {
      const link = url(part.link);
      const run = el(link && !edit ? 'a' : 'span', link ? 'ab-link' : '', part.text);
      if (link && !edit) run.href = link;
      tag(run,link ? 'fragment link' : 'fragment');
      styleRun(run.style,stylesFor(part,device));
      node.append(run);
    }
    // Keep an empty last line addressable by the native caret. The extra
    // break has no textContent and never becomes part of the stored runs.
    if (edit && parts[parts.length - 1]?.text.endsWith('\n')) node.append(document.createElement('br'));
    return node;
  }
  function field(tag, key, parts, edit, device) {
    const node = el(tag, 'ab-' + key);
    if (edit) {
      node.dataset.field = key;
      node.contentEditable = 'true';
      node.spellcheck = false;
      node.setAttribute('role', 'textbox');
      node.setAttribute('aria-label', { title: 'Titlu', body: 'Paragraf', button: 'Text buton', merchantTitle: 'Titlu comerciant' }[key]);
      node.dataset.placeholder = { title: 'Adaugă un titlu', body: 'Scrie aici…', button: 'Textul butonului', merchantTitle: 'Datele comerciantului' }[key];
    }
    return rich(node, parts, edit, device);
  }
  function applyPhoto(figure, data) {
    const frame = figure.firstElementChild, img = frame.firstElementChild;
    figure.style.width = data.width + '%';
    frame.style.aspectRatio = data.ratio.replace(':',' / ');
    img.style.height = data.ratio === 'auto' ? 'auto' : '100%';
    img.style.objectPosition = img.style.transformOrigin = data.x + '% ' + data.y + '%';
    img.style.transform = 'scale(' + data.zoom / 100 + ')';
  }
  function picture(data, options) {
    const fig = el('figure', 'ab-picture'), frame = el('div', 'ab-crop'), img = el('img');
    if (data.src === 'cover') img.src = options.cover || '/assets/cubis-about-cover.webp';
    else if (/^[a-f0-9]{32}\.(jpg|webp|png)$/.test(data.src)) img.src = (options.base || 'https://cubisshop.ro/shop-api') + '/uploads/about/' + data.src;
    else if (options.local && /^data:image\/(jpeg|webp|png);base64,/.test(data.src)) img.src = data.src;
    tag(fig,'imagine');
    tag(img,'fotografie');
    img.alt = data.alt;
    img.draggable = false;
    frame.append(img);
    fig.append(frame);
    if (data.caption) fig.append(tag(el('figcaption', '', data.caption),'legenda'));
    applyPhoto(fig, data);
    return fig;
  }
  function merchant(page, company, edit, device) {
    const address = [...new Set(['address','postal_code','city','county','country'].map(k => company[k]?.trim()).filter(Boolean))].join(', ');
    const rows = [
      ['Denumire', company.legal_name], ['CUI', company.cui], ['Registrul Comerțului', company.registration_number],
      ['Sediu social', address], ['Telefon', company.phone, 'tel:' + (company.phone || '').replace(/[^\d+]/g, '')],
      ['E-mail', company.email, 'mailto:' + company.email],
    ];
    const box = tag(el('section', 'ab-merchant'),'comerciant');
    box.id = 'firma';
    const intro = el('div', 'ab-intro');
    if (!page.noMerchantTitle) intro.append(symbol('building'), tag(field('h2','merchantTitle', page.merchantTitle?.length ? page.merchantTitle : runs('Datele comerciantului'), edit, device),'titlu-firma'));
    const list = el('dl');
    for (const [label, value, target] of rows) {
      if (!value) continue;
      const dd = el('dd');
      if (url(target) && !edit) {
        const a = el('a','ab-link',value);
        a.href = target;
        dd.append(a);
      } else dd.textContent = value;
      list.append(el('dt','',label), dd);
    }
    if (!list.childElementCount) {
      if (!edit) return null;
      list.append(el('dd','','Completează Datele firmei pentru a afișa informațiile aici.'));
    }
    if (page.noMerchantTitle) {
      box.classList.add('ab-data-only');
      box.append(list);
    } else if (page.merchantTitleAfter) box.append(list,intro);
    else box.append(intro,list);
    return box;
  }
  function actionNode(item, index, edit, device, company) {
    const target = destination(item, company);
    if (!edit && !target) return null;
    const cta = tag(el(edit ? 'div' : 'a','ab-cta ab-' + item.variant),'buton');
    if (!edit) {
      cta.href = target;
      if (item.newTab) { cta.target = '_blank'; cta.rel = 'noopener noreferrer'; }
    }
    cta.style.setProperty('--ab-accent',item.color);
    cta.style.borderRadius = item.radius + 'px';
    const label = tag(field('span','button',item.label,edit,device),'eticheta');
    if (edit) label.dataset.slot = index;
    cta.append(label);
    if (item.icon) cta[item.before ? 'prepend' : 'append'](tag(symbol(item.icon),'iconita'));
    return cta;
  }
  function tableNode(table, edit, device) {
    const wrap = el('div','ab-table-wrap'), grid = tag(el('table','ab-table'),'tabel');
    wrap.tabIndex = 0;
    wrap.setAttribute('role','region');
    wrap.setAttribute('aria-label',table.caption || 'Tabel');
    if (table.caption) grid.append(el('caption','',table.caption));
    if (table.stripes) grid.classList.add('ab-stripes');
    if (table.borders) grid.classList.add('ab-borders');
    grid.style.setProperty('--ab-head',table.color);
    const body = el('tbody');
    table.rows.forEach((cols,r) => {
      const row = el('tr'), head = r === 0 && table.header;
      cols.forEach((parts,c) => {
        const cell = tag(field(head ? 'th' : 'td','cell',parts,edit,device),head ? 'antet celula' : 'celula');
        if (head) cell.scope = 'col';
        if (edit) {
          cell.dataset.slot = r + '-' + c;
          cell.setAttribute('aria-label','Rândul ' + (r+1) + ', coloana ' + (c+1));
          cell.dataset.placeholder = '…';
        }
        row.append(cell);
      });
      if (head) grid.createTHead().append(row);
      else body.append(row);
    });
    grid.append(body);
    wrap.append(grid);
    return wrap;
  }
  function listNode(list, edit, device) {
    const ordered = ['decimal','lower-alpha','upper-roman'].includes(list.kind);
    const group = tag(el(ordered ? 'ol' : 'ul','ab-list'),'lista');
    group.style.listStyleType = list.kind === 'check' ? 'none' : list.kind;
    if (list.kind === 'check') group.classList.add('ab-checks');
    list.items.forEach((entry,k) => {
      const item = tag(el('li'),'element'), text = field('div','item',entry.text,edit,device);
      item.style.marginInlineStart = (entry.indent * 1.4) + 'em';
      if (edit) {
        text.dataset.slot = k;
        text.dataset.placeholder = 'Scrie un element';
        text.setAttribute('aria-label','Elementul ' + (k+1));
      }
      item.append(text);
      group.append(item);
    });
    return group;
  }
  function dividerNode(divider) {
    const line = tag(el(divider.kind === 'space' ? 'div' : 'hr','ab-divider'),'despartitor');
    line.style.width = divider.width + '%';
    line.style.marginBlock = divider.gap + 'px';
    if (divider.kind !== 'space') line.style.borderTop = divider.size + 'px ' + divider.kind + ' ' + divider.color;
    return line;
  }
  // The merchant panel is a single dynamic section, never a copy of company data.
  // The index counts content blocks before it, including the fixed cover.
  function sectionOrder(page) {
    const order = page.blocks.map((_, i) => i);
    if (page.showMerchant) order.splice(page.merchantIndex ?? order.length, 0, 'merchant');
    return order;
  }
  // Legacy documents have fixed fields. Derive their original order until the
  // editor saves an explicit order. Repeated headings and paragraphs use slots.
  function contentParts(block) {
    const parts = [];
    function add(key,kind,value) {
      if (!value || (Array.isArray(value) && !value.length)) return;
      parts.push({key,kind,value,hidden:!!block.hiddenParts?.includes(key)});
    }
    const leadingPhoto = ['left','top'].includes(block.image?.position);
    if (leadingPhoto) add('image','image',block.image);
    add('icon','icon',block.icon);
    add('title','title',block.title);
    add('body','body',block.body);
    for (const [i,text] of (block.extraText || []).entries()) add('text'+i,text.kind,text.runs);
    add('list','list',block.list);
    add('table','table',block.table);
    add('buttons','buttons',buttonsOf(block));
    if (!leadingPhoto) add('image','image',block.image);
    if (!block.order) return parts;
    const rank = key => block.order.includes(key) ? block.order.indexOf(key) : Infinity;
    return parts.sort((a,b)=>rank(a.key)-rank(b.key));
  }
  function render(host, page, options = {}) {
    const edit = !!options.edit;
    const device = options.device || 'desktop';
    const root = el('div','ab-page');
    root.id = 'ab-scope-' + (++scopeId);
    root.dataset.device = device;
    for (const i of sectionOrder(page)) {
      if (i === 'merchant') {
        const box = merchant(page, options.company || {}, edit, device);
        if (box) root.append(box);
        continue;
      }
      const source = page.blocks[i];
      if (source.hidden && !edit) continue;
      const block = stylesFor(source, device);
      const hero = i === 0;
      const row = tag(el('section','ab-section' + (hero ? ' ab-hero' : '')),
        'sectiune' + (hero ? ' coperta' : '') + (block.name ? ' bloc-' + block.name : ''));
      row.dataset.index = String(i);
      if (block.hidden) row.classList.add('ab-muted');
      if (block.divider) {
        row.classList.add('ab-separator');
        row.append(dividerNode(block.divider));
        root.append(row);
        continue;
      }
      if (block.background) {
        row.style.backgroundColor = block.background;
        row.classList.add('ab-tinted');
      }
      if (block.padding != null) row.style.padding = block.padding + 'px';
      if (block.radius != null) row.style.borderRadius = block.radius + 'px';
      const copy = tag(el('div','ab-copy'),'continut');
      copy.style.textAlign = block.align;
      copy.style.setProperty('--ab-line', String(block.line / 100));
      const parts = contentParts(block).filter(part=>edit || !part.hidden);
      if (!parts.length && !edit) continue;
      const hasPhoto = parts.some(p=>p.kind === 'image');
      const hasCopy = parts.some(p=>p.kind !== 'image');
      const decorate = (node,part) => {
        if (edit) {
          node.dataset.part = part.key;
          if (part.hidden) node.classList.add('ab-part-muted');
        }
        return node;
      };
      for (const [pos,part] of parts.entries()) {
        const {key,kind,value} = part;
        const primary = key === kind;
        let node;
        if (kind === 'icon') {
          node = tag(el('div','ab-icon'),'iconita');
          node.append(symbol(value));
          if (!pos && !hasPhoto && parts.length > 1) {
            row.append(decorate(node,part));
            continue;
          }
        } else if (kind === 'title' || kind === 'body') {
          const title = kind === 'title';
          node = tag(field(title ? hero && primary ? 'h1' : 'h2' : 'p',kind,value,edit,device),
            title ? 'titlu' : hero && primary ? 'paragraf subtitlu' : 'paragraf');
          if (!primary && edit) node.dataset.slot = key;
          if (hero && primary && !title && edit) {
            node.setAttribute('aria-label','Subtitlu');
            node.dataset.placeholder = 'Scrie subtitlul';
          }
        } else if (kind === 'list') node = listNode(value,edit,device);
        else if (kind === 'table') node = tableNode(value,edit,device);
        else if (kind === 'buttons') {
          node = tag(el('div','ab-buttons'),'butoane');
          node.style.justifyContent = {left:'flex-start',right:'flex-end',center:'center'}[block.align] || 'flex-start';
          value.forEach((item,index)=>{
            if (!edit && item.hidden) return;
            const cta = actionNode(item,index,edit,device,options.company);
            if (cta && item.hidden) cta.classList.add('ab-part-muted');
            if (cta) node.append(cta);
          });
          if (!node.childElementCount) continue;
        } else if (kind === 'image') {
          node = el('div','ab-media');
          node.append(picture(value,options));
          if (pos === 0 || pos === parts.length-1) {
            const place = hasCopy ? value.position : 'top';
            row.classList.add('ab-photo','ab-' + place);
            if (value.src === 'cover' && value.width === 100) row.classList.add('ab-stock');
            row.append(decorate(node,part));
            continue;
          }
        }
        if (node) copy.append(decorate(node,part));
      }
      if (copy.childElementCount || !parts.length) {
        // A side image is visually ordered by CSS, with the text first in the DOM.
        const side = row.querySelector('.ab-media');
        row.insertBefore(copy,side);
      }
      root.append(row);
    }
    applyCss(root, page.css, device);
    host.replaceChildren(root);
    return root;
  }
  const view = { fonts, icons, runs, plain, photo, section, defaults, url, symbol, rich, picture, applyPhoto, render, sectionOrder, contentParts,
    compileCss, classNames, allowedProperties, applyCss, actionNode, action, destination, buttonsOf, styleRun, stylesFor, dividerNode, tableNode };
  if (typeof module !== 'undefined' && module.exports) module.exports = view;
  else window.CubisAbout = view;
})();
