<?php
declare(strict_types=1);

function mobileCatalogFilterAssert(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}

$root = dirname(__DIR__, 2);
$html = file_get_contents($root . '/website/magazin.html');
$script = file_get_contents($root . '/website/cubis-catalog.mjs');
$liveShop = file_get_contents($root . '/website/cubis-storefront.mjs');
$styles = file_get_contents($root . '/website/cubis-catalog.css');
$search = file_get_contents($root . '/website/cubis-product-search.mjs');

mobileCatalogFilterAssert(is_string($html) && str_contains($html, 'data-mobile-filter-count hidden'), 'Butonul mobil de filtre trebuie să includă badge-ul filtrelor active.');
mobileCatalogFilterAssert(is_string($script) && str_contains($html, 'cubis-catalog.mjs')
    && str_contains($script, 'event.target.name === "category" && event.target.checked && panel.classList.contains("is-open")) close();'),
    'Selectarea unei categorii trebuie să închidă doar panoul mobil deschis.');
mobileCatalogFilterAssert(str_contains($script, 'mobileCount.hidden = activeFilterCount() === 0'), 'Badge-ul trebuie ascuns când nu există filtre active.');
mobileCatalogFilterAssert(is_string($styles) && str_contains($styles, '.cs-filter-options input:checked::before'), 'Categoria selectată trebuie evidențiată vizual pe mobil și tabletă.');
mobileCatalogFilterAssert(
    is_string($liveShop)
    && str_contains($liveShop, 'publicProductsPage')
    && str_contains($liveShop, 'data.catalog().then(rows => catalogSearch.init(rows))')
    && str_contains($script, 'const readFacts = p => productFacts(p, state.categoryNames, state.filterConfig.specifications?.[p.apiId])')
    && str_contains($script, 'products.map(readFacts)')
    && str_contains($script, 'filtersForPage(list.filters, selected?.id, state.filters.categories, products, facts)')
    && str_contains($script, 'customOptions(filters, products, state.filters.categories, facts,')
    && str_contains($script, 'products:state.products, facts:state.products.map(readFacts)'),
    'Produsele noi din API trebuie încărcate automat în catalogul și căutarea magazinului.'
);
mobileCatalogFilterAssert(
    str_contains($script, 'searchProducts(state.products, state.query)')
    && str_contains($search, 'p.sku') && str_contains($search, 'p.name') && str_contains($search, 'p.product_model')
    && str_contains($search, 'p.manufacturer_name') && str_contains($search, 'p.brandNames') && str_contains($search, 'p.short_description'),
    'Căutarea trebuie să folosească produsele curente, codul, titlul, modelul, producătorul, compatibilitatea și descrierea scurtă.'
);

echo "mobile_catalog_filter_contract_test: OK\n";
