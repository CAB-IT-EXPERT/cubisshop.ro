<?php
// Restricted router for the local storefront, Electron and Expo Go. Never forwards a CRM token.
declare(strict_types=1);
if (PHP_SAPI !== 'cli-server') exit;
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, X-Filter-Preview');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
function previewResponse(array $data, int $status = 200): never {
    http_response_code($status);
    echo json_encode($data, JSON_THROW_ON_ERROR);
    exit;
}
if (parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) !== '/catalog-filters-api.php') previewResponse([], 404);
define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once dirname(__DIR__) . '/shop-api/catalog-filters-api.php';
$dir = dirname(__DIR__) . '/.codex-tmp/catalog-filters';
$method = $_SERVER['REQUEST_METHOD'];
try {
    if ($method === 'OPTIONS') previewResponse([]);
    if ($method === 'GET') {
        if (isset($_GET['icon'])) CubisCatalogFilters::serveIcon($_GET['icon'], $dir);
        if (isset($_GET['library'])) {
            require_once dirname(__DIR__) . '/shop-api/category-icons.php';
            previewResponse(categoryIconPage((string)($_GET['q'] ?? ''), (string)($_GET['group'] ?? ''), (int)($_GET['page'] ?? 1)));
        }
        $state = CubisCatalogFilters::read($dir);
        if (isset($_GET['names']) || isset($_GET['editor']) || CubisCatalogFilters::needsAttributes($state['settings'])) {
            require_once __DIR__ . '/preview-catalog-attributes.php';
            $state += previewCatalogAttributes();
        }
        if (isset($_GET['names'])) previewResponse(['names'=>CubisCatalogFilters::attributeNames($state['settings'], $state['specifications'])]);
        previewResponse(isset($_GET['editor']) ? CubisCatalogFilters::forEditor($state, $dir) : $state);
    }
    if ($method !== 'POST') previewResponse([], 405);
    $key = (string)getenv('CUBIS_FILTER_PREVIEW_KEY');
    if (strlen($key) < 32 || !hash_equals($key, $_SERVER['HTTP_X_FILTER_PREVIEW'] ?? '')) {
        previewResponse(['error' => 'Reconectează aplicația la serverul de test pentru filtre.'], 403);
    }
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > CubisCatalogFilters::MAX_REQUEST) previewResponse(['error'=>'Încarcă mai puține iconițe odată.'], 413);
    $body = json_decode(file_get_contents('php://input'), true, 16, JSON_THROW_ON_ERROR);
    if (!is_array($body)) previewResponse([], 400);
    previewResponse(CubisCatalogFilters::save($body, $dir));
} catch (FilterRevisionConflict $error) {
    previewResponse(['error'=>$error->getMessage()], 409);
} catch (InvalidArgumentException $error) {
    previewResponse(['error'=>$error->getMessage()], 422);
} catch (JsonException $error) {
    previewResponse(['error'=>'Date invalide.'], 400);
} catch (Throwable $error) {
    previewResponse(['error'=>'Nu s-au putut accesa filtrele locale.'], 500);
}
