<?php
declare(strict_types=1);
require_once __DIR__ . '/../product-page-service.php';

$product = [
    'id' => 'example', 'slug' => 'maneta-test', 'name' => 'Manetă test', 'price' => 80,
    'category_id' => '3', 'category_ids' => ['4', '3'], 'category_name' => 'Denumire veche',
    'images' => [['url' => 'https://cubisshop.ro/assets/cubis-shop-icon.png']],
];
$categories = [
    ['id' => 3, 'name' => 'Manete accelerație', 'slug' => 'manete-acceleratie', 'parent_id' => '2'],
    ['id' => 4, 'name' => 'Alte accesorii', 'slug' => 'alte-accesorii'],
    ['id' => 1, 'name' => 'TROTINETE ELECTRICE', 'slug' => 'trotinete-electrice'],
    ['id' => 2, 'name' => 'Cabluri & mufe', 'slug' => 'cabluri-mufe', 'parent_id' => 1],
];
$html = shopProductSeoRender($product, ['breadcrumb_categories' => $categories]);
preg_match_all('#<script type="application/ld\+json" data-gt-breadcrumb-schema>(.*?)</script>#s', $html, $schemas);
if (count($schemas[1]) !== 1) throw new RuntimeException('Expected exactly one breadcrumb schema.');
$schema = json_decode($schemas[1][0], true, 512, JSON_THROW_ON_ERROR);
preg_match('#<nav[^>]*data-product-breadcrumb[^>]*>(.*?)</nav>#s', $html, $nav);
preg_match_all('#<a href="([^"]+)">([^<]+)</a>#', $nav[1], $anchors);
$names = ['Acasă', 'Trotinete electrice', 'Cabluri & mufe', 'Manete accelerație'];
$paths = ['/', '/magazin?category=trotinete-electrice', '/magazin?category=cabluri-mufe', '/magazin?category=manete-acceleratie'];
if ($anchors[1] !== $paths || array_map('html_entity_decode', $anchors[2]) !== $names || !str_contains($nav[1], 'Cabluri &amp; mufe')) {
    throw new RuntimeException('Unexpected category links in generated product HTML.');
}
if ($schema['@type'] !== 'BreadcrumbList' || count($schema['itemListElement']) !== count($names)) {
    throw new RuntimeException('Incomplete breadcrumb data.');
}
foreach ($schema['itemListElement'] as $index => $item) {
    if ($item['position'] !== $index + 1 || $item['name'] !== $names[$index] || $item['item'] !== 'https://cubisshop.ro' . $paths[$index]) {
        throw new RuntimeException('Structured data differs from visible links.');
    }
}
$categories[2]['parent_id'] = '3';
if (count(shopProductSeoTrail($product, $categories)) !== 4 || shopProductSeoTrail([], [])[1]['href'] !== '/magazin') {
    throw new RuntimeException('Broken hierarchy fallback.');
}
echo "product_breadcrumbs_test: OK\n";
