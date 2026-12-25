(() => {
  const panel = document.getElementById('tab-shop-logos');
  const menu = document.getElementById('brand-nav-list');
  const toggle = document.getElementById('brand-nav-toggle');
  const branch = menu.querySelector('.brand-nav-inner');

  function alignBranch() {
    const active = branch.querySelector('.nav-btn.active');
    if (!active) {
      branch.style.removeProperty('--brand-branch-end');
      return;
    }
    const row = active.getBoundingClientRect();
    const center = row.top - branch.getBoundingClientRect().top + row.height / 2;
    branch.style.setProperty('--brand-branch-end', center + 'px');
  }
  const rowSizes = new ResizeObserver(alignBranch);
  branch.querySelectorAll('.nav-btn').forEach(row => rowSizes.observe(row));
  window.addEventListener('tab-change', alignBranch);

  function expandMenu(open) {
    toggle.setAttribute('aria-expanded', String(open));
    menu.inert = !open;
    menu.classList.toggle('expanded', open);
  }
  toggle.onclick = () => expandMenu(!menu.classList.contains('expanded'));
  const find = name => panel.querySelector('.branding-' + name);
  const fields = {
    icon: ['Siglă', 'Favicon, meniu și aplicații', 1024, 1024],
    logo: ['Logo complet', 'Meniu, subsol, e-mailuri și aplicații', 1200, 800],
  };
  const defaults = key => '../assets/cubis-shop-' + key + '.png';
  const cacheKey = 'cubisshop.branding.v1';
  const allowed = value => /^https:\/\/cubisshop\.ro\/shop-api\/uploads\/branding\/(icon|logo|favicon)-[a-f0-9]{32}\.png$/.test(value);
  let current = {};
  let pending = {};
  let loading = false;
  let saving = false;
  let reading = false;
  let sequence = 0;
  let version = '';
  const changed = () => Object.keys(pending).length > 0;
  const source = key => allowed(current[key]) ? current[key] : defaults(key);

  function status(text = '', error = false) {
    find('status').textContent = text;
    find('status').classList.toggle('is-error', error);
  }
  function apply(data) {
    current = data;
    for (const key of Object.keys(fields)) {
      document.querySelectorAll('[data-cubis-brand="' + key + '"]').forEach(img => {
        img.onerror = () => { img.onerror = null; img.src = defaults(key); };
        img.src = source(key);
      });
    }
    const favicon = document.querySelector('link[rel="icon"]');
    if (favicon) favicon.href = allowed(data.favicon) ? data.favicon : defaults('icon');
  }

  for (const key of Object.keys(fields)) {
    document.querySelectorAll('img[src="' + defaults(key) + '"]').forEach(img => { img.dataset.cubisBrand = key; });
  }
  // Also cover the temporary export overlays and invoice preview created after startup.
  document.addEventListener('load', event => {
    const img = event.target;
    if (img.matches?.('img[data-cubis-mark]') && img.getAttribute('src') === defaults('icon') && allowed(current.icon)) {
      img.dataset.cubisBrand = 'icon';
      img.removeAttribute('data-cubis-mark');
      img.onerror = () => { img.onerror = null; img.src = defaults('icon'); };
      img.src = current.icon;
    }
  }, true);
  try { apply(JSON.parse(localStorage.getItem(cacheKey)) || {}); } catch { /* use packaged artwork */ }

  function paint() {
    const busy = loading || saving || reading;
    for (const key of Object.keys(fields)) {
      const row = find(key);
      const editing = Object.hasOwn(pending, key);
      const img = row.querySelector('img');
      img.onerror = () => { img.onerror = null; img.src = defaults(key); };
      img.src = editing ? pending[key] || defaults(key) : source(key);
      const clear = row.querySelector('.branding-clear');
      clear.hidden = !editing && !current[key];
      clear.textContent = editing ? 'Anulează' : 'Revino la original';
      row.querySelectorAll('button').forEach(button => { button.disabled = busy || !version; });
    }
    find('save').disabled = busy || !version || !changed();
    find('save').querySelector('span').textContent = saving ? 'Se salvează…' : 'Salvează';
    find('reload').hidden = busy || Boolean(version);
  }

  function accept(data) {
    if (!data?.version || data.error) throw new Error(data?.error || 'Nu s-au putut încărca imaginile.');
    version = data.version;
    pending = {};
    apply(data);
    try { localStorage.setItem(cacheKey, JSON.stringify(data)); } catch {}
  }

  async function refresh() {
    if (loading || saving || reading || changed()) return;
    loading = true;
    const run = ++sequence;
    status();
    paint();
    try {
      const data = await window.cubisBranding.read();
      if (run === sequence) accept(data);
    } catch {
      version = '';
      status('Imaginile nu au putut fi încărcate. Reîncearcă.', true);
    } finally {
      loading = false;
      paint();
    }
  }

  function readFile(file, key) {
    const [label, , width, height] = fields[key];
    return new Promise((resolve, reject) => {
      const fail = () => reject(new Error(label + ' — alege un fișier PNG valid.'));
      if (file.type !== 'image/png') return fail();
      if (file.size > 2 * 1024 * 1024) return reject(new Error('Imaginea depășește 2 MB.'));
      const reader = new FileReader();
      reader.onerror = fail;
      reader.onload = () => {
        const image = new Image();
        image.onerror = fail;
        image.onload = () => {
          const { naturalWidth: w, naturalHeight: h } = image;
          const horizontal = key === 'logo' && w >= 200 && w <= 2400 && w >= 4 * h && w <= 5 * h;
          if (!horizontal && (w !== width || h !== height)) {
            const sizes = key === 'logo' ? '301 × 62, 1204 × 248 sau 1200 × 800' : width + ' × ' + height;
            reject(new Error(label + ' — ai ales ' + w + ' × ' + h + ' px. Alege ' + sizes + ' px.'));
          } else resolve(reader.result);
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  for (const [key, [title, description, width, height]] of Object.entries(fields)) {
    const row = document.createElement('div');
    row.className = 'branding-item branding-' + key;
    row.innerHTML = `
      <div class="branding-preview"><img alt="Previzualizare ${title.toLowerCase()}"></div>
      <div class="branding-desc"><strong>${title}</strong><span>${description}</span>
        <b>${key === 'logo' ? '301 × 62 sau 1204 × 248 px' : width + ' × ' + height + ' px'}</b>
        ${key === 'logo' ? '<span>Se acceptă și 1200 × 800 px.</span>' : ''}
      </div>
      <div class="branding-actions">
        <input type="file" accept="image/png" hidden>
        <button class="branding-upload" type="button" aria-label="Schimbă ${title.toLowerCase()}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m-5 5 5-5 5 5M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>
          <span>Schimbă</span>
        </button>
        <button type="button" class="branding-clear" hidden></button>
      </div>`;
    find('items').append(row);
    const input = row.querySelector('input');
    row.querySelector('.branding-upload').onclick = () => input.click();
    row.querySelector('.branding-clear').onclick = () => {
      if (Object.hasOwn(pending, key)) delete pending[key];
      else pending[key] = null;
      status(changed() ? 'Previzualizare · modificări nesalvate' : '');
      paint();
    };
    input.onchange = async () => {
      const file = input.files[0];
      input.value = '';
      if (!file || !version) return;
      const run = sequence;
      reading = true;
      paint();
      try {
        const url = await readFile(file, key);
        if (run !== sequence) return;
        pending[key] = url;
        status('Previzualizare · modificări nesalvate');
      } catch (error) {
        status(error.message, true);
      } finally {
        reading = false;
        paint();
      }
    };
  }

  find('toggle').onclick = () => {
    const open = find('toggle').getAttribute('aria-expanded') !== 'true';
    find('toggle').setAttribute('aria-expanded', String(open));
    const body = document.getElementById('branding-body');
    body.inert = !open;
    body.classList.toggle('is-closed', !open);
  };
  find('reload').onclick = () => { pending = {}; refresh(); };
  find('save').onclick = async () => {
    if (saving || !version || !changed() || !window.AUTH?.isAdmin()) return;
    const run = ++sequence;
    saving = true;
    status();
    paint();
    try {
      const data = await window.cubisBranding.save(window.AUTH.getToken(), { version, images: pending });
      if (run !== sequence) return;
      if (data?.error) {
        if (data.conflict) version = '';
        status(data.error, true);
        return;
      }
      accept(data);
      status('Modificările au fost salvate.');
    } catch {
      status('Salvarea nu a fost confirmată. Verifică rețeaua și reîncearcă.', true);
    } finally {
      saving = false;
      paint();
    }
  };
  window.addEventListener('auth-change', () => {
    if (!window.AUTH?.isAdmin() && (changed() || reading || saving)) {
      sequence++;
      pending = {};
      status();
      paint();
    }
  });
  window.addEventListener('tab-change', e => {
    if (e.detail === 'shop-hero' || e.detail === 'shop-whatsapp' || e.detail === 'shop-phone' || e.detail === 'shop-social' || e.detail === 'shop-filters' || e.detail === 'shop-delivery' || e.detail === 'shop-about') return expandMenu(true);
    if (e.detail !== 'shop-branding' && e.detail !== 'shop-logos') return;
    expandMenu(true);
    refresh();
  });
  // Let a pending native file chooser change event finish before synchronizing.
  window.addEventListener('focus', () => setTimeout(refresh, 300));
  refresh();
})();
