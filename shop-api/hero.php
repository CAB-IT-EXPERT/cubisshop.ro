<?php
declare(strict_types=1);

final class HeroConflict extends RuntimeException {}

/** Images are immutable. Publish the entire carousel only after all uploads succeed. */
final class CubisHero
{
    private const DIR = __DIR__ . '/uploads/hero';
    private const INITIAL = [
        'common' => [
            'title' => 'Tot ce ai nevoie pentru accesoriile și piesele tale.',
            'description' => 'Piese și accesorii compatibile pentru trotinete electrice, GoPro / Insta360, camere foto-video, ceasuri și PC / Laptop.',
            'buttons' => [['label' => 'Vezi produsele', 'url' => '/magazin']],
        ],
        'slides' => [],
        'autoplay' => false,
        'interval' => 7,
        'effects' => ['scroll'=>'none', 'intensity'=>40, 'enter'=>'none', 'duration'=>5],
        'transition' => ['type'=>'fade', 'durationMs'=>550],
    ];

    public static function current(): array
    {
        $path = self::DIR . '/current.json';
        $data = is_file($path) ? json_decode(file_get_contents($path), true, 16, JSON_THROW_ON_ERROR) : self::INITIAL;
        return ['version' => hash('sha256', json_encode($data))] + $data + self::INITIAL;
    }

    private static function text($s, int $max, string $label, bool $optional = false): string
    {
        if (!is_string($s) || (!$optional && trim($s) === '') || preg_match_all('/./us', $s) > $max) {
            throw new InvalidArgumentException("$label — maximum $max caractere.");
        }
        return trim($s);
    }

    // Browser and React Native selection offsets count UTF-16 units. Reject offsets
    // inside a surrogate pair and keep ranges aligned when trimming the field.
    private static function styles(string $raw, $ranges): array
    {
        $error = 'Verifică selecția, culoarea și dimensiunea textului.';
        if (!is_array($ranges) || count($ranges) > 220) throw new InvalidArgumentException($error);
        $start = strlen($raw) - strlen(ltrim($raw));
        $length = 0;
        $boundaries = [0 => true];
        foreach (preg_split('//u', $raw, -1, PREG_SPLIT_NO_EMPTY) as $letter) {
            $length += strlen($letter) === 4 ? 2 : 1;
            $boundaries[$length] = true;
        }
        $end = $length - (strlen($raw) - strlen(rtrim($raw)));
        $previous = 0;
        $result = [];
        foreach ($ranges as $range) {
            $a = $range['start'] ?? null;
            $b = $range['end'] ?? null;
            if (!is_int($a) || !is_int($b) || $a < $previous || $a >= $b || !isset($boundaries[$a], $boundaries[$b])) {
                throw new InvalidArgumentException($error);
            }
            $previous = $b;
            $item = ['start'=>max(0, $a - $start), 'end'=>min($end, $b) - $start];
            if (isset($range['color'])) {
                if (!is_string($range['color']) || !preg_match('/^#[a-f0-9]{6}$/iD', $range['color'])) throw new InvalidArgumentException($error);
                $item['color'] = $range['color'];
            }
            if (isset($range['size'])) {
                if (!is_int($range['size']) || $range['size'] < 60 || $range['size'] > 200) throw new InvalidArgumentException($error);
                $item['size'] = $range['size'];
            }
            if (count($item) > 2 && $item['end'] > $item['start']) $result[] = $item;
        }
        return $result;
    }

