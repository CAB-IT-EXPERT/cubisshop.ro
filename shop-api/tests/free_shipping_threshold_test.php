<?php
declare(strict_types=1);

require_once __DIR__ . '/../product-page-service.php';

$root = dirname(__DIR__, 2);
$api = file_get_contents($root . '/shop-api/api.php');
$cart = file_get_contents($root . '/website/cubis-cart.mjs');
$checkout = file_get_contents($root . '/website/cubis-checkout.mjs');
$storefront = file_get_contents($root . '/website/cubis-storefront.mjs');

$check = static function (bool $condition, string $message): void {
    if (!$condition) {
        fwrite(STDERR, "free_shipping_threshold_test: {$message}\n");
        exit(1);
    }
};

$check(shopFreeShippingMinimum(300) === 300.0, 'pragul configurat trebuie păstrat inclusiv');
$check(!shopFreeShippingEligible(299.99, 300), '299,99 lei nu trebuie să fie gratuit');
$check(shopFreeShippingEligible(300.00, 300), '300,00 lei trebuie să fie gratuit');
$check(shopFreeShippingEligible(300.01, 300), '300,01 lei trebuie să fie gratuit');
foreach ([
    [399.98, '399.99', '25.00'],
    [399.99, '399.99', '0.00'],
    [100.21 + 299.78, '399.99', '0.00'],
    [400, '399.99', '0.00'],
    [400, null, '25.00'],
    [400, 0, '25.00'],
    [400, 0.001, '25.00'],
] as [$subtotal, $threshold, $expected]) {
    $method = ['cost' => 25, 'free_above' => $threshold, 'eta_label' => '1–2 zile'];
    $check(shopFreeShippingEligible($subtotal, $threshold) === ($expected === '0.00'), "eligibilitate la $subtotal lei, prag $threshold");
    $details = shopProductSeoShippingDetails([$method], $subtotal, 'RON');
    $check($details[0]['shippingRate']['value'] === $expected, "costul livrării din pagina de produs la $subtotal lei, prag $threshold");
}
$check(str_contains($api, "shopFreeShippingEligible(\$subtotal, \$shipping['free_above'])"), 'API-ul nu folosește regula comună');
$check(str_contains($cart, 'commerce.cartSummary(state.config)') && str_contains($cart, 'renderSummary(summary)'),
    'coșul trebuie să afișeze rezumatul comun cu previzualizarea lui');
$check((bool)preg_match('~cartSummary\(config\)\s*\{.*?\bshippingAmount\(methods\[0\], subtotal\)~s', $storefront),
    'rezumatul coșului trebuie să aplice pragul primei metode active');
foreach (['rezumat coș' => $storefront, 'checkout' => $checkout] as $page => $source) {
    $check((bool)preg_match('~import\s*\{[^}]*\bshippingAmount\b[^}]*\}\s*from\s*["\']\./cubis-shipping\.mjs~', $source)
        && str_contains($source, 'shippingAmount('), "$page nu folosește calculul comun al livrării");
}
$check(str_contains($storefront, 'const amount = threshold.toLocaleString'), 'bara nu afișează pragul configurat');
$check(!str_contains($storefront, 'Math.floor(threshold) + 1'), 'bara adaugă în mod incorect un leu la prag');

echo "free_shipping_threshold_test: OK\n";
