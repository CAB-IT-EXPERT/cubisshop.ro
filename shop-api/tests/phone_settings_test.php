<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once __DIR__ . '/../phone-api.php';

$dir = sys_get_temp_dir() . '/cubis-phone-' . bin2hex(random_bytes(6));
try {
    $initial = CubisPhone::read($dir);
    if (!($initial['desktop'] && $initial['menu'] && $initial['floating']) ||
        $initial['floatingPages'] !== 'home' || $initial['floatingDevice'] !== 'mobile' ||
        array_column($initial['week'], 'open') !== [true,true,true,true,true,false,false]) {
        throw new RuntimeException('Unexpected defaults');
    }
    $changed = $initial;
    $changed['menu'] = false;
    $changed['floatingDevice'] = 'both';
    $changed['floatingPages'] = 'all';
    $changed['week'][5] = ['open' => true, 'from' => '08:30', 'to' => '13:00'];
    $saved = CubisPhone::save($changed + ['phone' => 'not part of the schedule'], $dir);
    if ($saved === $initial || $saved !== CubisPhone::read($dir) || isset($saved['phone']) ||
        $saved['menu'] || $saved['floatingDevice'] !== 'both' ||
        $saved['floatingPages'] !== 'all' || $saved['week'][5] !== $changed['week'][5]) {
        throw new RuntimeException('Failed to save schedule');
    }
    try {
        CubisPhone::save($initial, $dir);
        throw new RuntimeException('A stale editor overwrote changes');
    } catch (CubisPhoneConflict $expected) {}
    foreach (['bad-time', 'reversed', 'missing', 'flag', 'length', 'day', 'device', 'pages'] as $fault) {
        $invalid = $saved;
        switch ($fault) {
            case 'bad-time': $invalid['week'][0]['from'] = '09:61'; break;
            case 'reversed': $invalid['week'][0]['from'] = '19:20'; break;
            case 'missing': unset($invalid['desktop']); break;
            case 'flag': $invalid['menu'] = 'false'; break;
            case 'length': array_pop($invalid['week']); break;
            case 'day': $invalid['week'][1] = 'invalid'; break;
            case 'device': $invalid['floatingDevice'] = 'tablet'; break;
            case 'pages': $invalid['floatingPages'] = null; break;
        }
        try {
            CubisPhone::save($invalid, $dir);
            throw new RuntimeException('Accepted ' . $fault);
        } catch (InvalidArgumentException $expected) {}
    }
    if (CubisPhone::read($dir) !== $saved) throw new RuntimeException('Lost the previous schedule');
    echo "Phone settings, validation and concurrent editors OK\n";
} finally {
    foreach (['write.lock', 'current.tmp', 'current.json'] as $file) {
        if (is_file($dir . '/' . $file)) unlink($dir . '/' . $file);
    }
    if (is_dir($dir)) rmdir($dir);
}
