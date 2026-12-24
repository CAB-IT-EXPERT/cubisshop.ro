<?php
declare(strict_types=1);

final class CubisSocialConflict extends RuntimeException {}

final class CubisSocial
{
    private const DIR = __DIR__ . '/uploads/social';

    // Only public profile paths. Do not store redirect, sharing or tracking URLs.
    private const PROFILES = [
        'facebook' => 'facebook\.com/(?:profile\.php\?id=[0-9]+|[a-z0-9_.-]+)',
        'youtube' => 'youtube\.com/(?:@|(?:channel|user|c)/)[a-z0-9_.-]+',
        'instagram' => 'instagram\.com/[a-z0-9_.-]+',
        'tiktok' => 'tiktok\.com/@[a-z0-9_.-]+',
        'linkedin' => 'linkedin\.com/(?:company|in|school)/[a-z0-9_.-]+',
        'pinterest' => 'pinterest\.com/[a-z0-9_.-]+',
        'x' => '(?:x|twitter)\.com/[a-z0-9_]+',
        'olx' => '(?:olx\.ro/oferte/user/[\w-]+|(?!www\.)[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.olx\.ro)',
        'whatsapp' => '(?:wa\.me/\d{8,15}|whatsapp\.com/channel/[\w-]{4,128})',
        'threads' => 'threads\.com/@[\w.-]+',
        'bluesky' => 'bsky\.app/profile/[\w.-]+',
        'discord' => 'discord\.gg/[\w-]+',
        'twitch' => 'twitch\.tv/\w+',
        'snapchat' => 'snapchat\.com/add/[\w.-]+',
        'reddit' => 'reddit\.com/(?:r|user|u)/[\w-]+',
        'telegram' => 't\.me/[a-z0-9_]+',
    ];

    private static function validate(mixed $profiles): array
    {
        if (!is_array($profiles) || array_values($profiles) !== $profiles || count($profiles) > count(self::PROFILES)) {
            throw new InvalidArgumentException('Lista de profiluri nu este validă.');
        }
        $result = [];
        foreach ($profiles as $profile) {
            $network = $profile['network'] ?? null;
            $url = $profile['url'] ?? null;
            if (!is_string($network) || !isset(self::PROFILES[$network]) || isset($result[$network])) {
                throw new InvalidArgumentException('Alege fiecare rețea o singură dată.');
            }
            if (!is_string($url) || strlen($url) > 256
                || !preg_match('~^https://(?:www\.)?' . self::PROFILES[$network] . '/?$~iD', $url)
                || preg_match('~/(?:\.{1,2}|[^/]+\.php)/?$~iD', $url)) {
                throw new InvalidArgumentException('Verifică adresa profilului de pe ' . $network . '.');
            }
            $result[$network] = ['network' => $network, 'url' => $url];
        }
        return array_values($result);
    }

    public static function read(string $dir = self::DIR): array
    {
        $path = $dir . '/current.json';
        $profiles = is_file($path) ? self::validate(json_decode(file_get_contents($path), true, 12, JSON_THROW_ON_ERROR)) : [];
        return ['profiles' => $profiles, 'version' => hash('sha256', json_encode($profiles, JSON_THROW_ON_ERROR))];
    }

    public static function save(array $body, string $dir = self::DIR): array
    {
        $profiles = self::validate($body['profiles'] ?? null);
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) throw new RuntimeException('Director indisponibil.');
        $lock = fopen($dir . '/write.lock', 'c');
        if (!$lock) throw new RuntimeException('Director inaccesibil.');
        try {
            if (!flock($lock, LOCK_EX)) throw new RuntimeException('Salvare indisponibilă.');
            if (($body['version'] ?? null) !== self::read($dir)['version']) {
                throw new CubisSocialConflict('Profilurile au fost modificate pe alt dispozitiv. Reîncarcă lista înainte de a continua.');
            }
            $json = json_encode($profiles, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
            $tmp = $dir . '/current.tmp';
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
        echo json_encode(CubisSocial::read(), JSON_THROW_ON_ERROR);
    } catch (Throwable $error) {
        http_response_code(500);
        echo json_encode(['error' => 'Profilurile nu au putut fi citite.']);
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
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 8192) jsonResponse(['error' => 'Cerere prea mare.'], 413);
try {
    $config = shopConfig();
    $user = validateAuthToken(shopDb($config), $config, []);
    if (($user['role'] ?? '') !== 'admin') jsonResponse(['error' => 'Acces administrator necesar.'], 403);
    jsonResponse(CubisSocial::save(requestBody()));
} catch (CubisSocialConflict $error) {
    jsonResponse(['error' => $error->getMessage(), 'conflict' => true], 409);
} catch (InvalidArgumentException $error) {
    jsonResponse(['error' => $error->getMessage()], 422);
} catch (Throwable $error) {
    error_log('[Cubis social] ' . $error->getMessage());
    jsonResponse(['error' => 'Nu am putut salva profilurile. Încearcă din nou.'], 500);
}
