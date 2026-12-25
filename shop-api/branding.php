<?php
declare(strict_types=1);

final class CubisBrandingConflict extends RuntimeException {}

/** The site has one identity, independent of the company chosen for invoicing. */
final class CubisBranding
{
    private const DIR = __DIR__ . '/uploads/branding';
    private const BASE = 'https://cubisshop.ro/shop-api/uploads/branding/';
    private const DEFAULT_LOGO = 'https://cubisshop.ro/assets/cubis-shop-logo.png';
    private const DEFAULT_ICON = 'https://cubisshop.ro/assets/cubis-shop-icon.png';
    private const SLOTS = [
        'icon' => [1024, 1024, 'Siglă'],
        'logo' => [1200, 800, 'Logo complet'],
    ];
    private const MAX_BYTES = 2 * 1024 * 1024;

    private static function read(): array
    {
        $path = self::DIR . '/current.json';
        $data = is_file($path) ? json_decode((string)file_get_contents($path), true) : [];
        $slots = [];
        foreach (self::SLOTS as $key => $_) {
            $id = $data[$key] ?? '';
            if (is_string($id) && preg_match('/^[a-f0-9]{32}$/D', $id) && is_file(self::DIR . "/$key-$id.png")) {
                $slots[$key] = $id;
            }
        }
        return $slots;
    }

    private static function describe(array $slots): array
    {
        $result = ['version' => hash('sha256', json_encode($slots))];
        foreach (self::SLOTS as $key => $_) {
            $id = $slots[$key] ?? null;
            $result[$key] = $id ? self::BASE . "$key-$id.png" : null;
        }
        $result['favicon'] = isset($slots['icon']) ? self::BASE . 'favicon-' . $slots['icon'] . '.png' : null;
        return $result;
    }

    public static function current(): array
    {
        return self::describe(self::read());
    }

    public static function logoUrl(): string
    {
        return self::current()['logo'] ?? self::DEFAULT_LOGO;
    }

    public static function iconUrl(): string
    {
        return self::current()['icon'] ?? self::DEFAULT_ICON;
    }

    /** One publication per message. A reset always restores the matching Cubis asset. */
    public static function emailAssets(): array
    {
        $slots = self::read();
        $assets = self::describe($slots);
        $size = isset($slots['logo']) ? @getimagesize(self::DIR . '/logo-' . $slots['logo'] . '.png') : false;
        $mark = isset($slots['icon']) ? @getimagesize(self::DIR . '/icon-' . $slots['icon'] . '.png') : false;
        return [
            'logo' => $size ? $assets['logo'] : self::DEFAULT_LOGO,
            'icon' => $mark ? $assets['icon'] : self::DEFAULT_ICON,
            'wide' => $size && $size[0] >= 4 * $size[1],
        ];
    }

    public static function logoPath(): string
    {
        return self::documentPaths()['logo'];
    }

    /** Resolve both slots from the same publication, without HTTP or a company lookup. */
    public static function documentPaths(): array
    {
        $slots = self::read();
        $paths = [];
        foreach (self::SLOTS as $key => $_) {
            $id = $slots[$key] ?? null;
            if ($id) {
                $paths[$key] = self::DIR . "/$key-$id.png";
                continue;
            }
            $paths[$key] = __DIR__ . "/pdf-assets/cubis-shop-$key.jpg";
            foreach (['assets', 'assets/images', 'website/assets'] as $folder) {
                $path = dirname(__DIR__) . "/$folder/cubis-shop-$key.png";
                if (is_file($path)) {
                    $paths[$key] = $path;
                    break;
                }
            }
        }
        return $paths;
    }

    /** Small, white-backed copies work even when the PDF worker has no GD extension. */
    public static function documentJpeg(GdImage $source, string $key): string
    {
        $w = imagesx($source);
        $h = imagesy($source);
        $scale = min(1, ($key === 'icon' ? 160 : 640) / $w, 320 / $h);
        $width = max(1, (int)round($w * $scale));
        $height = max(1, (int)round($h * $scale));
        $target = imagecreatetruecolor($width, $height);
        imagefill($target, 0, 0, imagecolorallocate($target, 255, 255, 255));
        imagecopyresampled($target, $source, 0, 0, 0, 0, $width, $height, $w, $h);
        ob_start();
        try {
            if (!imagejpeg($target, null, 96)) throw new RuntimeException('Nu se poate pregăti imaginea pentru PDF.');
            return (string)ob_get_contents();
        } finally {
            ob_end_clean();
        }
    }

