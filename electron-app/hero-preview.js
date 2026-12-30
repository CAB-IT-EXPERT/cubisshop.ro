const fs = require('node:fs/promises');
const path = require('node:path');

// Keep the storefront in its own origin. Only the public home page and its
// dependencies are served here, never a renderer file or an admin endpoint.
const scheme = 'cubis-preview';
const types = {
  '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
};
const policy = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "font-src 'self'", "img-src 'self' data: https://cubisshop.ro",
  "connect-src 'self' https://cubisshop.ro/shop-api/branding-api.php https://cubisshop.ro/shop-api/phone-api.php https://cubisshop.ro/shop-api/social-api.php",
  "base-uri 'none'", "form-action 'none'",
].join('; ');

function publicQuery(params) {
  const action = params.get('action');
  if (['publicShopConfig', 'publicCatalogFilters', 'publicFreeShippingBanners'].includes(action)) return 'action=' + action;
  const page = params.get('page');
  if (action === 'publicProductsPage' && /^[1-9]\d{0,4}$/.test(page)) {
    return 'action=publicProductsPage&page_size=200&page=' + page;
  }
}

function createPreviewHandler(root, readPublic = fetch) {
  return async request => {
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.protocol !== scheme + ':' || url.host !== 'shop') {
      return new Response(null, { status: 403 });
    }
    if (url.pathname === '/shop-api/api-v2.php') {
      const query = publicQuery(url.searchParams);
      if (!query) return new Response(null, { status: 403 });
      // Rebuild anonymous GETs. Never pass a request body, cookie or token from the editor.
      try {
        const response = await readPublic('https://cubisshop.ro/shop-api/api-v2.php?' + query, {
          credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(8500),
        });
        if (response.ok) return Response.json(await response.json(), { headers: { 'Cache-Control': 'no-store' } });
      } catch { /* The banner is still rendered locally when the catalog is unavailable. */ }
      return new Response(null, { status: 502 });
    }
    let file = url.pathname;
    if (file === '/' && ['hero', 'page'].includes(url.searchParams.get('cubisPreview'))) {
      file = '/index.html';
    } else if (!/^\/cubis-[a-z0-9-]+\.(mjs|css)$/.test(file) &&
      !/^\/assets\/(?:[a-z0-9-]+\/)*[a-zA-Z0-9_-]+\.(png|jpg|webp|svg|woff2)$/.test(file)) {
      return new Response(null, { status: 404 });
    }
    try {
      const content = await fs.readFile(path.join(root, file));
      return new Response(content, { headers: {
        'Content-Type': types[path.extname(file)],
        'Content-Security-Policy': policy,
        'X-Content-Type-Options': 'nosniff',
      } });
    } catch {
      return new Response(null, { status: 404 });
    }
  };
}

module.exports = { scheme, createPreviewHandler };
