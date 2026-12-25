<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
require_once __DIR__ . '/../privacy-requests.php';
require_once __DIR__ . '/../email-presentation.php';

function assertPrivacyMail(bool $ok, string $reason): void {
    if (!$ok) throw new RuntimeException($reason);
}

foreach (PRIVACY_TYPES as $kind => $type) {
    $code = '12678435';
    $confirm = privacyEmailHtml($kind, '', code: $code);
    $written = privacyEmailHtml($kind, "Mesaj & <script>\nLinia următoare");
    $file = match ($kind) {
        'access' => 'cubis-date-personale.json',
        'portable' => 'cubis-portabilitate.json',
        default => null,
    };
    $done = privacyEmailHtml($kind, 'Răspuns aprobat', fileName: $file, executed: true);

    foreach ([$confirm, $written, $done] as $body) {
        assertPrivacyMail(gtEmailLightDocument($body) === $body, 'SMTP must preserve the layout');
        assertPrivacyMail(str_contains($body, 'lang="ro"') && str_contains($body, 'name="viewport"'), 'Missing mobile metadata');
        assertPrivacyMail(!str_contains($body, '<script>') && !str_contains($body, 'cubis-favicon'), 'Unexpected markup or legacy icon');
        preg_match_all('~(?:src|href)="([^"]+)"~', $body, $links);
        foreach ($links[1] as $url) {
            assertPrivacyMail(str_starts_with($url, 'https://cubisshop.ro/') && !str_contains($url, $code), 'Unexpected link');
        }
        foreach ([CubisBranding::logoUrl(), CubisBranding::iconUrl(), 'https://cubisshop.ro/assets/cubis-privacy-shield.png'] as $url) {
            assertPrivacyMail(str_contains($body, 'src="' . $url . '"'), 'Missing artwork');
            if (str_starts_with($url, 'https://cubisshop.ro/assets/')) {
                assertPrivacyMail(is_file(dirname(__DIR__, 2) . '/website/assets/' . basename($url)), 'Missing fallback artwork');
            }
        }
    }

    assertPrivacyMail(substr_count($confirm, $code) === 1 && str_contains($confirm, $type), 'Verification code or type missing');
    assertPrivacyMail(!str_contains($confirm, 'Finalizată') && !str_contains($confirm, 'FIȘIER ATAȘAT'), 'Confirmation claims a result');
    assertPrivacyMail(str_contains($written, 'Răspuns la') && str_contains($written, $type), 'Manual response implies an operation');
    assertPrivacyMail(str_contains($written, 'Mesaj &amp; &lt;script&gt;<br>') && !str_contains($written, 'FIȘIER ATAȘAT'), 'Incorrect manual reply');
    assertPrivacyMail(str_contains($done, 'Răspuns aprobat') && !str_contains($done, $code), 'Unexpected receipt content');
    assertPrivacyMail(str_contains($done, 'FIȘIER ATAȘAT') === ($file !== null), 'Attachment notice differs from delivery');
    if ($file !== null) assertPrivacyMail(str_contains($done, $file), 'Missing JSON name');
}
echo "Privacy email variants OK\n";
