<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once dirname(__DIR__) . '/api.php';

function checkLogo(bool $ok, string $message): void {
    if (!$ok) throw new RuntimeException($message);
}
$config = ['public_base_url' => 'https://cubisshop.ro/shop-api/'];
$path = 'uploads/manufacturers/' . str_repeat('a',32) . '.png';
$public = manufacturerRow(['is_active'=>1, 'logo_path'=>$path], $config);
checkLogo($public['logo_url'] === $config['public_base_url'] . $path && !isset($public['logo_path']), 'URL invalid.');
foreach ([null, 'uploads/categories/test.jpg', '../config.php', $path . '.php'] as $bad) {
    $row = manufacturerRow(['is_active'=>1, 'logo_path'=>$bad], $config);
    checkLogo($row['logo_url'] === null && !array_key_exists('logo_path', $row), 'Cale invalidă expusă.');
}
writeManufacturerLogo([], $path, function($next) use($path) {
    checkLogo($next === $path, 'Un client vechi a pierdut logo-ul.');
});
$png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
foreach (['!!!',base64_encode('<svg/>'),substr($png,0,60),base64_encode(str_repeat('x', 2097153))] as $data) {
    try {
        writeManufacturerLogo(['logo_base64'=>$data], null, function() { throw new RuntimeException('Fișier invalid acceptat.'); });
        throw new RuntimeException('Lipsește validarea.');
    } catch (InvalidArgumentException $expected) {}
}
$created = null;
try {
    writeManufacturerLogo(['logo_base64'=>$png], null, function($next) use(&$created) {
        $created = dirname(__DIR__) . '/' . $next;
        checkLogo(is_file($created), 'Nu s-a salvat fișierul.');
        throw new LogicException('Simulare salvare eșuată');
    });
} catch (LogicException $expected) {}
checkLogo($created && !file_exists($created), 'Fișier rămas după o salvare eșuată.');
echo "OK manufacturer logo\n";
