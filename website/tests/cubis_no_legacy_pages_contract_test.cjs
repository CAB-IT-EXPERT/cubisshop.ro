const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const websiteRoot = path.resolve(__dirname, "..");

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(absolute) : [absolute];
  });
}

function relative(absolute) {
  return path.relative(websiteRoot, absolute).replaceAll(path.sep, "/");
}

const files = walk(websiteRoot);
const htmlFiles = files.filter((file) => path.extname(file) === ".html").map(relative).sort();
assert.deepEqual(htmlFiles, [
  "404.html",
  "accesibilitate.html",
  "checkout.html",
  "conditii-b2b.html",
  "cont-nou.html",
  "cont.html",
  "contact.html",
  "cos.html",
  "despre-noi.html",
  "download-app-admin-only/index.html",
  "favorite.html",
  "garantii-si-reclamatii.html",
  "index.html",
  "livrare-si-plata.html",
  "login.html",
  "magazin.html",
  "plata-esuata.html",
  "plata-finalizata.html",
  "plata-si-facturare.html",
  "politica-cookies.html",
  "politica-de-confidentialitate.html",
  "politica-de-retur.html",
  "produs.html",
  "resetare-parola.html",
  "siguranta-produselor.html",
  "solicita-retur.html",
  "solutionarea-litigiilor.html",
  "termeni-si-conditii.html",
  "urmarire-comanda.html",
]);

const assetFiles = files
  .filter((file) => relative(file).startsWith("assets/"))
  .map(relative)
  .sort();
assert.deepEqual(assetFiles, [
  "assets/anpc-sal.png",
  "assets/apple-pay-mark.svg",
  "assets/brands/anker.svg",
  "assets/brands/garmin.svg",
  "assets/brands/gopro.svg",
  "assets/brands/insta360.svg",
  "assets/brands/kugoo.svg",
  "assets/brands/kukirin.webp",
  "assets/brands/ninebot.png",
  "assets/brands/samsung.svg",
  "assets/brands/ugreen.png",
  "assets/brands/xiaomi.svg",
  "assets/cab-it-original.png",
  "assets/catalog-empty.svg",
  "assets/cubis-about-cover.webp",
  "assets/cubis-account-parcel.webp",
  "assets/cubis-card-online.svg",
  "assets/cubis-cash-on-delivery.svg",
  "assets/cubis-favicon.png",
  "assets/cubis-hero-icons.svg",
  "assets/cubis-home-hero-background.png",
  "assets/cubis-home-hero-desktop.png",
  "assets/cubis-home-hero-mobile.png",
  "assets/cubis-newsletter-mail.svg",
  "assets/cubis-popular-brands-strip.png",
  "assets/cubis-privacy-shield.png",
  "assets/cubis-shop-icon.png",
  "assets/cubis-shop-logo.png",
  "assets/fonts/Manrope-LICENSE.txt",
  "assets/fonts/manrope-latin-ext.woff2",
  "assets/fonts/manrope-latin.woff2",
  "assets/garantie-legala-ue-ro.pdf",
  "assets/garantie-legala-ue-ro.png",
  "assets/google-pay-mark.svg",
  "assets/mufe-si-porturi-de-incarcare.jpg",
  "assets/payments/apple-pay.svg",
  "assets/payments/google-pay.svg",
  "assets/payments/mastercard.svg",
  "assets/payments/stripe.svg",
  "assets/payments/visa.svg",
]);

const visibleLegacyIdentity = /G-Trots|GTrots|g-trots|assets\/logo\.(?:png|svg)|theme\.(?:css|js)/i;
for (const htmlFile of htmlFiles) {
  const source = fs.readFileSync(path.join(websiteRoot, htmlFile), "utf8");
  assert.equal(visibleLegacyIdentity.test(source), false, `${htmlFile} conține o referință vizibilă legacy`);
}

const htaccess = fs.readFileSync(path.join(websiteRoot, ".htaccess"), "utf8");
assert.match(htaccess, /RewriteRule \^magazin\/produs\/\[\^\/\]\+\/\?\$ \/cubis-discovery\.php \[END\]/);
const discoveryRoutes = [...htaccess.matchAll(/RewriteRule (\S+) \/cubis-discovery\.php \[END\]/g)]
  .map(([, pattern]) => new RegExp(pattern));
for (const route of [
  'sitemap-produse.xml', 'sitemap-produse-2.xml', 'sitemap-categorii.xml', 'google-products.xml',
  'sitemap.txt', 'sitemap-produse.txt', 'sitemap-produse-2.txt', 'sitemap-categorii.txt',
  'catalog-produse.txt', 'catalog-produse-2.txt', 'magazin/produs/camera-x5/fisa.txt',
]) assert.ok(discoveryRoutes.some(pattern => pattern.test(route)), route);
for (const route of ['sitemap-produse-0.txt', 'magazin/produs/camera-x5/extra/fisa.txt', 'google-products.txt']) {
  assert.ok(!discoveryRoutes.some(pattern => pattern.test(route)), route);
}
assert.doesNotMatch(htaccess, /REQUEST_FILENAME}\/index\.html|legal-footer|GT_PRIVATE_PAGE/);

console.log(`Cubis legacy-removal contract OK (${htmlFiles.length} pagini HTML, ${assetFiles.length} asset-uri).`);
