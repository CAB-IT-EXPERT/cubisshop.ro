<?php
declare(strict_types=1);

require_once __DIR__ . '/branding.php';

/** Presentation assets for local documents, independent of fiscal snapshots. */
final class CubisDocumentBrand
{
    private const DESIGN = 'cubis-v1';

    public static function revision(): string
    {
        // Upload names contain the content hash. Include both slots, including resets.
        $versions = [self::DESIGN];
        foreach (CubisBranding::documentPaths() as $path) {
            $versions[] = $path . ':' . (string)@filemtime($path);
            if (str_ends_with($path, '.png')) {
                $versions[] = (string)@filemtime(substr($path, 0, -4) . '.jpg');
            }
        }
        return hash('sha256', implode('|', $versions));
    }

    /** Keep existing shared file paths valid while bypassing stale browser/download caches. */
    public static function versionedUrl(string $url, string $signature): string
    {
        return $url . '?v=' . substr($signature, 0, 16);
    }

    /** Return the complete pair, ready to embed without a remote image request. */
    public static function pdf(): array
    {
        static $cache = [];
        $paths = CubisBranding::documentPaths();
        $key = implode('|', $paths);
        if (isset($cache[$key])) return $cache[$key];
        $images = [];
        foreach ($paths as $slot => $path) {
            $jpeg = substr($path, 0, -4) . '.jpg';
            $bytes = is_file($jpeg) ? @file_get_contents($jpeg) : false;
            // Existing uploads predate the small PDF copies.
            if ((!$bytes || !@getimagesizefromstring($bytes)) && function_exists('imagecreatefrompng') && function_exists('imagejpeg') && is_file($path)) {
                $image = @imagecreatefrompng($path);
                if ($image) $bytes = CubisBranding::documentJpeg($image, $slot);
            }
            $fallback = __DIR__ . "/pdf-assets/cubis-shop-$slot.jpg";
            if (!$bytes || !@getimagesizefromstring($bytes)) {
                $bytes = is_file($fallback) ? file_get_contents($fallback) : false;
            }
            if ($bytes && ($size = @getimagesizefromstring($bytes))) {
                $images[$slot] = ['uri' => 'data:image/jpeg;base64,' . base64_encode($bytes),
                    'width' => $size[0], 'height' => $size[1]];
            }
        }
        $cache = [$key => $images];
        return $images;
    }

    /** A continuation page can be printed separately from the page with the masthead. */
    public static function markContinuationPages(\Dompdf\Canvas $canvas): void
    {
        if ($canvas->get_page_count() < 2) return;
        $logo = self::pdf()['logo'] ?? null;
        if (!$logo || !ini_get('allow_url_fopen')) return;
        $height = 18;
        $width = $height * $logo['width'] / $logo['height'];
        $canvas->page_script(static function (int $page, int $count, $sheet) use ($logo, $width, $height): void {
            if ($page > 1) {
                $sheet->image($logo['uri'], ($sheet->get_width() - $width) / 2, $sheet->get_height() - 24, $width, $height);
            }
        });
    }

    /** Size each image explicitly because Dompdf does not consistently support object-fit. */
    public static function image(array $images, string $slot, string $class, int $maxWidth, int $maxHeight): string
    {
        $image = $images[$slot] ?? null;
        if (!$image) return $slot === 'logo' ? '<strong>Cubis Shop</strong>' : '';
        $scale = min($maxWidth / $image['width'], $maxHeight / $image['height']);
        $w = max(1, (int)round($image['width'] * $scale));
        $h = max(1, (int)round($image['height'] * $scale));
        return '<img class="' . $class . '" src="' . $image['uri'] . '" style="width:' . $w . 'px;height:' . $h . 'px" alt="Cubis Shop">';
    }
}
