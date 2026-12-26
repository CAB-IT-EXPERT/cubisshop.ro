<?php
declare(strict_types=1);

// Only public display preferences live here. The number always comes from the company record.
final class CubisPhoneConflict extends RuntimeException {}

final class CubisPhone
{
    private const DIR = __DIR__ . '/uploads/phone';

    private const PAGES = ['home', 'catalog', 'product', 'cart', 'checkout'];

    private static function pages($input): array
    {
        if (!is_array($input) || count($input) !== count(self::PAGES)) {
            throw new InvalidArgumentException('Verifică paginile butonului flotant.');
        }
        $pages = [];
        foreach (self::PAGES as $key) {
            if (!is_bool($input[$key] ?? null)) {
                throw new InvalidArgumentException('Verifică paginile butonului flotant.');
            }
            $pages[$key] = $input[$key];
        }
        return $pages;
    }

    private static function device($value): string
    {
        if (!in_array($value, ['mobile', 'desktop', 'both'], true)) {
            throw new InvalidArgumentException('Alege dispozitivele pentru butonul flotant.');
        }
        return $value;
    }

    private static function phoneDefaults(string $legacy): array
    {
        return ['home' => true] + array_fill_keys(self::PAGES, $legacy === 'all');
    }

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

    private static function hours($day): array
    {
        $open = $day['open'] ?? null;
        $from = $day['from'] ?? null;
        $to = $day['to'] ?? null;
        $time = '/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/D';
        if (!is_bool($open) || !is_string($from) || !is_string($to) ||
            !preg_match($time, $from) || !preg_match($time, $to) || $from >= $to) {
            throw new InvalidArgumentException('Verifică orele de început și de sfârșit.');
        }
        return compact('open', 'from', 'to');
    }

    private static function specialHours($rows): array
    {
        if (!is_array($rows) || !array_is_list($rows) || count($rows) > 80) {
            throw new InvalidArgumentException('Poți păstra cel mult 80 de perioade speciale.');
        }
        $result = [];
        foreach ($rows as $row) {
            foreach (['start', 'end'] as $field) {
                $date = $row[$field] ?? null;
                if (!is_string($date) || !preg_match('/^([1-9][0-9]{3})-([0-9]{2})-([0-9]{2})$/D', $date, $parts)
                    || !checkdate((int)$parts[2], (int)$parts[3], (int)$parts[1])) {
                    throw new InvalidArgumentException('Alege date calendaristice valide.');
                }
            }
            if ($row['end'] < $row['start']) {
                throw new InvalidArgumentException('Data de sfârșit nu poate fi înaintea datei de început.');
            }
            $label = $row['label'] ?? '';
            if (!is_string($label) || mb_strlen($label, 'UTF-8') > 48 || preg_match('/[[:cntrl:]]/u', $label)) {
                throw new InvalidArgumentException('Denumirea poate conține cel mult 48 de caractere, pe un singur rând.');
            }
            $item = ['start' => $row['start'], 'end' => $row['end'], 'label' => trim($label)] + self::hours($row);
            // Only portable keys are stored. Each client owns the SVG catalogue.
            if (array_key_exists('icon', $row)) {
                if (!is_string($row['icon']) || !preg_match('/^[a-z][a-z0-9-]{0,39}$/D', $row['icon'])) {
                    throw new InvalidArgumentException('Alege o iconiță din listă.');
                }
                $item['icon'] = $row['icon'];
            }
            $result[] = $item;
        }
        usort($result, static fn($a, $b) => $a['start'] <=> $b['start']);
        foreach ($result as $i => $item) {
            if ($i && $item['start'] <= $result[$i - 1]['end']) {
                throw new InvalidArgumentException('Două perioade speciale se suprapun. Verifică datele alese.');
            }
        }
        return $result;
    }

