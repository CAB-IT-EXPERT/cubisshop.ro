<?php
declare(strict_types=1);

function navigationAssert(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}

$root = dirname(__DIR__, 2);
$shell = (string)file_get_contents($root . '/website/cubis-storefront.mjs');
$productTemplate = (string)file_get_contents($root . '/website/produs.html');
$product = (string)file_get_contents($root . '/website/cubis-product.mjs');
navigationAssert(str_contains($productTemplate, 'data-site-header') && str_contains($productTemplate, 'data-site-footer')
    && str_contains($productTemplate, 'src="/cubis-product.mjs')
    && str_contains($product, 'from "./cubis-storefront.mjs') && str_contains($product, 'initShell({ active: "catalog" })'),
    'Produsele trebuie să folosească navigarea comună a magazinului.');
navigationAssert(str_contains($shell, 'header.innerHTML = shellHeader(active, filters, config, freeShippingMethods)')
    && str_contains($shell, 'footer.innerHTML = shellFooter(filters, config)')
    && str_contains($shell, 'categoryTree(filters?.categories)') && str_contains($shell, 'aria-label="Categorii principale"'),
    'Navigarea trebuie să folosească arborele public de categorii și datele configurate.');

$last = -1;
foreach (['cs-nav-action--account', 'cs-nav-action--favorites', 'cs-nav-action--cart'] as $action) {
    $pos = strpos($shell, $action, $last + 1);
    navigationAssert($pos !== false && $pos > $last, "Lipsește acțiunea {$action} sau ordinea este greșită.");
    $last = $pos;
}
foreach (['customer ? "/cont" : "/login"', 'const favoritesHref = "/favorite"', 'href="/cos"',
          'data-favorite-count', 'data-cart-count', 'phonePreferences(PREVIEW_DEMO)', 'mountPhone('] as $entry) {
    navigationAssert(str_contains($shell, $entry), "Lipsește integrarea {$entry} din navigarea Cubis.");
}
foreach (['bindMobileDrawer();', 'data-mobile-menu-open', 'data-mobile-menu-close', 'previewUrl("/magazin#catalog")',
          'data-mobile-category-toggle', 'button.setAttribute("aria-expanded", String(!expanded))',
          'opener.setAttribute("aria-expanded", "true")', 'opener.setAttribute("aria-expanded", "false")',
          'if (restoreFocus) opener.focus('] as $entry) {
    navigationAssert(str_contains($shell, $entry), "Navigarea mobilă nu implementează {$entry}.");
}
navigationAssert(!str_contains($productTemplate, 'legal-footer.js') && !str_contains($shell, '>Servicii</a>'),
    'Magazinul nu trebuie să încarce navigarea fostului site de service.');

echo "global_navigation_contract_test: OK\n";
