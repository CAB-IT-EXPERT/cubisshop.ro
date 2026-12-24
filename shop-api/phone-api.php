<?php
declare(strict_types=1);

// Only public display preferences live here. The number always comes from the company record.
final class CubisPhoneConflict extends RuntimeException {}

final class CubisPhone
{
    private const DIR = __DIR__ . '/uploads/phone';

    private static function defaults(): array
    {
        $week = [];
        for ($i = 0; $i < 7; $i++) {
            $week[] = ['open' => $i < 5, 'from' => '09:00', 'to' => '18:00'];
        }
        return [
            'desktop' => true, 'menu' => true, 'floating' => true,
            'floatingDevice' => 'mobile', 'floatingPages' => 'home', 'week' => $week,
        ];
    }

    private static function validate(array $body): array
    {
        $data = [];
        foreach (['desktop', 'menu', 'floating'] as $key) {
            if (!is_bool($body[$key] ?? null)) throw new InvalidArgumentException('Verifică opțiunile de afișare.');
            $data[$key] = $body[$key];
        }
        foreach (['floatingDevice' => ['mobile', 'desktop', 'both'], 'floatingPages' => ['home', 'all']] as $key => $values) {
            if (!in_array($body[$key] ?? null, $values, true)) throw new InvalidArgumentException('Verifică opțiunile butonului flotant.');
            $data[$key] = $body[$key];
        }
        $week = $body['week'] ?? null;
        if (!is_array($week) || array_keys($week) !== range(0, 6)) {
            throw new InvalidArgumentException('Completează programul pentru toate cele șapte zile.');
        }
        foreach ($week as $day) {
            $open = $day['open'] ?? null;
            $from = $day['from'] ?? null;
            $to = $day['to'] ?? null;
            $time = '/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/D';
            if (!is_bool($open) || !is_string($from) || !is_string($to) ||
                !preg_match($time, $from) || !preg_match($time, $to) || $from >= $to) {
                throw new InvalidArgumentException('Verifică orele de început și de sfârșit.');
            }
            $data['week'][] = compact('open', 'from', 'to');
        }
        return $data;
    }

    public static function read(string $dir = self::DIR): array
    {
        $file = $dir . '/current.json';
        $data = is_file($file)
            ? self::validate(json_decode(file_get_contents($file), true, 8, JSON_THROW_ON_ERROR))
            : self::defaults();
        return ['version' => hash('sha256', json_encode($data))] + $data;
    }

    public static function save(array $body, string $dir = self::DIR): array
    {
        $data = self::validate($body);
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) throw new RuntimeException('Director indisponibil.');
        $lock = fopen($dir . '/write.lock', 'c');
        if (!$lock) throw new RuntimeException('Director inaccesibil.');
        $tmp = $dir . '/current.tmp';
        try {
            if (!flock($lock, LOCK_EX)) throw new RuntimeException('Salvare indisponibilă.');
            if (($body['version'] ?? '') !== self::read($dir)['version']) {
                throw new CubisPhoneConflict('Programul s-a modificat pe alt dispozitiv. Reîncarcă setările înainte de a continua.');
            }
            $json = json_encode($data, JSON_THROW_ON_ERROR);
            if (file_put_contents($tmp, $json) !== strlen($json) || !rename($tmp, $dir . '/current.json')) {
                throw new RuntimeException('Salvare incompletă.');
            }
            return self::read($dir);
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
        echo json_encode(CubisPhone::read(), JSON_THROW_ON_ERROR);
    } catch (Throwable $error) {
        http_response_code(500);
        echo json_encode(['error' => 'Programul nu a putut fi citit.']);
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
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 4096) jsonResponse(['error' => 'Cerere prea mare.'], 413);
try {
    $config = shopConfig();
    $user = validateAuthToken(shopDb($config), $config, []);
    if (($user['role'] ?? '') !== 'admin') jsonResponse(['error' => 'Acces administrator necesar.'], 403);
    jsonResponse(CubisPhone::save(requestBody()));
} catch (CubisPhoneConflict $error) {
    jsonResponse(['error' => $error->getMessage(), 'conflict' => true], 409);
} catch (InvalidArgumentException $error) {
    jsonResponse(['error' => $error->getMessage()], 422);
} catch (Throwable $error) {
    error_log('[Cubis telefon] ' . $error->getMessage());
    jsonResponse(['error' => 'Nu am putut salva programul. Încearcă din nou.'], 500);
}
