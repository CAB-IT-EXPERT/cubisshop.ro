<?php
declare(strict_types=1);

final class ComplianceConflict extends RuntimeException {}

/** Public defaults only. Product-specific content remains in shop_products. */
final class CubisCompliance
{
    private const DIR = __DIR__ . '/uploads/compliance';
    private const FIELDS = [
        'manufacturer_address' => 500, 'manufacturer_email' => 254,
        'eu_responsible_person_name' => 180, 'eu_responsible_person_address' => 500,
        'eu_responsible_person_email' => 254, 'safety_warnings_ro' => 10000,
    ];

    public static function productId(mixed $id): string
    {
        if (!is_string($id) || !preg_match('/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iD', $id)) {
            throw new InvalidArgumentException('Produs invalid.');
        }
        return strtolower($id);
    }

    private static function defaults(mixed $data): array
    {
        if (!is_array($data)) throw new InvalidArgumentException('Lipsesc setările de conformitate.');
        $fields = [];
        foreach (self::FIELDS as $key => $limit) {
            $value = $data[$key] ?? '';
            if (!is_string($value) || mb_strlen(trim($value)) > $limit) {
                throw new InvalidArgumentException("Text invalid sau mai lung de $limit de caractere.");
            }
            $fields[$key] = trim($value);
            if (str_ends_with($key, '_email') && $fields[$key] !== '' && !filter_var($fields[$key], FILTER_VALIDATE_EMAIL)) {
                throw new InvalidArgumentException('Verifică adresa de e-mail.');
            }
        }
        foreach (['safety_documents', 'compliance_documents'] as $key) {
            $links = $data[$key] ?? [];
            if (!is_array($links) || count($links) > 20) throw new InvalidArgumentException('Sunt permise cel mult 20 de linkuri pe listă.');
            $clean = [];
            foreach ($links as $url) {
                if (!is_string($url) || strlen($url) > 1000 || !filter_var($url, FILTER_VALIDATE_URL) ||
                    !in_array(strtolower((string)parse_url($url, PHP_URL_SCHEME)), ['https', 'http'], true) ||
                    parse_url($url, PHP_URL_USER) !== null || parse_url($url, PHP_URL_PASS) !== null) {
                    throw new InvalidArgumentException('Verifică linkurile către documente.');
                }
                $clean[] = $url;
            }
            $fields[$key] = array_values(array_unique($clean));
        }
        return $fields;
    }

    public static function read(?string $id = null, string $dir = self::DIR): array
    {
        $path = $dir . '/defaults.json';
        $fields = self::defaults(is_file($path) ? json_decode(file_get_contents($path), true, 12, JSON_THROW_ON_ERROR) : []);
        return [
            'defaults' => $fields,
            'version' => hash('sha256', json_encode($fields, JSON_THROW_ON_ERROR)),
            'showLegalNotice' => $id === null || !is_file($dir . '/' . self::productId($id) . '.off'),
        ];
    }

    public static function save(array $body, string $dir = self::DIR): array
    {
        $id = array_key_exists('productId', $body) ? self::productId($body['productId']) : null;
        if ($id === null) {
            $fields = self::defaults($body['defaults'] ?? null);
        } elseif (!is_bool($body['showLegalNotice'] ?? null)) {
            throw new InvalidArgumentException('Alege dacă afișezi informarea UE.');
        }
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) throw new RuntimeException('Director indisponibil.');
        $lock = fopen($dir . '/write.lock', 'c');
        if (!$lock) throw new RuntimeException('Director inaccesibil.');
        try {
            if (!flock($lock, LOCK_EX)) throw new RuntimeException('Salvare indisponibilă.');
            clearstatcache();
            if ($id !== null) {
                $marker = $dir . '/' . $id . '.off';
                if ($body['showLegalNotice']) {
                    if (is_file($marker) && !unlink($marker)) throw new RuntimeException('Modificare incompletă.');
                } elseif (!touch($marker)) {
                    throw new RuntimeException('Modificare incompletă.');
                }
            } else {
                if (($body['version'] ?? null) !== self::read(null, $dir)['version']) {
                    throw new ComplianceConflict('Alt utilizator a modificat informațiile. Redeschide setările înainte de a salva.');
                }
                $json = json_encode($fields, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                $tmp = $dir . '/defaults.tmp';
                if (file_put_contents($tmp, $json) !== strlen($json) || !rename($tmp, $dir . '/defaults.json')) {
                    throw new RuntimeException('Salvare incompletă.');
                }
            }
            clearstatcache();
            return self::read($id, $dir);
        } finally {
            fclose($lock);
        }
    }
}

if (defined('CUBIS_SHOP_LIBRARY_ONLY') && CUBIS_SHOP_LIBRARY_ONLY) return;
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET' || $method === 'HEAD') {
    header('Access-Control-Allow-Origin: *');
    try {
        $id = isset($_GET['product']) ? CubisCompliance::productId($_GET['product']) : null;
        echo json_encode(CubisCompliance::read($id), JSON_THROW_ON_ERROR);
    } catch (InvalidArgumentException $error) {
        http_response_code(422);
        echo json_encode(['error' => $error->getMessage()]);
    } catch (Throwable $error) {
        http_response_code(500);
        echo json_encode(['error' => 'Setările de conformitate nu sunt disponibile.']);
    }
    exit;
}

define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once __DIR__ . '/api.php';
if ($method !== 'POST') jsonResponse(['error' => 'Metodă indisponibilă.'], 405);
if (requestHeader('X-Auth-Token') === '') jsonResponse(['error' => 'Autentifică-te din nou.'], 401);
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 131072) jsonResponse(['error' => 'Cerere prea mare.'], 413);
try {
    $config = shopConfig();
    $db = shopDb($config);
    $user = validateAuthToken($db, $config, []);
    $body = requestBody();
    if (array_key_exists('productId', $body)) {
        // Same authenticated product editors as createProduct / updateProduct.
        $id = CubisCompliance::productId($body['productId']);
        $check = $db->prepare('SELECT 1 FROM shop_products WHERE id = ?');
        $check->execute([$id]);
        if (!$check->fetchColumn()) jsonResponse(['error' => 'Produs inexistent.'], 404);
    } elseif (($user['role'] ?? '') !== 'admin') {
        jsonResponse(['error' => 'Acces administrator necesar.'], 403);
    }
    jsonResponse(CubisCompliance::save($body));
} catch (ComplianceConflict $error) {
    jsonResponse(['error' => $error->getMessage()], 409);
} catch (InvalidArgumentException $error) {
    jsonResponse(['error' => $error->getMessage()], 422);
} catch (Throwable $error) {
    error_log('[Cubis compliance] ' . $error->getMessage());
    jsonResponse(['error' => 'Nu am putut salva setările de conformitate.'], 500);
}
