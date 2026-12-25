<?php
declare(strict_types=1);

// Exercise real publications in an isolated copy. No database or SMTP connection.
if (PHP_SAPI !== 'cli') exit;
if (!function_exists('imagepng')) throw new RuntimeException('Run this test with GD enabled.');

function checkMailBrand(bool $ok, string $message): void
{
    if (!$ok) throw new RuntimeException($message);
}

function mailTestPng(int $width, int $height, int $blue): string
{
    $image = imagecreatetruecolor($width, $height);
    imagefill($image, 0, 0, imagecolorallocate($image, 0, 80, $blue));
    ob_start();
    imagepng($image);
    return 'data:image/png;base64,' . base64_encode((string)ob_get_clean());
}

function mailVariants(): array
{
    // A previous host may still have the deprecated setting in config.local.php.
    $config = ['order_email_logo_url' => 'https://legacy.invalid/assets/logo.png'];
    $order = [
        'id'=>'example', 'order_number'=>'CS-1000', 'customer_name'=>'Ana & David',
        'customer_email'=>'test@example.test', 'tracking_token'=>str_repeat('c', 64),
        'items'=>[['product_name'=>'Cablu <USB>', 'quantity'=>1, 'unit_price'=>25, 'line_total'=>25]],
        'subtotal'=>25, 'total'=>25, 'currency'=>'RON', 'payment_method'=>'card',
    ];
    $samples = [];
    foreach (gtOrderStatuses() as $key => $_) {
        $samples["client-$key"] = gtBuildOrderEmail($order, $config, $key)['html'];
    }
    foreach (['new_order_confirmed', 'cancelled_by_customer', 'return_requested_by_customer'] as $event) {
        $samples["admin-$event"] = gtBuildAdminOrderNotificationEmail($order, $config, $event)['html'];
    }
    $samples['cancellation'] = gtBuildOrderCancellationEmail($order, $config)['html'];
    $samples['withdrawal'] = gtBuildOrderReturnRequestEmail($order, $config)['html'];
    $samples['return'] = gtBuildOrderReturnConfirmedEmail($order, $config)['html'];
    $samples['password'] = gtBuildPasswordResetEmail(['email'=>'demo@example.test'], $config, str_repeat('a',64))['html'];
    $samples['newsletter'] = shopNewsletterProductEmail($config, ['unsubscribe_token'=>str_repeat('b',64)], ['name'=>'Cablu USB','price'=>25])['html'];
    $samples['contact'] = shopContactEmailHtml('Ana & David', 'test@example.test', 'Altă întrebare', "Detalii <test>\nLinia doi");
    $samples['aviz'] = GtrotsShippingNoteService::buildEmail($order + ['series'=>'AVZ', 'shipping_note_number'=>'0124'])['html'];
    foreach (['paid', 'unpaid', 'return'] as $state) {
        $samples["invoice-$state"] = GtrotsInvoiceService::buildEmail(
            $order + ['series'=>'CS','invoice_number'=>'0042','document_status'=>$state], $config
        )['html'];
    }
    foreach (PRIVACY_TYPES as $kind => $_) {
        $samples["$kind-code"] = privacyEmailHtml($kind, '', code: '12678435');
        $samples["$kind-reply"] = privacyEmailHtml($kind, 'Răspuns aprobat');
        $file = in_array($kind, ['access','portable'], true) ? 'date.json' : null;
        $samples["$kind-executed"] = privacyEmailHtml($kind, 'Răspuns aprobat', fileName: $file, executed: true);
    }
    $samples['smtp-fragment'] = gtEmailLightDocument('<p>Mesaj simplu</p>');
    return $samples;
}