    private static function copy($input): array
    {
        $buttons = $input['buttons'] ?? null;
        if (!is_array($buttons) || count($buttons) > 2) throw new InvalidArgumentException('Poți avea cel mult două butoane.');
        $result = [
            'title' => self::text($input['title'] ?? null, 90, 'Titlu'),
            'description' => self::text($input['description'] ?? '', 220, 'Descriere', true),
            'buttons' => [],
        ];
        if (isset($input['styles']) && !is_array($input['styles'])) throw new InvalidArgumentException('Format de text invalid.');
        foreach (['title','description'] as $field) {
            if (!isset($input['styles'][$field])) continue;
            $ranges = self::styles($input[$field] ?? '', $input['styles'][$field]);
            if ($ranges) $result['styles'][$field] = $ranges;
        }
        foreach ($buttons as $button) {
            $label = self::text($button['label'] ?? null, 32, 'Textul butonului');
            $url = self::text($button['url'] ?? null, 512, 'Destinația');
            $url = preg_replace('~^https://(?:www\.)?cubisshop\.ro(?=/|$)~i', '', $url);
            if ($url === '') $url = '/';
            if (preg_match('/[\\\\\x00-\x1f\x7f]|%0[ad]/i', $url)) throw new InvalidArgumentException('Verifică destinația butonului.');
            if (preg_match('/^tel:/i', $url)) {
                $number = preg_replace('/[ ().-]/', '', substr($url, 4));
                if (!preg_match('/^\+?[0-9]{7,15}$/D', $number)) throw new InvalidArgumentException('Verifică numărul de telefon.');
                $url = 'tel:' . $number;
            } elseif (preg_match('/^mailto:/i', $url)) {
                if (!filter_var(substr($url, 7), FILTER_VALIDATE_EMAIL)) throw new InvalidArgumentException('Verifică adresa de e-mail.');
            } elseif (preg_match('~^https?://~i', $url)) {
                $parts = parse_url($url);
                if (!filter_var($url, FILTER_VALIDATE_URL) || empty($parts['host']) || isset($parts['user']) || isset($parts['pass'])) {
                    throw new InvalidArgumentException('Adresa site-ului nu este validă.');
                }
                if (strtolower($parts['host']) === 'wa.me' && !preg_match('~^/[1-9][0-9]{7,14}/?$~D', $parts['path'] ?? '')) {
                    throw new InvalidArgumentException('Verifică numărul WhatsApp.');
                }
            } elseif (!preg_match('~^/(?!/)~', $url) || str_contains($url,' ')) {
                throw new InvalidArgumentException('Alege o pagină, un link, o adresă de e-mail sau un număr de telefon.');
            }
            $item = compact('label', 'url');
            // Store an icon name only. The storefront supplies all SVG markup.
            if (array_key_exists('icon', $button)) {
                $icon = $button['icon'];
                if (!is_string($icon) || !preg_match('/\A[a-z][a-z0-9-]{0,47}\z/', $icon)) {
                    throw new InvalidArgumentException('Alege o iconiță din listă.');
                }
                $item['icon'] = $icon;
            }
            if (array_key_exists('iconPosition', $button)) {
                if (!in_array($button['iconPosition'], ['start', 'end'], true)) {
                    throw new InvalidArgumentException('Alege poziția iconiței înainte sau după text.');
                }
                $item['iconPosition'] = $button['iconPosition'];
            }
            $result['buttons'][] = $item;
        }
        return $result;
    }

    private static function write(string $name, string $bytes): void
    {
        $tmp = tempnam(self::DIR, 'staging-');
        if (!$tmp) throw new RuntimeException('Cannot stage hero');
        try {
            if (file_put_contents($tmp, $bytes) !== strlen($bytes) || !chmod($tmp, 0644)
                || !rename($tmp, self::DIR . '/' . $name)) throw new RuntimeException('Cannot publish hero');
        } finally {
            if (is_file($tmp)) unlink($tmp);
        }
    }

    private static function photo($input): string
    {
        $message = 'Alege o fotografie JPG, PNG sau WebP de cel mult 4 MB.';
        if (!is_string($input) || strlen($input) > 5600000 || !preg_match('~^data:image/(jpeg|png|webp);base64,~', $input, $match)) {
            throw new InvalidArgumentException($message);
        }
        $bytes = base64_decode(substr($input, strlen($match[0])), true);
        $info = $bytes === false ? false : @getimagesizefromstring($bytes);
        if (!$info || $info['mime'] !== 'image/' . $match[1] || strlen($bytes) > 4194304) throw new InvalidArgumentException($message);
        [$w, $h] = $info;
        if ($w < 800 || $h < 360 || $w <= $h || $w * $h > 16000000) {
            throw new InvalidArgumentException('Folosește o imagine orizontală de minimum 800 × 360 px și cel mult 16 MP.');
        }
        $source = @imagecreatefromstring($bytes);
        if (!$source) throw new InvalidArgumentException($message);
        $width = min(2400, $w);
        $height = (int)round($width * $h / $w);
        $target = imagecreatetruecolor($width, $height);
        imagefill($target, 0, 0, imagecolorallocate($target, 15, 41, 69));
        imagecopyresampled($target, $source, 0, 0, 0, 0, $width, $height, $w, $h);
        unset($source);
        ob_start();
        try {
            if (!imagejpeg($target, null, 87)) throw new RuntimeException('Cannot encode hero');
            return (string)ob_get_contents();
        } finally { ob_end_clean(); }
    }

