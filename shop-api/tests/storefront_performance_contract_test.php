<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

$read = static function (string $file): string {
    $path = dirname(__DIR__, 2) . '/' . $file;
    if (!is_file($path) || ($source = file_get_contents($path)) === false) {
        throw new RuntimeException("Fișierul $file lipsește sau nu poate fi citit.");
    }
    return str_replace("\r\n", "\n", $source);
};
$api = $read('shop-api/api.php');
$commerce = $read('website/cubis-commerce-api.mjs');
$checkoutPage = $read('website/checkout.html');
$checkout = $read('website/cubis-checkout.mjs');
$login = $read('website/login.html');
$register = $read('website/cont-nou.html');
$account = $read('website/cubis-auth.mjs');
$accountStyles = $read('website/cubis-auth.css');
$failures = [];
$expect = static function (bool $condition, string $message) use (&$failures): void {
    if (!$condition) $failures[] = $message;
};

$expect(str_contains($api, "\$action === 'publicCheckoutProducts' && \$method === 'POST'"), 'API-ul nu expune catalogul restrâns pentru checkout.');
$expect(
    str_contains($api, "LEFT JOIN shop_categories c ON c.id = p.category_id\n                LEFT JOIN shop_manufacturers m ON m.id = p.manufacturer_id\n                WHERE ' . implode(' AND ', \$where)"),
    'Numărarea catalogului paginat nu include relațiile folosite de filtrele publice.'
);
$expect(str_contains($api, "p.slug IN ({\$checkoutPlaceholders}) OR p.id IN ({\$checkoutPlaceholders})"), 'Produsele checkout nu sunt filtrate după identificatorii din coș.');
$expect(
    str_contains($checkoutPage, '/cubis-checkout.mjs') && str_contains($checkout, '/cubis-commerce-api.mjs')
    && preg_match('~products:\s*ids\s*=>\s*commerceApiRequest\("publicCheckoutProducts",\s*\{[^}]*method:\s*"POST"[^}]*body:\s*\{\s*ids\s*\}~', $commerce)
    && str_contains($checkout, 'checkoutApi.products([...new Set(state.cart.map(row => cartProductId(row.id)))])'),
    'Checkout-ul trebuie să trimită prin POST doar identificatorii unici din coș.'
);
$expect(!preg_match('~\bpublicProducts(?:Compact|Page)?\b|\b(?:catalogApi\.products|data\.catalog)\s*\(~', $checkout),
    'Checkout-ul încă descarcă întregul catalog.');
$expect(
    preg_match('~if\s*\(!state\.cart\.length\)\s*\{[^}]*elements\.empty\.hidden\s*=\s*false;[^}]*return;\s*\}~', $checkout, $empty, PREG_OFFSET_CAPTURE)
    && $empty[0][1] < strpos($checkout, 'checkoutApi.products('),
    'Coșul gol trebuie afișat înainte de cererea pentru produse.'
);

foreach ([$login, $register] as $page) {
    $expect(str_contains($page, '/cubis-auth.mjs') && str_contains($page, '/cubis-auth.css'), 'Pagina nu încarcă formularul Cubis.');
    $expect(str_contains($page, 'data-google-auth aria-busy="true"'), 'Butonul Google nu este randat direct în HTML.');
    $expect(!str_contains($page, 'https://accounts.google.com'), 'Pagina pornește o conexiune Google înainte de configurarea Cubis.');
}
$expect(
    str_contains($commerce, 'authConfig: () => commerceApiRequest("customerAuthConfig"')
    && str_contains($account, '/cubis-commerce-api.mjs')
    && preg_match('~await customerApi\.authConfig\(\);\s*const clientId = [^;]*config\??\.google_client_id[^;]*;\s*if\s*\(!clientId\)\s*\{\s*disableGoogle\([^;]+;\s*return;\s*\}\s*await ensureGoogleScript\(\)~', $account)
    && substr_count($account, 'ensureGoogleScript(') === 2,
    'Scriptul Google trebuie încărcat numai după confirmarea unui client ID Cubis.'
);
$expect(str_contains($account, 'Autentificarea Google este dezactivată până la configurarea contului Cubis Shop.'), 'Interfața nu explică starea Google dezactivată.');
$expect(
    preg_match('~@media\s*\(max-width:\s*900px\)\s*\{[^@]*?\.cs-auth-shell\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)~', $accountStyles)
    && preg_match('~\.cs-auth-form__grid\s*\{[^}]*repeat\(2,\s*minmax\(0,\s*1fr\)\)~', $accountStyles),
    'Formularul trebuie să adapteze coloanele la lățimea tabletei.'
);
foreach (['.cs-auth-panel', '.cs-auth-field', '.cs-auth-input', '.cs-auth-input input'] as $selector) {
    $expect((bool)preg_match('~' . preg_quote($selector, '~') . '\s*\{[^}]*min-width:\s*0[;}]~', $accountStyles),
        "Elementul $selector poate depăși lățimea formularului.");
}

if ($failures) {
    fwrite(STDERR, "Performanță storefront: " . count($failures) . " verificări eșuate:\n- " . implode("\n- ", $failures) . "\n");
    exit(1);
}

echo "Performanță storefront validată: checkout restrâns la coș, Google inert până la configurarea Cubis.\n";
