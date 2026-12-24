<?php
declare(strict_types=1);

function socialFooterAssert(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}

$root = dirname(__DIR__, 2);
$footer = (string)file_get_contents($root . '/website/cubis-storefront.mjs');

foreach ([
    'instagram.com/gtrots',
    'facebook.com/profile.php?id=61590892933228',
    'tiktok.com/@gtrots',
    'x.com/servicegtrots',
    'youtube.com/@g-trots',
] as $legacyProfile) {
    socialFooterAssert(!str_contains($footer, $legacyProfile), "Profilul social G-Trots a rămas activ: {$legacyProfile}");
}

socialFooterAssert(str_contains($footer, 'clean(source.trade_name) || "Cubis Shop"'), 'Numele implicit este Cubis Shop.');
socialFooterAssert(str_contains($footer, 'phone: clean(source.phone)'), 'Numărul provine din datele firmei.');

define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once __DIR__ . '/../social-api.php';
$dir = sys_get_temp_dir() . '/cubis-social-' . bin2hex(random_bytes(6));
try {
    $initial = CubisSocial::read($dir);
    socialFooterAssert($initial['profiles'] === [], 'Fără profiluri implicite.');
    $profiles = [
        ['network' => 'facebook', 'url' => 'https://facebook.com/profile.php?id=1234'],
        ['network' => 'youtube', 'url' => 'https://youtube.com/@example'],
        ['network' => 'instagram', 'url' => 'https://instagram.com/test.ro'],
        ['network' => 'tiktok', 'url' => 'https://tiktok.com/@demo'],
        ['network' => 'x', 'url' => 'https://x.com/demo'],
        ['network' => 'linkedin', 'url' => 'https://www.linkedin.com/company/example'],
        ['network' => 'olx', 'url' => 'https://magazin-demo.olx.ro'],
        ['network' => 'threads', 'url' => 'https://threads.com/@example'],
        ['network' => 'bluesky', 'url' => 'https://bsky.app/profile/demo.bsky.social'],
        ['network' => 'discord', 'url' => 'https://discord.gg/example'],
        ['network' => 'reddit', 'url' => 'https://reddit.com/r/test'],
        ['network' => 'whatsapp', 'url' => 'https://wa.me/40700000000'],
        ['network' => 'twitch', 'url' => 'https://twitch.tv/demo'],
        ['network' => 'snapchat', 'url' => 'https://snapchat.com/add/demo'],
        ['network' => 'telegram', 'url' => 'https://t.me/demo'],
        ['network' => 'pinterest', 'url' => 'https://pinterest.com/example'],
    ];
    $result = CubisSocial::save(['version' => $initial['version'], 'profiles' => $profiles], $dir);
    socialFooterAssert($result['profiles'] === $profiles && CubisSocial::read($dir) === $result, 'Ordinea și linkurile se păstrează.');
    try {
        CubisSocial::save($initial, $dir);
        throw new RuntimeException('Nu trebuie suprascrise editările altui dispozitiv.');
    } catch (CubisSocialConflict $expected) {}
    foreach ([null, 'invalid', [$profiles[0], $profiles[0]], [['network' => 'unknown', 'url' => 'https://example.com']],
        ...array_map(fn($url) => [['network' => 'facebook', 'url' => $url]], [
            'javascript:alert(1)', 'https://facebook.com.evil.test/example', 'https://facebook.com/..',
            'https://facebook.com/l.php?u=example', 'https://facebook.com/l.php', 'https://facebook.com/',
            'https://facebook.com@evil.test/example', 'https://instagram.com/test', 'https://facebook.com/a"b',
        ]),
    ] as $invalid) {
        try {
            CubisSocial::save(['version' => $result['version'], 'profiles' => $invalid], $dir);
            throw new RuntimeException('S-a acceptat o listă invalidă.');
        } catch (InvalidArgumentException $expected) {}
    }
    socialFooterAssert(CubisSocial::read($dir) === $result, 'Datele invalide nu se salvează.');
    $seller = [['network' => 'olx', 'url' => 'https://www.olx.ro/oferte/user/aB2c/']];
    $result = CubisSocial::save(['version' => $result['version'], 'profiles' => $seller], $dir);
    socialFooterAssert($result['profiles'] === $seller, 'Profilul individual OLX trebuie acceptat.');
    $deleted = CubisSocial::save(['version' => $result['version'], 'profiles' => []], $dir);
    socialFooterAssert($deleted === $initial, 'Ultimul profil se poate elimina.');
    fwrite(STDOUT, "OK: profiluri sociale, validare, conflict, eliminare.\n");
} finally {
    foreach (['current.json', 'write.lock', 'current.tmp'] as $name) {
        if (is_file($dir . '/' . $name)) unlink($dir . '/' . $name);
    }
    if (is_dir($dir)) rmdir($dir);
}
