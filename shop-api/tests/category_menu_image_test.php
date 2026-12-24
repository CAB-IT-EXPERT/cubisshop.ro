<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once dirname(__DIR__) . '/api.php';

function checkMenuPhoto(bool $ok, string $message): void {
    if (!$ok) throw new RuntimeException($message);
}

$config = ['public_base_url' => 'https://cubisshop.ro/shop-api/'];
$original = ['is_active' => 1, 'thumbnail_path' => 'https://example.test/t.png', 'menu_image_path' => 'uploads/categories/example.webp'];
$public = categoryRow($original, $config);
checkMenuPhoto($public['thumbnail_url'] === $original['thumbnail_path'], 'Miniatură externă schimbată.');
checkMenuPhoto($public['menu_image_url'] === 'https://cubisshop.ro/shop-api/uploads/categories/example.webp', 'URL meniu incorect.');
checkMenuPhoto(!array_key_exists('menu_image_path', $public) && !array_key_exists('thumbnail_path', $public), 'Cale internă expusă.');
checkMenuPhoto(categoryRow(['is_active'=>1], $config)['menu_image_url'] === null, 'Lipsa imaginii trebuie păstrată.');

$legacy = ['thumbnail_path' => 'https://example.test/t.png', 'menu_image_path' => 'https://example.test/m.png'];
foreach ([[],$legacy] as $current) {
    foreach ([[], ['menu_image_remove'=>true], ['thumbnail_remove'=>true]] as $body) {
        $written = null;
        writeCategoryImages($body, $current, function ($thumbnail, $menu) use (&$written) { $written = [$thumbnail, $menu]; });
        checkMenuPhoto($written === [
            !empty($body['thumbnail_remove']) ? null : ($current['thumbnail_path'] ?? null),
            !empty($body['menu_image_remove']) ? null : ($current['menu_image_path'] ?? null),
        ], 'Cele două imagini trebuie editate independent.');
    }
}
try {
    writeCategoryImages(['menu_image_base64'=>'ZmlsZQ=='], $legacy, function () { throw new RuntimeException('Invalid upload written'); });
    throw new RuntimeException('Fișierul invalid nu a fost respins.');
} catch (InvalidArgumentException $expected) {}
echo "category-menu-image: OK\n";