    public static function save(array $body): array
    {
        if (!is_dir(self::DIR) && !mkdir(self::DIR, 0755, true) && !is_dir(self::DIR)) throw new RuntimeException('Cannot create hero directory');
        $photo = array_key_exists('upload', $body) ? self::photo($body['upload']) : null;
        $lock = fopen(self::DIR . '/.publish.lock', 'c');
        if (!$lock || !flock($lock, LOCK_EX)) throw new RuntimeException('Cannot lock hero directory');
        try {
            $state = self::current();
            if (($body['version'] ?? '') !== $state['version']) {
                throw new HeroConflict('Bannerele au fost modificate de pe alt dispozitiv. Reîncarcă înainte de a salva.');
            }
            if ($photo !== null) {
                $image = substr(hash('sha256', $photo), 0, 32);
                self::write("$image.jpg", $photo);
                return ['image' => $image];
            }
            $slides = $body['slides'] ?? null;
            if (!is_array($slides) || count($slides) > 5) throw new InvalidArgumentException('Poți adăuga până la 5 bannere.');
            $autoplay = $body['autoplay'] ?? $state['autoplay'];
            $interval = $body['interval'] ?? $state['interval'];
            if (!is_bool($autoplay) || (!is_int($interval) && !is_float($interval)) || $interval < 1 || $interval > 3600 || round($interval, 1) != $interval) {
                throw new InvalidArgumentException('Introdu între 1 și 3600 de secunde, cu cel mult o zecimală.');
            }
            // Preserve the saved effects when an older editor sends only the carousel.
            $effects = array_key_exists('effects', $body) ? $body['effects'] : $state['effects'];
            if (!is_array($effects) || !in_array($effects['scroll'] ?? null, ['none','parallax','fixed'], true)
                || !in_array($effects['enter'] ?? null, ['none','zoom-in','zoom-out'], true)
                || !is_int($effects['intensity'] ?? null) || $effects['intensity'] < 1 || $effects['intensity'] > 100
                || !is_int($effects['duration'] ?? null) || $effects['duration'] < 1 || $effects['duration'] > 30) {
                throw new InvalidArgumentException('Alege efecte valide, intensitate între 1 și 100% și durată între 1 și 30 de secunde.');
            }
            $transition = array_key_exists('transition', $body) ? $body['transition'] : $state['transition'];
            if (!is_array($transition) || !in_array($transition['type'] ?? null, ['none','fade','slide','vertical','wipe','zoom'], true)
                || !is_int($transition['durationMs'] ?? null) || $transition['durationMs'] < 100 || $transition['durationMs'] > 3000
                || $transition['durationMs'] % 50 !== 0) {
                throw new InvalidArgumentException('Alege o tranziție și o durată între 0,1 și 3 secunde.');
            }
            $next = [
                'common' => self::copy($body['common'] ?? null), 'slides' => [],
                'autoplay' => $autoplay, 'interval' => $interval,
                'effects' => array_intersect_key($effects, self::INITIAL['effects']),
                'transition' => array_intersect_key($transition, self::INITIAL['transition']),
            ];
            $hasOriginal = false;
            foreach ($slides as $slide) {
                $image = $slide['image'] ?? '';
                if ($image === 'original') {
                    if ($hasOriginal) throw new InvalidArgumentException('Bannerul original este deja în carusel.');
                    $hasOriginal = true;
                } elseif (!is_string($image) || !preg_match('/^[a-f0-9]{32}$/D', $image) || !is_file(self::DIR . "/$image.jpg")) {
                    throw new InvalidArgumentException('O imagine nu mai este disponibilă. Alege-o din nou.');
                }
                $copy = isset($slide['copy']) ? self::copy($slide['copy']) : null;
                $item = compact('image', 'copy');
                if (array_key_exists('mobileLayout', $slide)) {
                    if (!in_array($slide['mobileLayout'], ['above','overlay'], true)) throw new InvalidArgumentException('Alege poziția pe telefon.');
                    $item['mobileLayout'] = $slide['mobileLayout'];
                }
                $next['slides'][] = $item;
            }
            self::write('current.json', json_encode($next, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
            // Protect concurrent editors and recently opened pages during cleanup.
            $keep = array_column(array_merge($next['slides'], $state['slides']), 'image');
            foreach (glob(self::DIR . '/*.jpg') ?: [] as $file) {
                $id = basename($file, '.jpg');
                if (preg_match('/^[a-f0-9]{32}$/D', $id) && !in_array($id, $keep, true) && filemtime($file) < time() - 86400) @unlink($file);
            }
            return self::current();
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }
}
