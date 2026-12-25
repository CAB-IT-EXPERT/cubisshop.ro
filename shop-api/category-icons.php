<?php
declare(strict_types=1);

// See scripts/category-icons/build.cjs. Only trusted, precompiled vectors can become SVG files.
function categoryIconSearchText(string $text): string {
    $text = strtr(mb_strtolower($text, 'UTF-8'), ['ă'=>'a','â'=>'a','î'=>'i','ș'=>'s','ț'=>'t','ş'=>'s','ţ'=>'t']);
    return trim((string)preg_replace('/[^a-z0-9]+/', ' ', $text));
}

function categoryIconPage(string $query, string $group, int $page, ?string $exactKey = null): array {
    if ($group === 'shipping' || str_starts_with($exactKey ?? '', 'shipping:')) {
        require_once __DIR__ . '/shipping-icons.php';
        return shippingIconPage($query, $page, $exactKey);
    }
    $limit = 24;
    $page = max(1, min(10000, $page));
    $terms = array_slice(array_filter(explode(' ', categoryIconSearchText(mb_substr($query, 0, 100))), 'strlen'), 0, 12);
    $file = @fopen(__DIR__ . '/category-icons.pack', 'rb');
    if (!$file) throw new RuntimeException('Biblioteca de iconițe nu este disponibilă.');
    try {
        $read = static function (int $bytes) use ($file): string {
            if ($bytes < 1 || $bytes > 2097152 || strlen($data = (string)fread($file, $bytes)) !== $bytes)
                throw new RuntimeException('Biblioteca de iconițe este incompletă.');
            return $data;
        };
        $topics = json_decode($read(unpack('V', $read(4))[1]), true, 16, JSON_THROW_ON_ERROR);
        $index = $read(unpack('V', $read(4))[1]);
        $offset = ftell($file);
        $needed = [];
        foreach ($topics as $i => [$section,$label,$tags]) {
            if ($group !== '' && $group !== $section) continue;
            $keywords = categoryIconSearchText($label . ' ' . $tags . ($section === 'general' ? ' generale' : ''));
            $needed[$i] = array_filter($terms, static fn($term) => !str_contains($keywords, $term));
        }
        $items = [];
        $total = 0;
        foreach (explode("\n", rtrim($index)) as $line) {
            [$id,$topic,$length] = explode("\t", $line);
            $start = $offset;
            $offset += (int)$length;
            if (($exactKey !== null && $id !== $exactKey) || !isset($needed[$topic])) continue;
            if ($needed[$topic]) {
                $name = strtr($id, ['-'=>' ', ':'=>' ']);
                foreach ($needed[$topic] as $term) if (!str_contains($name, $term)) continue 2;
            }
            $total++;
            if ($total <= ($page-1)*$limit || count($items) >= $limit) continue;
            fseek($file, $start);
            $svg = gzinflate($read((int)$length), 65536);
            if (!$svg || !str_starts_with($svg, '<svg ')) throw new RuntimeException('Iconiță indisponibilă.');
            $items[] = ['key'=>$id, 'label'=>$topics[$topic][1], 'svg'=>$svg];
            if ($exactKey !== null) break;
        }
        return ['items'=>$items,'total'=>$total,'page'=>$page,'pages'=>(int)ceil($total/$limit)];
    } finally {
        fclose($file);
    }
}

function categoryIconUpload(string $data): array {
    $encoded = str_contains($data, ',') ? explode(',', $data, 2)[1] : $data;
    $limit = 512 * 1024;
    $bytes = strlen($encoded) <= 4 * (int)ceil($limit / 3) ? base64_decode($encoded, true) : null;
    if ($bytes === null || (is_string($bytes) && strlen($bytes) > $limit)) {
        throw new InvalidArgumentException('Iconița poate avea maximum 512 KB.');
    }
    $info = $bytes ? @getimagesizefromstring($bytes) : false;
    $type = ['image/png'=>'png','image/webp'=>'webp'][$info['mime'] ?? ''] ?? null;
    if (!$type || $info[0] < 1 || $info[1] < 1) throw new InvalidArgumentException('Alege o iconiță PNG sau WebP.');
    if (max($info[0],$info[1]) > 1024) throw new InvalidArgumentException('Folosește cel mult 1024 × 1024 px.');
    $complete = $type === 'png'
        ? str_ends_with($bytes, "IEND\xae\x42\x60\x82") && !str_contains($bytes, 'acTL')
        : strlen($bytes) === unpack('V',substr($bytes,4,4))[1]+8 && !str_contains($bytes, 'ANIM');
    if (!$complete || (function_exists('imagecreatefromstring') && function_exists('imagecreatefrom'.$type) && !@imagecreatefromstring($bytes))) {
        throw new InvalidArgumentException('Alege o imagine statică validă. Poți activa animația în aplicație.');
    }
    return [$type, $bytes];
}

function saveCategoryIcon(string $type, string $bytes): string {
    $folder = 'uploads/categories/icons';
    $dir = __DIR__ . '/' . $folder;
    if (!is_dir($dir) && !@mkdir($dir, 0755, true) && !is_dir($dir)) {
        throw new RuntimeException('Nu se poate crea folderul pentru iconițe.');
    }
    $path = $folder . '/' . bin2hex(random_bytes(16)) . '.' . $type;
    if (@file_put_contents(__DIR__ . '/' . $path, $bytes, LOCK_EX) !== strlen($bytes)) {
        removeCategoryIcon($path);
        throw new RuntimeException('Iconița nu a putut fi salvată.');
    }
    return $path;
}

function removeCategoryIcon(?string $path): void {
    if ($path && preg_match('#^uploads/categories/icons/[a-f0-9]{32}\.(?:svg|png|webp)$#D', $path))
        @unlink(__DIR__ . '/' . $path);
}

// An omitted field is never a request to reset the icon (older apps).
function nextCategoryIcon(array $body, array $current): array {
    $key = $current['icon_key'] ?? null;
    $path = $current['icon_path'] ?? null;
    $motion = $body['icon_motion'] ?? $current['icon_motion'] ?? 'none';
    $selected = $body['icon_key'] ?? '';
    $upload = $body['icon_base64'] ?? '';
    $remove = !empty($body['icon_remove']);
    if (!in_array($motion, ['none','pulse','float','swing'], true)) throw new InvalidArgumentException('Animație necunoscută.');
    if (!is_string($selected) || !is_string($upload) || (int)$remove + (int)($selected !== '') + (int)($upload !== '') > 1)
        throw new InvalidArgumentException('Alege o singură iconiță.');
    if ($remove) return [null, null, 'none'];
    if ($selected !== '' && ($selected !== $key || !$path)) {
        $svg = categoryIconPage('', '', 1, $selected)['items'][0]['svg'] ?? null;
        if (!$svg) throw new InvalidArgumentException('Iconița nu există în bibliotecă.');
        $key = $selected;
        $path = saveCategoryIcon('svg', $svg);
    } elseif ($upload !== '') {
        $key = null;
        $path = saveCategoryIcon(...categoryIconUpload($upload));
    }
    return [$key, $path, $path ? $motion : 'none'];
}
