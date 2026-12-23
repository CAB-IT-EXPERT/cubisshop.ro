<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') exit;
if (!function_exists('imagepng')) throw new RuntimeException('Run with PHP GD enabled.');

function brandCheck(bool $ok, string $message): void
{
    if (!$ok) throw new RuntimeException($message);
}
function brandPng(int $w, int $h): string
{
    $image = imagecreatetruecolor($w, $h);
    imagealphablending($image, false);
    imagesavealpha($image, true);
    imagefill($image, 0, 0, imagecolorallocatealpha($image, 15, 95, 155, 70));
    ob_start();
    imagepng($image);
    return 'data:image/png;base64,' . base64_encode((string)ob_get_clean());
}

// Never use the real uploads directory or send email.
$root = sys_get_temp_dir() . '/cubis-brand-' . bin2hex(random_bytes(8));
mkdir($root, 0700);
try {
    foreach (['branding', 'order-emails', 'email-presentation', 'privacy-email'] as $file) {
        copy(dirname(__DIR__) . "/$file.php", "$root/$file.php");
    }
    require "$root/order-emails.php";
    require "$root/privacy-email.php";
    define('PRIVACY_TYPES', ['erase' => 'Ștergerea datelor']);
    $base = CubisBranding::current();
    brandCheck(!$base['icon'] && !$base['logo'] && !$base['favicon'], 'Default assets');
    $icon = brandPng(1024, 1024);
    $logo = brandPng(1200, 800);
    $dir = "$root/uploads/branding";
    foreach ([
        [], ['unknown' => null], ['icon' => $logo], ['icon' => $icon, 'logo' => $icon],
        ['icon' => brandPng(301, 62)], ['logo' => brandPng(2401, 500)],
        ['logo' => brandPng(150, 30)], ['logo' => brandPng(300, 90)], ['logo' => brandPng(301, 60)],
        ['logo' => 'data:image/png;base64,' . base64_encode('not a PNG')],
        ['icon' => 'data:image/jpeg;base64,xxxx'], ['logo' => $logo . str_repeat('x', 2800000)],
    ] as $invalid) {
        try {
            CubisBranding::save(['images' => $invalid, 'version' => $base['version']]);
            throw new RuntimeException('Bad input accepted');
        } catch (InvalidArgumentException $expected) {}
        brandCheck(CubisBranding::current() === $base, 'Partial write on validation error');
    }
    $saved = CubisBranding::save(['images' => compact('icon', 'logo'), 'version' => $base['version']]);
    foreach (['icon' => [1024,1024], 'logo' => [1200,800], 'favicon' => [96,96]] as $key => $dimensions) {
        $path = $dir . '/' . basename($saved[$key]);
        brandCheck(array_slice(getimagesize($path), 0, 2) === $dimensions, "Wrong size for $key");
        $png = imagecreatefrompng($path);
        brandCheck((imagecolorat($png, 0, 0) >> 24) === 70, "Transparency lost for $key");
    }
    $email = gtBuildPasswordResetEmail(['email'=>'demo@example.test','full_name'=>'Demo'], ['website_base_url'=>'https://cubisshop.ro'], str_repeat('a',64));
    brandCheck(str_contains($email['html'], $saved['logo']), 'Missing email logo');
    brandCheck(str_contains(privacyEmailHtml('erase', 'Demo', '12345678'), $saved['icon']), 'Missing GDPR icon');
    brandCheck(basename(CubisBranding::logoPath()) === basename($saved['logo']), 'Wrong document path');
    try {
        CubisBranding::save(['version'=>$base['version'], 'images'=>['logo'=>null]]);
        throw new RuntimeException('Stale edit accepted');
    } catch (CubisBrandingConflict $expected) {}
    $single = CubisBranding::save(['version'=>$saved['version'], 'images'=>['icon'=>null]]);
    brandCheck($single['logo'] === $saved['logo'] && !$single['icon'] && !$single['favicon'], 'Single slot reset');
    $reset = CubisBranding::save(['version'=>$single['version'], 'images'=>['logo'=>null]]);
    brandCheck($reset === $base && is_file($dir . '/' . basename($saved['logo'])), 'Reset broke sent email');
    foreach ([[301, 62], [1204, 248], [200, 50], [2400, 480]] as [$w, $h]) {
        $wide = CubisBranding::save(['version'=>$reset['version'], 'images'=>['logo'=>brandPng($w, $h)]]);
        brandCheck(array_slice(getimagesize(CubisBranding::logoPath()), 0, 2) === [$w, $h], 'Horizontal logo dimensions changed');
        brandCheck(!$wide['icon'] && !$wide['favicon'], 'Horizontal logo must not replace the icon');
        $reset = CubisBranding::save(['version'=>$wide['version'], 'images'=>['logo'=>null]]);
        brandCheck($reset === $base, 'Horizontal logo reset failed');
    }
    echo "Branding validation, transparency, email, documents, conflict & reset OK\n";
} finally {
    $items = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($items as $item) {
        $item->isDir() ? rmdir($item->getPathname()) : unlink($item->getPathname());
    }
    rmdir($root);
}
