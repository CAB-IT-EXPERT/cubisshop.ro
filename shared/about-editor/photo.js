// Resample on the device. Changing the crop or width never recompresses the photo.
async function encodePhoto(file) {
  if (!file || !/^image\/(?:jpeg|png|webp|heic|heif)$/.test(file.type) || file.size > 24 * 1024 * 1024) {
    throw new Error('Alege o fotografie JPG, PNG, WebP sau HEIC de cel mult 24 MB.');
  }
  const image = new Image(), objectUrl = URL.createObjectURL(file);
  try {
    image.src = objectUrl;
    await image.decode();
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    for (const limit of [1800,1440,1080,800]) {
      const ratio = Math.min(1,limit/longest);
      canvas.width = Math.max(1,Math.round(image.naturalWidth*ratio));
      canvas.height = Math.max(1,Math.round(image.naturalHeight*ratio));
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const encoded = canvas.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp',.86);
      if (encoded.length < 930000 && encoded.startsWith('data:image/')) return encoded;
    }
  } finally { URL.revokeObjectURL(objectUrl); }
  throw new Error('Alege o fotografie de dimensiuni mai mici.');
}
function editPicture(adding = false, withText = false) {
  const block = adding ? null : current();
  let photo = block?.image ? { ...block.image } : null;
  let generation = 0;
  openModal('Imagine', [
    '<div class="picture-tools">',
      '<div class="picture-stage"></div>',
      '<input type="file" id="photo-file" hidden accept="image/jpeg,image/png,image/webp,image/heic,image/heif">',
      '<div class="flex"><button type="button" class="light" id="upload"></button><button type="button" id="crop-reset">Reîncadrează</button></div>',
      '<p id="move-hint">Trage fotografia pentru a alege zona vizibilă.</p>',
      '<div class="flex"><button type="button" id="cover">Coperta inițială</button><button type="button" class="danger" id="delete-photo">Elimină poza</button></div>',
    '</div>',
    '<div class="picture-fields">',
      '<div class="flex">',
        '<label>Poziție<select id="position"><option value="left">Stânga</option><option value="right">Dreapta</option><option value="top">Deasupra</option><option value="bottom">Dedesubt</option></select></label>',
        '<label>Proporții<select id="ratio"><option value="auto">Originale</option><option>1:1</option><option>4:3</option><option>3:2</option><option>16:9</option><option>21:9</option><option>3:4</option></select></label>',
      '</div>',
      '<div class="sliders"></div>',
      '<label>Descriere alternativă<input id="alt" maxlength="250" placeholder="Ce se vede în imagine?"></label>',
      '<label>Text sub fotografie<input id="caption" maxlength="300" placeholder="Opțional"></label>',
    '</div>',
  ].join(''), () => {
    if (!photo) return invalid('Alege o imagine.');
    if (adding) return insert(view.section({ image:photo, ...(withText && { title:view.runs('Titlu nou'), body:view.runs('Adaugă o descriere.') }) }));
    editBlock({ image:photo });
    return true;
  }, adding ? 'Adaugă imaginea' : 'Aplică', 'photo');
  const stage = $('.picture-stage');
  const inputs = [['width','Lățime',20,100],['zoom','Zoom',100,300],['x','Orizontal',0,100],['y','Vertical',0,100]];
  function show() {
    $('#invalid').hidden = true;
    $('#upload').replaceChildren(view.symbol('image'),photo ? 'Schimbă poza' : 'Alege poza');
    $('#delete-photo').hidden = !block?.image;
    $('#cover').hidden = adding || selected.i !== 0;
    $('#crop-reset').disabled = !photo;
    $('#move-hint').hidden = !photo;
    $('.picture-fields').inert = !photo;
    accept.disabled = !photo;
    if (!photo) {
      stage.replaceChildren(button(null,'Încarcă fotografie','image',true));
      stage.firstChild.onclick = () => $('#photo-file').click();
      return;
    }
    const figure = view.picture({ ...photo, caption:'' }, options);
    stage.replaceChildren(figure);
    figure.querySelector('img').onload = refresh;
    for (const key of ['alt','caption','ratio','position']) $('#' + key).value = photo[key];
    refresh();
  }
  function refresh() {
    if (!photo || !stage.isConnected || !modal.open) return;
    for (const [key] of inputs) {
      $('#crop-' + key).value = photo[key];
      $('#value-' + key).textContent = photo[key] + '%';
    }
    const figure = stage.firstChild, img = figure.querySelector('img');
    const [w,h] = photo.ratio.split(':').map(Number);
    const ratio = w / h || img.naturalWidth / img.naturalHeight || 1;
    const available = innerHeight * (innerWidth <= 745 ? .26 : .38);
    figure.style.maxWidth = Math.floor(available * ratio * photo.width / 100) + 'px';
    view.applyPhoto(figure,photo);
    $('#move-hint').textContent = photo.zoom > 100 || photo.ratio !== 'auto'
      ? 'Trage fotografia pentru a alege zona vizibilă.'
      : 'Mărește zoomul sau schimbă proporțiile pentru a repoziționa poza.';
  }
  for (const [key,label,min,max] of inputs) {
    const row = document.createElement('label');
    row.innerHTML = '<span class="photo-label">' + label + '<output id="value-' + key + '"></output></span>' +
      '<input aria-label="' + label + '" id="crop-' + key + '" type="range" min="' + min + '" max="' + max + '">';
    $('.sliders').append(row);
    row.querySelector('input').oninput = e => { photo[key] = Number(e.target.value); refresh(); };
  }
  for (const key of ['alt','caption','ratio','position']) {
    $('#' + key).oninput = e => {
      photo[key] = e.target.value;
      refresh();
    };
  }
  let drag;
  stage.onpointerdown = e => {
    if (!photo || !e.target.closest('.ab-crop')) return;
    const frame = e.target.closest('.ab-crop');
    const img = frame.firstElementChild;
    const ratio = img.naturalWidth / img.naturalHeight || 1;
    const { width, height } = frame.getBoundingClientRect();
    const dx = Math.max(width,height*ratio)*photo.zoom/100-width;
    const dy = Math.max(height,width/ratio)*photo.zoom/100-height;
    if (Math.max(dx,dy) < 1) {
      $('#move-hint').textContent = 'Mărește zoomul sau schimbă proporțiile pentru a repoziționa poza.';
      return;
    }
    stage.setPointerCapture(e.pointerId);
    drag = { startX:e.clientX, startY:e.clientY, dx, dy, x:photo.x, y:photo.y };
  };
  stage.onpointermove = e => {
    if (!drag || !stage.hasPointerCapture(e.pointerId)) return;
    const clamp = n => Math.min(100,Math.max(0,Math.round(n)));
    if (drag.dx > 1) photo.x = clamp(drag.x - 100*(e.clientX-drag.startX)/drag.dx);
    if (drag.dy > 1) photo.y = clamp(drag.y - 100*(e.clientY-drag.startY)/drag.dy);
    refresh();
  };
  stage.onlostpointercapture = () => { drag = null; };
  $('#crop-reset').onclick = () => {
    photo = { ...photo, width:100, ratio:'auto', zoom:100, x:50, y:50 };
    show();
  };
  $('#cover').onclick = () => { generation++; photo = view.defaults().blocks[0].image; show(); };
  $('#delete-photo').onclick = () => {
    modal.close();
    if (selected.i && !block.title.length && !block.body.length && !block.buttons.length && !block.table && !block.list) removeBlock();
    else editBlock({ image:null });
  };
  $('#upload').onclick = () => $('#photo-file').click();
  $('#photo-file').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const id = ++generation;
    accept.disabled = true;
    $('#upload').textContent = 'Se pregătește…';
    try {
      const src = await encodePhoto(file);
      if (generation !== id || !stage.isConnected) return;
      photo = { ...view.photo(src), position:photo?.position || (adding ? 'top' : 'right') };
      show();
    } catch (error) {
      if (generation !== id || !stage.isConnected) return;
      show();
      invalid(error.name === 'EncodingError' ? 'Fotografia nu poate fi deschisă. Încearcă un fișier JPG sau PNG.' : error.message);
    }
  };
  show();
}
