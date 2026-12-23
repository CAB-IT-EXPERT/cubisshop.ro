<?php
declare(strict_types=1);

function slugContractAssert(bool $condition, string $message): void {
    if (!$condition) {
        fwrite(STDERR, "FAIL: {$message}\n");
        exit(1);
    }
}

$root = dirname(__DIR__, 2);
$api = file_get_contents($root . '/shop-api/api.php');
$mobile = file_get_contents($root . '/components/ShopProductsManager.tsx');
$desktop = file_get_contents($root . '/electron-app/renderer/js/shop-commerce.js');
$mobileApi = file_get_contents($root . '/services/shopApi.ts');
$desktopApi = file_get_contents($root . '/electron-app/renderer/js/shop-api.js');

slugContractAssert(is_string($api) && str_contains($api, "function productSlugAvailability"), 'API-ul trebuie să aibă verificare dedicată pentru slug.');
slugContractAssert(str_contains($api, "\$action === 'checkProductSlug'"), 'Endpoint-ul checkProductSlug trebuie să existe.');
slugContractAssert(str_contains($api, "requireAvailableProductSlug(\$db, \$payload['slug_source'])"), 'Crearea trebuie să blocheze slug-urile duplicate.');
slugContractAssert(str_contains($api, "requireAvailableProductSlug(\$db, \$payload['slug_source'], \$id)"), 'Editarea trebuie să excludă produsul curent din verificare.');
slugContractAssert(str_contains($mobileApi, 'checkProductSlug:'), 'Clientul mobil trebuie să expună verificarea slug-ului.');
slugContractAssert(str_contains($desktopApi, 'checkProductSlug:'), 'Clientul desktop trebuie să expună verificarea slug-ului.');
slugContractAssert(str_contains($mobile, 'slugLookupSequence') && str_contains($mobile, 'Adresă disponibilă') && str_contains($mobile, 'Adresă indisponibilă'), 'Editorul mobil trebuie să verifice asincron și să afișeze starea adresei produsului.');
slugContractAssert(str_contains($desktop, 'scheduleProductSlugCheck') && str_contains($desktop, 'validateProductSlugAvailability'), 'Editorul desktop trebuie să verifice la tastare și înainte de salvare.');
slugContractAssert(str_contains($mobile, 'generatedMetaTitle') && str_contains($mobile, 'generatedMetaDescription'), 'Editorul mobil trebuie să genereze automat meta-date editabile.');
slugContractAssert(str_contains($desktop, 'generatedProductMetaTitle') && str_contains($desktop, 'generatedProductMetaDescription'), 'Editorul desktop trebuie să genereze automat meta-date editabile.');

fwrite(STDOUT, "Product slug availability contract passed.\n");
