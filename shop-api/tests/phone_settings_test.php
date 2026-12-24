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
    $homeOnly = array_fill_keys(['home', 'catalog', 'product', 'cart', 'checkout'], false);
    $homeOnly['home'] = true;
    $all = array_fill_keys(array_keys($homeOnly), true);
    if ($saved['phonePages'] !== $all || $initial['phonePages'] !== $homeOnly || $initial['whatsappPages'] !== $all) {
        throw new RuntimeException('Unexpected page defaults');
    }

    // Migrate an existing schedule without writing or changing its settings on read.
    $legacy = array_diff_key($saved, array_flip(['phonePages','whatsappPages','whatsappDevice','version','whatsappVersion']));
    file_put_contents($dir . '/current.json', json_encode($legacy));
    $before = CubisPhone::read($dir);
    if ($before !== $saved) throw new RuntimeException('Legacy reader mismatch');
    $wa = ['scope'=>'whatsapp', 'whatsappPages'=>$all, 'version'=>$before['whatsappVersion']];
    $wa['whatsappPages']['product'] = false;
    $afterWa = CubisPhone::save($wa, $dir);
    if ($afterWa['version'] !== $before['version'] || $afterWa['whatsappPages'] !== $wa['whatsappPages']) {
        throw new RuntimeException('WhatsApp changed the phone version or lost selections');
    }
    $before['phonePages']['checkout'] = false;
    $before['phonePages']['home'] = false;
    $afterPhone = CubisPhone::save($before, $dir);
    if ($afterPhone !== CubisPhone::read($dir) || $afterPhone['whatsappPages'] !== $wa['whatsappPages'] ||
        $afterPhone['phonePages'] !== $before['phonePages'] || $afterPhone['week'] !== $saved['week']) {
        throw new RuntimeException('Overlapping saves did not preserve both page lists');
    }
    try {
        CubisPhone::save($wa, $dir);
        throw new RuntimeException('Stale WhatsApp save');
    } catch (CubisPhoneConflict $expected) {}
    $legacy['version'] = $afterPhone['version'];
    $legacy['menu'] = true;
    $afterLegacy = CubisPhone::save($legacy, $dir);
    foreach (['phonePages', 'whatsappPages'] as $field) {
        if ($afterLegacy[$field] !== $afterPhone[$field]) throw new RuntimeException('Legacy app reset pages');
        foreach ([null, [], ['cart' => true], ['home' => 1] + $all, ['other' => false] + $all] as $bad) {
            $input = $field === 'phonePages' ? $afterLegacy : ['scope'=>'whatsapp','version'=>$afterLegacy['whatsappVersion']];
            $input[$field] = $bad;
            try {
                CubisPhone::save($input, $dir);
                throw new RuntimeException('Invalid page options accepted');
            } catch (InvalidArgumentException $expected) {}
        }
    }
    $afterLegacy['phonePages'] = array_fill_keys(array_keys($all), false);
    if (CubisPhone::save($afterLegacy, $dir)['phonePages'] !== $afterLegacy['phonePages']) throw new RuntimeException('Empty selection lost');
    $state = CubisPhone::read($dir);
    if ($state['whatsappDevice'] !== 'both') throw new RuntimeException('Unexpected WhatsApp default');
    foreach (['mobile', 'desktop', 'both', 'mobile'] as $choice) {
        $request = ['scope'=>'whatsapp', 'whatsappPages'=>$state['whatsappPages'],
            'version'=>$state['whatsappVersion'], 'whatsappDevice'=>$choice];
        $next = CubisPhone::save($request, $dir);
        if ($next !== CubisPhone::read($dir) || $next['whatsappDevice'] !== $choice ||
            $next['version'] !== $state['version'] || $next['whatsappVersion'] === $state['whatsappVersion'] ||
            $next['whatsappPages'] !== $state['whatsappPages'] || $next['floatingDevice'] !== $state['floatingDevice']) {
            throw new RuntimeException('WhatsApp device save lost state');
        }
        $state = $next;
    }
    foreach (['tablet', false, null, ['mobile']] as $bad) {
        try {
            CubisPhone::save(['whatsappDevice'=>$bad, 'version'=>$state['whatsappVersion']] + $request, $dir);
            throw new RuntimeException('Invalid WhatsApp device accepted');
        } catch (InvalidArgumentException $expected) {}
    }
    $state['whatsappDevice'] = 'desktop';
    $state['floatingDevice'] = 'desktop';
    $savedPhone = CubisPhone::save($state, $dir);
    $oldClient = CubisPhone::save(['scope'=>'whatsapp', 'version'=>$state['whatsappVersion'], 'whatsappPages'=>$all], $dir);
    if ($savedPhone['whatsappDevice'] !== 'mobile' || $oldClient['whatsappDevice'] !== 'mobile' ||
        $oldClient['floatingDevice'] !== 'desktop') throw new RuntimeException('Cross-editor device change');
    echo "Phone settings, independent device and page switches, legacy migration and concurrent editors OK\n";
} finally {
    foreach (['write.lock', 'current.tmp', 'current.json'] as $file) {
        if (is_file($dir . '/' . $file)) unlink($dir . '/' . $file);
    }
    if (is_dir($dir)) rmdir($dir);
}
