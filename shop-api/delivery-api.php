<?php
declare(strict_types=1);

final class CubisDeliveryConflict extends RuntimeException {}

final class CubisDelivery
{
    private const DIR = __DIR__ . '/uploads/delivery';
    private const TITLES = ['delivery' => 'Livrare', 'returns' => 'Retur', 'payment' => 'Plată'];

    private static function texts(array $body, array $previous = []): array
    {
        $data = [];
        if (array_key_exists('titles', $body) && !is_array($body['titles'])) {
            throw new InvalidArgumentException('Titluri invalide.');
        }
        foreach (self::TITLES as $key => $default) {
            $value = $body[$key] ?? null;
            if (!is_string($value) || mb_strlen($value, 'UTF-8') > 300) {
                throw new InvalidArgumentException('Completează fiecare câmp cu cel mult 300 de caractere.');
            }
            $title = array_key_exists($key, $body['titles'] ?? []) ? $body['titles'][$key] : ($previous[$key] ?? $default);
            if (!is_string($title) || mb_strlen($title, 'UTF-8') > 60 || preg_match('/[\r\n]/', $title)) {
                throw new InvalidArgumentException('Folosește un singur rând de cel mult 60 de caractere pentru fiecare titlu.');
            }
            $data[$key] = trim($value);
            $data['titles'][$key] = trim($title) === '' ? $default : trim($title);
        }
        return $data;
    }

    // Only the server chooses file names. An empty selection restores the built-in symbol.
    private static function icon(string $selection, string $dir, array &$created): array
    {
        if ($selection === '' || $selection === 'none') return ['key' => $selection, 'file' => ''];
        require_once __DIR__ . '/category-icons.php';
        if (str_starts_with($selection, 'data:image/')) {
            [$extension, $bytes] = categoryIconUpload($selection);
            $selection = 'upload';
        } else {
            if (strlen($selection) > 100) throw new InvalidArgumentException('Iconiță invalidă.');
            $bytes = categoryIconPage('', '', 1, $selection)['items'][0]['svg'] ?? null;
            if (!$bytes) throw new InvalidArgumentException('Iconița nu există în bibliotecă.');
            $extension = 'svg';
        }
        $file = bin2hex(random_bytes(16)) . '.' . $extension;
        $created[] = $file;
        if (file_put_contents($dir . '/' . $file, $bytes, LOCK_EX) !== strlen($bytes)) {
            throw new RuntimeException('Nu am putut salva iconița.');
        }
        return ['key' => $selection, 'file' => $file];
    }

    public static function read(string $dir = self::DIR): array
    {
        $file = $dir . '/current.json';
        $stored = is_file($file)
            ? json_decode(file_get_contents($file), true, 8, JSON_THROW_ON_ERROR)
            : array_fill_keys(array_keys(self::TITLES), '');
        $data = self::texts($stored);
        foreach (self::TITLES as $key => $_) {
            $data['icons'][$key] = $stored['icons'][$key] ?? ['key' => '', 'file' => ''];
        }
        return ['version' => hash('sha256', json_encode($data))] + $data;
    }

    public static function save(array $body, string $dir = self::DIR): array
    {
        $changes = $body['icon_changes'] ?? [];
        if (!is_array($changes) || array_diff_key($changes, self::TITLES)) {
            throw new InvalidArgumentException('Selecție de iconițe invalidă.');
        }
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) throw new RuntimeException('Director indisponibil.');
        $lock = fopen($dir . '/write.lock', 'c');
        if (!$lock) throw new RuntimeException('Director inaccesibil.');
        $tmp = $dir . '/current.tmp';
        $created = [];
        try {
            if (!flock($lock, LOCK_EX)) throw new RuntimeException('Salvare indisponibilă.');
            $current = self::read($dir);
            if (($body['version'] ?? '') !== $current['version']) {
                throw new CubisDeliveryConflict('Textele s-au modificat pe alt dispozitiv. Reîncarcă setările înainte de a continua.');
            }
            $data = self::texts($body, $current['titles']);
            $data['icons'] = $current['icons'];
            foreach ($changes as $key => $selection) {
                if (!is_string($selection)) throw new InvalidArgumentException('Iconiță invalidă.');
                $data['icons'][$key] = self::icon($selection, $dir, $created);
            }
            $json = json_encode($data, JSON_THROW_ON_ERROR);
            if (file_put_contents($tmp, $json) !== strlen($json) || !rename($tmp, $dir . '/current.json')) {
                @unlink($tmp);
                throw new RuntimeException('Salvare incompletă.');
            }
            $created = [];
            foreach ($changes as $key => $_) {
                $old = $current['icons'][$key]['file'];
                if (preg_match('/^[a-f0-9]{32}\.(svg|png|webp)$/D', $old)) @unlink($dir . '/' . $old);
            }
            return self::read($dir);
        } finally {
            foreach ($created as $file) @unlink($dir . '/' . $file);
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
        echo json_encode(CubisDelivery::read(), JSON_THROW_ON_ERROR);
    } catch (Throwable $error) {
        http_response_code(500);
        echo json_encode(['error' => 'Textele nu au putut fi citite.']);
    }
    exit;
}

define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once __DIR__ . '/api.php';
if ($method !== 'POST') {
    header('Allow: GET, HEAD, POST, OPTIONS');
    jsonResponse(['error' => 'Metodă indisponibilă.'], 405);
}
if (requestHeader('X-Auth-Token') === '') jsonResponse(['error' => 'Autentifică-te din nou.'], 401);
// Three 512 KiB images in base64, plus the titles and texts.
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 3 * 1024 * 1024) jsonResponse(['error' => 'Cerere prea mare.'], 413);
try {
    $config = shopConfig();
    $user = validateAuthToken(shopDb($config), $config, []);
    if (($user['role'] ?? '') !== 'admin') jsonResponse(['error' => 'Acces administrator necesar.'], 403);
    jsonResponse(CubisDelivery::save(requestBody()));
} catch (CubisDeliveryConflict $error) {
    jsonResponse(['error' => $error->getMessage(), 'conflict' => true], 409);
} catch (InvalidArgumentException $error) {
    jsonResponse(['error' => $error->getMessage()], 422);
} catch (Throwable $error) {
    error_log('[Cubis livrare] ' . $error->getMessage());
    jsonResponse(['error' => 'Nu am putut salva textele. Încearcă din nou.'], 500);
}