$dir = sys_get_temp_dir() . '/cubis-mail-' . bin2hex(random_bytes(8));
if (!mkdir($dir, 0700)) throw new RuntimeException('Temporary directory unavailable.');
try {
    foreach (['branding', 'document-branding', 'email-presentation', 'order-emails', 'order-admin-notifications',
              'contact', 'newsletter', 'privacy-email', 'privacy-requests', 'invoice-theme',
              'invoice-service', 'shipping-note-service'] as $module) {
        copy(dirname(__DIR__) . "/$module.php", "$dir/$module.php");
    }
    foreach (['order-emails', 'order-admin-notifications', 'contact', 'newsletter',
              'privacy-requests', 'invoice-service', 'shipping-note-service'] as $module) {
        require_once "$dir/$module.php";
    }

    $defaultLogo = 'https://cubisshop.ro/assets/cubis-shop-logo.png';
    $defaultIcon = 'https://cubisshop.ro/assets/cubis-shop-icon.png';
    $state = CubisBranding::current();
    $count = 0;
    $history = [];
    $publications = [
        'defaults' => [],
        'horizontal' => ['logo'=>mailTestPng(301,62,170)],
        'both' => ['icon'=>mailTestPng(1024,1024,175)],
        'classic' => ['logo'=>mailTestPng(1200,800,180)],
        'icon-only' => ['logo'=>null],
        'replace-both' => ['logo'=>mailTestPng(1204,248,200),'icon'=>mailTestPng(1024,1024,205)],
        'logo-only' => ['icon'=>null],
        'reset' => ['logo'=>null],
    ];
    foreach ($publications as $case => $changes) {
        if ($changes) $state = CubisBranding::save(['images'=>$changes, 'version'=>$state['version']]);
        $logo = $state['logo'] ?? $defaultLogo;
        $icon = $state['icon'] ?? $defaultIcon;
        $width = in_array($case, ['horizontal','both','replace-both','logo-only'], true) ? 176 : 108;
        $samples = mailVariants();
        foreach ($samples as $name => $html) {
            $where = "$case / $name";
            checkMailBrand(substr_count($html, 'class="cs-logo"') === 1 && str_contains($html,
                'class="cs-logo" src="' . $logo . '" width="' . $width . '" alt="Cubis Shop"'), "Wrong logo: $where");
            checkMailBrand(substr_count($html, 'class="cs-mark"') === 1 && str_contains($html,
                'class="cs-mark" width="30" height="30" src="' . $icon . '"'), "Wrong icon: $where");
            checkMailBrand(!preg_match('~G-?Trots|legacy\.invalid|/assets/logo\.png|>CS<|#ff8500~i', $html), "Old artwork: $where");
            checkMailBrand(gtEmailLightDocument($html) === $html && substr_count($html, '<body ') === 1, "Duplicate layout: $where");
            checkMailBrand(str_contains($html, 'name="viewport"') && str_contains($html, 'bgcolor="#087ff5"'), "Missing layout: $where");
            $count++;
        }
        foreach (['client-new','admin-new_order_confirmed','newsletter'] as $name) {
            checkMailBrand(substr_count($samples[$name], 'src="' . $icon . '"') === 2, "Product fallback: $case / $name");
        }
        checkMailBrand(str_contains($samples['contact'], 'Ana &amp; David') && str_contains($samples['contact'], 'Detalii &lt;test&gt;<br>'), 'Contact HTML escaping');
        checkMailBrand(!str_contains(explode('</div>', $samples['contact'], 2)[0], 'test@example.test'), 'Contact data leaked into preheader');
        foreach (array_filter([$state['logo'], $state['icon']]) as $url) $history[$url] = true;
        if ($case === 'both') {
            $original = $samples['client-new'];
            foreach (['icon' => $defaultIcon, 'logo' => $defaultLogo] as $slot => $fallback) {
                $path = "$dir/uploads/branding/" . basename($state[$slot]);
                $originalBytes = file_get_contents($path);
                file_put_contents($path, 'unreadable');
                $other = $slot === 'icon' ? 'logo' : 'icon';
                $assets = CubisBranding::emailAssets();
                checkMailBrand($assets[$slot] === $fallback && $assets[$other] === $state[$other], "Broken $slot fallback");
                file_put_contents($path, $originalBytes);
            }
        }
    }
    foreach ($history as $url => $_) {
        checkMailBrand(is_file("$dir/uploads/branding/" . basename($url)), 'Old image disappeared after reset');
    }
    checkMailBrand(gtEmailLightDocument($original) === $original, 'Sent messages must keep the original logo and icon');
    echo count($samples) . ' email variants x ' . count($publications) . " publications = $count checks OK\n";
} finally {
    $items = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($items as $item) $item->isDir() ? rmdir($item->getPathname()) : unlink($item->getPathname());
    rmdir($dir);
}