    private static function validate(array $body): array
    {
        $data = [];
        foreach (['desktop', 'menu', 'floating'] as $key) {
            if (!is_bool($body[$key] ?? null)) throw new InvalidArgumentException('Verifică opțiunile de afișare.');
            $data[$key] = $body[$key];
        }
        $data['floatingDevice'] = self::device($body['floatingDevice'] ?? null);
        if (!in_array($body['floatingPages'] ?? null, ['home', 'all'], true)) {
            throw new InvalidArgumentException('Verifică opțiunile butonului flotant.');
        }
        $data['floatingPages'] = $body['floatingPages'];
        if (array_key_exists('whatsappDevice', $body)) $data['whatsappDevice'] = self::device($body['whatsappDevice']);
        $week = $body['week'] ?? null;
        if (!is_array($week) || array_keys($week) !== range(0, 6)) {
            throw new InvalidArgumentException('Completează programul pentru toate cele șapte zile.');
        }
        foreach ($week as $day) {
            $data['week'][] = self::hours($day);
        }
        if (array_key_exists('specialHours', $body)) $data['specialHours'] = self::specialHours($body['specialHours']);
        foreach (['phonePages', 'whatsappPages'] as $field) {
            if (array_key_exists($field, $body)) $data[$field] = self::pages($body[$field]);
        }
        return $data;
    }

    public static function read(string $dir = self::DIR): array
    {
        $file = $dir . '/current.json';
        $data = is_file($file)
            ? self::validate(json_decode(file_get_contents($file), true, 8, JSON_THROW_ON_ERROR))
            : self::defaults();
        $whatsapp = $data['whatsappPages'] ?? array_fill_keys(self::PAGES, true);
        $device = $data['whatsappDevice'] ?? 'both';
        unset($data['whatsappPages'], $data['whatsappDevice']);
        $data['phonePages'] ??= self::phoneDefaults($data['floatingPages']);
        // Keep the original revision for existing installations with a regular week only.
        $special = $data['specialHours'] ?? [];
        unset($data['specialHours']);
        if ($special) $data['specialHours'] = $special;
        // The two editors can save independently without replacing each other's settings.
        return [
            'version' => hash('sha256', json_encode($data, JSON_THROW_ON_ERROR)),
            'whatsappVersion' => hash('sha256', json_encode([$whatsapp, $device], JSON_THROW_ON_ERROR)),
            'whatsappDevice' => $device,
            'whatsappPages' => $whatsapp,
            'specialHours' => $special,
        ] + $data;
    }

    public static function save(array $body, string $dir = self::DIR): array
    {
        $whatsappOnly = ($body['scope'] ?? '') === 'whatsapp';
        if ($whatsappOnly) {
            $pages = self::pages($body['whatsappPages'] ?? null);
            $device = array_key_exists('whatsappDevice', $body) ? self::device($body['whatsappDevice']) : null;
        } else {
            $data = self::validate($body);
        }
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) throw new RuntimeException('Director indisponibil.');
        $lock = fopen($dir . '/write.lock', 'c');
        if (!$lock) throw new RuntimeException('Director inaccesibil.');
        $tmp = $dir . '/current.tmp';
        try {
            if (!flock($lock, LOCK_EX)) throw new RuntimeException('Salvare indisponibilă.');
            $current = self::read($dir);
            $version = $whatsappOnly ? 'whatsappVersion' : 'version';
            if (($body['version'] ?? '') !== $current[$version]) {
                throw new CubisPhoneConflict('Setările s-au modificat pe alt dispozitiv. Reîncarcă înainte de a continua.');
            }
            if ($whatsappOnly) {
                $data = $current;
                unset($data['version'], $data['whatsappVersion']);
                $data['whatsappPages'] = $pages;
                $data['whatsappDevice'] = $device ?? $current['whatsappDevice'];
            } else {
                // Older apps only have the home/all preset. Keep manual choices on schedule-only edits.
                if ($data['floatingPages'] !== $current['floatingPages']) {
                    $data['phonePages'] = self::phoneDefaults($data['floatingPages']);
                }
                $data['phonePages'] ??= $current['phonePages'];
                $data['specialHours'] ??= $current['specialHours'];
                $data['whatsappPages'] = $current['whatsappPages'];
                $data['whatsappDevice'] = $current['whatsappDevice'];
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
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 65536) jsonResponse(['error' => 'Cerere prea mare.'], 413);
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
    jsonResponse(['error' => 'Nu am putut salva setările. Încearcă din nou.'], 500);
}