    private static function decode(string $key, $input): GdImage
    {
        [$width, $height, $label] = self::SLOTS[$key];
        $prefix = 'data:image/png;base64,';
        if (!is_string($input) || !str_starts_with($input, $prefix)) {
            throw new InvalidArgumentException("$label — alege o imagine PNG.");
        }
        if (strlen($input) > strlen($prefix) + 4 * (int)ceil(self::MAX_BYTES / 3)) {
            throw new InvalidArgumentException("$label — imaginea trebuie să aibă cel mult 2 MB.");
        }
        $bytes = base64_decode(substr($input, strlen($prefix)), true);
        $info = $bytes === false ? false : @getimagesizefromstring($bytes);
        if (!$info || $info[2] !== IMAGETYPE_PNG || strlen($bytes) > self::MAX_BYTES) {
            throw new InvalidArgumentException("$label — folosește un fișier PNG valid de cel mult 2 MB.");
        }
        $horizontal = $key === 'logo' && $info[0] >= 200 && $info[0] <= 2400
            && $info[0] >= 4 * $info[1] && $info[0] <= 5 * $info[1];
        if (!$horizontal && ($info[0] !== $width || $info[1] !== $height)) {
            if ($key === 'logo') {
                throw new InvalidArgumentException('Logo complet — alege un PNG orizontal de 301 × 62 px sau 1204 × 248 px. Se acceptă și 1200 × 800 px.');
            }
            throw new InvalidArgumentException("$label — dimensiunea necesară este $width × $height px.");
        }
        if (!function_exists('imagecreatefromstring') || !function_exists('imagepng')) {
            throw new RuntimeException('GD PNG support is unavailable.');
        }
        $image = @imagecreatefromstring($bytes);
        if (!$image) throw new InvalidArgumentException("$label — imaginea nu poate fi citită.");
        imagesavealpha($image, true);
        return $image;
    }

    private static function png(GdImage $image): string
    {
        ob_start();
        try {
            if (!imagepng($image, null, 6)) throw new RuntimeException('PNG encoding failed.');
            return (string)ob_get_contents();
        } finally {
            ob_end_clean();
        }
    }

    private static function write(string $name, string $bytes): void
    {
        $temp = tempnam(self::DIR, 'new-');
        if (!$temp) throw new RuntimeException('Cannot stage brand file.');
        try {
            if (file_put_contents($temp, $bytes) !== strlen($bytes) || !chmod($temp, 0644)
                || !rename($temp, self::DIR . '/' . $name)) {
                throw new RuntimeException('Cannot publish brand file.');
            }
        } finally {
            if (is_file($temp)) unlink($temp);
        }
    }

    /** Validate the entire change before publishing either slot. Null restores the bundled image. */
    public static function save(array $body): array
    {
        $changes = $body['images'] ?? null;
        if (!is_array($changes) || !$changes || array_diff_key($changes, self::SLOTS)) {
            throw new InvalidArgumentException('Alege o siglă sau un logo.');
        }
        $files = [];
        $updates = [];
        foreach ($changes as $key => $input) {
            if ($input === null) {
                $updates[$key] = null;
                continue;
            }
            $image = self::decode($key, $input);
            $png = self::png($image);
            $id = substr(hash('sha256', $png), 0, 32);
            $updates[$key] = $id;
            $files["$key-$id.png"] = $png;
            if (function_exists('imagejpeg')) {
                $files["$key-$id.jpg"] = self::documentJpeg($image, $key);
            }
            if ($key === 'icon') {
                $small = imagecreatetruecolor(96, 96);
                imagealphablending($small, false);
                imagesavealpha($small, true);
                imagecopyresampled($small, $image, 0, 0, 0, 0, 96, 96, imagesx($image), imagesy($image));
                $files["favicon-$id.png"] = self::png($small);
            }
        }

        if (!is_dir(self::DIR) && !mkdir(self::DIR, 0755, true) && !is_dir(self::DIR)) {
            throw new RuntimeException('Cannot create brand folder.');
        }
        $lock = fopen(self::DIR . '/.publish.lock', 'c');
        if (!$lock || !flock($lock, LOCK_EX)) throw new RuntimeException('Cannot lock brand folder.');
        try {
            $current = self::read();
            if (($body['version'] ?? '') !== self::describe($current)['version']) {
                throw new CubisBrandingConflict('Imaginile au fost schimbate de pe alt dispozitiv. Reîncarcă pagina înainte de a salva.');
            }
            $next = array_filter(array_replace($current, $updates));
            // A partial edit can leave a previously uploaded PNG in the other slot.
            // Prepare its PDF copy too, without changing its published ID or URL.
            if (function_exists('imagecreatefrompng') && function_exists('imagejpeg')) {
                foreach ($next as $key => $id) {
                    $copy = "$key-$id.jpg";
                    if (isset($files[$copy]) || is_file(self::DIR . "/$copy")) continue;
                    $source = @imagecreatefrompng(self::DIR . "/$key-$id.png");
                    if ($source) $files[$copy] = self::documentJpeg($source, $key);
                }
            }
            // Keep immutable URLs working in previously delivered email. Publish the pointer last.
            foreach ($files as $name => $bytes) {
                if (!is_file(self::DIR . '/' . $name)) self::write($name, $bytes);
            }
            self::write('current.json', json_encode($next, JSON_THROW_ON_ERROR));
            return self::current();
        } finally {
            fclose($lock);
        }
    }
}
