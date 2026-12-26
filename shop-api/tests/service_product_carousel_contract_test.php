<?php
declare(strict_types=1);

$root = dirname(__DIR__, 2);
$script = (string)file_get_contents($root . '/website/cubis-home.mjs');
$styles = (string)file_get_contents($root . '/website/cubis-storefront.css');
$store = (string)file_get_contents($root . '/website/cubis-storefront.mjs');

$assert = static function (bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
};

$assert(!is_file($root . '/website/service-trotinete-electrice.html'), 'Pagina service generată pentru G-Trots nu trebuie transferată în Cubis Shop.');
$assert(str_contains($script, 'data.catalog()') && str_contains($script, 'renderProducts(products);')
    && str_contains($store, 'await api("publicProductsPage"'), 'Caruselul trebuie să folosească produsele publice din API.');
$assert(str_contains($script, 'orderBy(products, product => product.viewCount)')
    && str_contains($script, 'featuredRows.map(product => productCard(product))')
    && str_contains($script, 'recentRows.map(product => productCard(product))'), 'Caruselele de produse populare și produse noi trebuie alimentate separat.');
$assert(str_contains($script, 'manualMove(-1)') && str_contains($script, 'manualMove(1)')
    && str_contains($script, 'requestAnimationFrame(frame)') && str_contains($script, 'prefers-reduced-motion'),
    'Caruselul trebuie să permită navigarea manuală și reducerea animațiilor.');
$assert(preg_match('/\.cs-product-grid--carousel \{[^}]*overflow-x: auto[^}]*scroll-snap-type: x mandatory/', $styles)
    && str_contains($styles, '.cs-product-grid--carousel > .cs-product-card { flex-basis: calc((100% - 8px) / 2)'),
    'Caruselul trebuie să permită derularea tactilă și două carduri pe mobil.');

echo "service_product_carousel_contract_test: OK\n";
