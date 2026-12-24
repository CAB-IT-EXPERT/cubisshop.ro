<?php
declare(strict_types=1);

$root = dirname(__DIR__, 2);
define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once dirname(__DIR__) . '/api.php';
$api = (string)file_get_contents($root . '/shop-api/api.php');
$storefront = (string)file_get_contents($root . '/website/cubis-storefront.mjs');
$homepage = (string)file_get_contents($root . '/website/cubis-home.mjs');
$failures = [];
$expect = static function (bool $condition, string $message) use (&$failures): void {
    if (!$condition) $failures[] = $message;
};

$product = [
    'category_id' => 'primary', 'category_ids' => ['primary', 'secondary'],
    'variants' => [['id' => 'variant']], 'price' => 80, 'sale_price' => null, 'discount_value' => null,
    'featured_rank' => null, 'promotion_price' => null, 'price_before_promotion' => null,
    'legal_warranty_months' => null, 'commercial_warranty_months' => null, 'review_average' => null,
];
$product['product_model'] = 'G2';
$public = publicCatalogProductRow($product);
$compact = compactPublicCatalogPayload([$public])['p'][0];
$expect($compact[41] === 'G2', 'Modelul trebuie să fie disponibil căutării.');
$expect($public['category_ids'] === $product['category_ids'], 'Lipsesc categorii secundare în catalog.');
$expect(array_slice($compact, 39, 2) === [$product['variants'], $product['category_ids']], 'Catalogul compact trebuie să păstreze variantele și toate categoriile.');
unset($product['category_ids']);
$expect(publicCatalogProductRow($product)['category_ids'] === ['primary'], 'Produsele vechi își păstrează categoria principală.');

$expect(
    str_contains($api, 'p.is_featured, p.featured_rank, p.view_count, p.created_at,'),
    'Interogarea catalogului public nu citește view_count și created_at.'
);
$expect(
    str_contains($api, "'view_count' => max(0, (int)(\$row['view_count'] ?? 0))")
        && str_contains($api, "'created_at' => (string)(\$row['created_at'] ?? '')"),
    'Forma publică a produsului nu expune metadatele pentru popularitate și noutate.'
);
$expect(
    str_contains($api, "max(0, (int)(\$product['view_count'] ?? 0)),")
        && str_contains($api, "(string)(\$product['created_at'] ?? ''),"),
    'Payload-ul compact al catalogului nu include view_count și created_at.'
);
$expect(
    str_contains($storefront, '"review_count", "review_average", "view_count", "created_at"')
        && str_contains($storefront, 'viewCount:')
        && str_contains($storefront, 'createdAt:'),
    'Storefront-ul nu decodează metadatele publice adăugate.'
);
$expect(
    str_contains($homepage, 'product => product.viewCount')
        && str_contains($homepage, 'product.createdAt'),
    'Homepage-ul nu sortează produsele populare și noi după metadatele reale.'
);

if ($failures) {
    fwrite(STDERR, "Contract metadate catalog public: " . count($failures) . " verificări eșuate:\n- " . implode("\n- ", $failures) . "\n");
    exit(1);
}

echo "Contract metadate catalog public validat: view_count și created_at ajung în homepage.\n";
