<?php
declare(strict_types=1);

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    http_response_code(405);
    header('Allow: POST');
    exit('Metodă indisponibilă.');
}

define('CUBIS_SHOP_LIBRARY_ONLY', true);
require dirname(__DIR__) . '/shop-api/api.php';

try {
    $config = shopConfig();
    $db = shopDb($config);
    $token = trim((string)($_POST['auth_token'] ?? ''));
    $user = validateAuthToken($db, $config, ['auth_token' => $token]);
    if (($user['role'] ?? '') !== 'admin') {
        http_response_code(403);
        exit('Acces administrator necesar.');
    }

    $packages = [
        'desktop' => [
            'path' => __DIR__ . '/files/CubisShopSetup-1.2.72.exe',
            'name' => 'CubisShopSetup-1.2.72.exe',
            'type' => 'application/vnd.microsoft.portable-executable',
        ],
        'mobile' => [
            'path' => __DIR__ . '/files/CubisShop-Admin-1.2.23.apk',
            'name' => 'CubisShop-Admin-1.2.23.apk',
            'type' => 'application/vnd.android.package-archive',
        ],
    ];
    $packageKey = trim((string)($_POST['package'] ?? ''));
    $package = $packages[$packageKey] ?? null;
    if (!$package || !is_file($package['path'])) {
        http_response_code(404);
        exit('Pachetul solicitat nu este disponibil momentan.');
    }

    header('Content-Type: ' . $package['type']);
    header('Content-Disposition: attachment; filename="' . $package['name'] . '"');
    header('Content-Length: ' . (string)filesize($package['path']));
    header('Cache-Control: private, no-store, no-cache, must-revalidate');
    header('Pragma: no-cache');
    header('X-Content-Type-Options: nosniff');
    header('X-Robots-Tag: noindex, nofollow, noarchive');
    readfile($package['path']);
    exit;
} catch (Throwable $error) {
    http_response_code(500);
    exit('Descărcarea nu a putut fi pornită.');
}
