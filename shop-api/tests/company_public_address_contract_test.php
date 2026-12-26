<?php
declare(strict_types=1);

function publicAddressAssert(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}

$root = dirname(__DIR__, 2);
$api = (string)file_get_contents($root . '/shop-api/api.php');
$mobile = (string)file_get_contents($root . '/components/ShopCompanySettingsManager.tsx');
$mobileApi = (string)file_get_contents($root . '/services/shopApi.ts');
$desktop = (string)file_get_contents($root . '/electron-app/renderer/js/shop-commerce.js');
$contact = (string)file_get_contents($root . '/website/contact.html');
$contactScript = (string)file_get_contents($root . '/website/cubis-contact.mjs');
$contactStyles = (string)file_get_contents($root . '/website/cubis-contact.css');
$footer = (string)file_get_contents($root . '/website/cubis-storefront.mjs');
$legal = (string)file_get_contents($root . '/website/cubis-legal.mjs');

publicAddressAssert(str_contains($api, "physical_address VARCHAR(255) NOT NULL DEFAULT 'București–Ilfov'"), 'Lipsește coloana pentru adresa publică.');
publicAddressAssert(str_contains($api, "'physical_address' => \$field('physical_address', 255)"), 'API-ul nu validează adresa publică.');
publicAddressAssert(str_contains($api, "'physical_address' => trim((string)(\$companyTax['physical_address']"), 'Configurația publică nu expune adresa publică.');
publicAddressAssert(str_contains($api, 'syncPublicCompanyContactPage($savedCompany)'), 'Salvarea firmei nu sincronizează HTML-ul Contact pentru crawlere.');
publicAddressAssert(!str_contains($api, 'syncPublicCompanyServicePage'), 'API-ul încă încearcă să sincronizeze pagini dedicate modulului service.');

publicAddressAssert(str_contains($mobileApi, 'physical_address: string;'), 'Tipul mobil nu conține adresa publică.');
publicAddressAssert(str_contains($mobile, 'label="Adresă fizică sau zonă deservită" value={company.physical_address}') && str_contains($mobile, "update('physical_address'"), 'Aplicația mobilă nu permite editarea adresei publice.');
publicAddressAssert(str_contains($desktop, 'shop-company-physical-address') && str_contains($desktop, 'physical_address:'), 'Aplicația desktop nu permite editarea adresei publice.');

publicAddressAssert(str_contains($contact, '<form data-contact-form data-channel="email"')
    && str_contains($contactScript, 'commerceApiRequest("sendContactMessage"')
    && str_contains($contactScript, 'company?.whatsapp_number') && str_contains($contactScript, 'https://wa.me/${number}')
    && str_contains($contactScript, 'dialNumber(company?.phone)'), 'Contact trebuie să păstreze adresele și numerele configurate pentru fiecare canal.');
publicAddressAssert(str_contains($contactStyles, '@media (max-width: 390px)'), 'Adaptarea pentru telefoane mici lipsește.');
// The service area may be a region, not a street address. Cubis lists it
// separately in the merchant information instead of placing it on a map.
publicAddressAssert(str_contains($legal, '["Adresă publică / zonă", company.physical_address]'),
    'Datele comerciantului trebuie să afișeze adresa publică din administrare.');
publicAddressAssert(str_contains($footer, 'cleanCompany(config?.company)') && str_contains($footer, 'clean(source.address)')
    && str_contains($footer, 'escapeHtml(company.address)'), 'Footerul nu folosește adresa firmei din configurare.');
publicAddressAssert(!is_file($root . '/website/service-trotinete-electrice.html'), 'Pagina service generată din conținutul G-Trots nu trebuie transferată în Cubis.');
publicAddressAssert(!is_file($root . '/website/service-trotinete-electrice-bucuresti.html'), 'Pagina service locală generată din conținutul G-Trots nu trebuie transferată în Cubis.');

echo "company_public_address_contract_test: OK\n";
