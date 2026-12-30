const { Buffer } = require('node:buffer');
const { scheme, createPreviewHandler } = require('../electron-app/hero-preview');

// The page uses absolute paths for its modules, styles, assets and public catalog.
// Reuse Electron's read-only allowlist. Other requests still belong to Metro.
function withBannerPreview(metro, storefront, readPublic) {
  const preview = createPreviewHandler(storefront, readPublic);
  return async (req, res, next) => {
    if (req.method !== 'GET' || !/^\/(?:_cubis-banner\/\?|cubis-[a-z0-9-]+\.(?:mjs|css)\b|assets\/|shop-api\/api-v2\.php\?action=public)/.test(req.url)) {
      return metro(req, res, next);
    }
    try {
      const route = req.url.replace(/^\/_cubis-banner\//, '/');
      const response = await preview({ method: 'GET', url: scheme + '://shop' + route });
      if (response.status === 404) return metro(req, res, next);
      // Apply the sandbox to the document itself. A same-origin frame can
      // remove an iframe attribute but cannot remove its response policy.
      if (response.headers.get('content-type')?.startsWith('text/html')) {
        response.headers.set('Content-Security-Policy', response.headers.get('Content-Security-Policy') +
          "; sandbox allow-scripts allow-same-origin; frame-ancestors 'self'");
      }
      res.writeHead(response.status, { ...Object.fromEntries(response.headers), 'Cache-Control': 'no-store' });
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      next(error);
    }
  };
}

module.exports = { withBannerPreview };
