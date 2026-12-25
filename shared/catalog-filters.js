// Expose the public catalog to the sandbox, never an admin session or a URL to fetch.
const editorHtml = () => require('./catalog-filters-frame.json').html;
const fields = ['id','name','category_id','category_ids','category_name','sku','product_model','short_description',
  'manufacturer_name','price','sale_price','promotion_price','price_before_promotion','stock_mode','stock_quantity',
  'stock_available','review_average','brands','variants','specifications'];

async function json(url, options = {}, send = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await send(url, { cache: 'no-store', redirect: 'error', signal: controller.signal, ...options });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      const error = new Error(data?.error || 'Nu s-au putut încărca datele magazinului.');
      error.conflict = response.status === 409;
      throw error;
    }
    return data;
  } finally { clearTimeout(timer); }
}

async function request({ base, token, send }, message) {
  if (!token || message?.source !== 'cubis-filters' || !['load','save','names','check'].includes(message.type)) return null;
  const reply = { source: 'cubis-filters-app', type: message.type };
  const save = message.type === 'save';
  try {
    const endpoint = base + '/catalog-filters-api.php';
    const read = (url, options) => json(url, options, send);
    if (message.type === 'check') {
      const { version } = await read(endpoint);
      return { ...reply, version, previous: message.version };
    }
    if (message.type === 'names') {
      const { names } = await read(endpoint + '?names=1');
      const unique = new Map();
      for (const name of Array.isArray(names) ? names : []) {
        if (typeof name !== 'string') continue;
        const key = name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
        if (key && !unique.has(key)) unique.set(key,name);
      }
      return { ...reply, names:[...unique.values()] };
    }
    const settings = read(endpoint + (save ? '' : '?editor=1'), save ? {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Auth-Token': token },
      body: JSON.stringify({ version: message.version, settings: message.settings, uploads: message.uploads }),
    } : {});
    const catalogUrl = base + '/api-v2.php?action=';
    const [result, catalog, products] = await Promise.all([
      settings, !save && read(catalogUrl + 'publicCatalogFilters'), !save && read(catalogUrl + 'publicProducts'),
    ]);
    if (!result.version || (!save && (!Array.isArray(catalog.categories) || !Array.isArray(products)))) {
      throw new Error('Datele catalogului sunt incomplete. Încearcă din nou.');
    }
    return {
      ...reply, settings: result.settings, version: result.version,
      ...(!save && {
        icons: result.icons || {},
        supportsValueScope: result.supportsValueScope === true,
        categories: catalog.categories.map(({ id, name, parent_id }) => ({ id: String(id), name, parent_id: parent_id ? String(parent_id) : null })),
        attributesUnavailable: result.specifications === null || result.specificationsIncomplete === true,
        products: products.map(p => ({
          ...Object.fromEntries(fields.map(key => [key, p[key]])),
          specifications: result.specifications?.[p.id] ?? p.specifications ?? [],
        })),
      }),
    };
  } catch (error) {
    return { ...reply, conflict: !!error.conflict, error: error instanceof TypeError || error.name === 'AbortError' || error.name === 'FetchError'
      ? 'Verifică conexiunea la magazin.' : error.message };
  }
}
module.exports = { editorHtml, request };
