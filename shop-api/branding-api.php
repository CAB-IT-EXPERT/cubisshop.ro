<?php
declare(strict_types=1);

require_once __DIR__ . '/branding.php';

header('Cache-Control: no-store');
header('Content-Type: application/json; charset=utf-8');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET' || $method === 'HEAD') {
    // Public, read-only artwork is also used before login and from the desktop app.
    header('Access-Control-Allow-Origin: *');
    $assets = CubisBranding::current();
    if (isset($_GET['favicon'])) {
        header('Location: ' . ($assets['favicon'] ?? CubisBranding::iconUrl()), true, 302);
        exit;
    }
    echo json_encode($assets, JSON_UNESCAPED_SLASHES);
    exit;
}

// Reuse the SHOP origin policy, preflight, session, platform and database checks.
define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once __DIR__ . '/api.php';
if ($method !== 'POST') {
    header('Allow: GET, HEAD, POST, OPTIONS');
    jsonResponse(['error' => 'Metodă indisponibilă.'], 405);
}
if (requestHeader('X-Auth-Token') === '') jsonResponse(['error' => 'Autentifică-te din nou.'], 401);
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 6 * 1024 * 1024) {
    jsonResponse(['error' => 'Folosește imagini PNG de maximum 2 MB fiecare.'], 413);
}
try {
    $config = shopConfig();
    $user = validateAuthToken(shopDb($config), $config, []);
    if (($user['role'] ?? '') !== 'admin') jsonResponse(['error' => 'Acces administrator necesar.'], 403);
    jsonResponse(CubisBranding::save(requestBody()));
} catch (CubisBrandingConflict $error) {
    jsonResponse(['error' => $error->getMessage(), 'conflict' => true], 409);
} catch (InvalidArgumentException $error) {
    jsonResponse(['error' => $error->getMessage()], 422);
} catch (Throwable $error) {
    error_log('[Cubis branding] ' . $error->getMessage());
    jsonResponse(['error' => 'Imaginile nu au fost salvate. Verifică serviciul de imagini al serverului.'], 500);
}
