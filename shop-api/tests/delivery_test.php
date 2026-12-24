<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('CUBIS_SHOP_LIBRARY_ONLY', true);
require dirname(__DIR__) . '/delivery-api.php';

$dir = sys_get_temp_dir() . '/cubis-delivery-' . bin2hex(random_bytes(6));
try {
    $initial = CubisDelivery::read($dir);
    $input = ['delivery' => ' ', 'returns' => 'Retur simplu prin formular.', 'payment' => 'Plată cu cardul.'] + $initial;
    $result = CubisDelivery::save($input, $dir);
    if ($result !== CubisDelivery::read($dir) || $result['returns'] !== $input['returns'] || $result['delivery'] !== '') throw new Exception('Persistență incorectă.');
    try {
        CubisDelivery::save($input, $dir);
        throw new Exception('Versiune veche acceptată.');
    } catch (CubisDeliveryConflict $expected) {}
    foreach ([[], null, str_repeat('ă', 301)] as $invalid) {
        try {
            CubisDelivery::save(['payment' => $invalid] + $result, $dir);
            throw new Exception('Text invalid acceptat.');
        } catch (InvalidArgumentException $expected) {}
    }
    if (CubisDelivery::save(['version' => $result['version']] + $initial, $dir) !== $initial) throw new Exception('Restabilire incorectă.');
    $legacy = ['delivery' => 'În două zile', 'returns' => '', 'payment' => ''];
    file_put_contents($dir . '/current.json', json_encode($legacy));
    $prior = CubisDelivery::read($dir);
    if ($prior['titles']['delivery'] !== 'Livrare' || $prior['delivery'] !== $legacy['delivery']) throw new Exception('Citire format anterior.');
    $png = file_get_contents(dirname(__DIR__,2).'/website/assets/cubis-favicon.png');
    $updated = CubisDelivery::save([
        'titles' => ['delivery' => ' Expediere ', 'payment' => '  '],
        'icon_changes' => ['delivery' => 'lucide:truck', 'returns' => 'none', 'payment' => 'data:image/png;base64,'.base64_encode($png)],
    ] + $prior, $dir);
    $icons = $updated['icons'];
    if ($updated['titles'] !== ['delivery'=>'Expediere', 'returns'=>'Retur', 'payment'=>'Plată']
        || $icons['returns']['key'] !== 'none'
        || file_get_contents($dir . '/' . $icons['payment']['file']) !== $png
        || !str_starts_with(file_get_contents($dir . '/' . $icons['delivery']['file']), '<svg ')) throw new Exception('Salvare titluri și iconițe.');
    $olderClient = CubisDelivery::save(['version' => $updated['version']] + $legacy, $dir);
    if ($olderClient !== $updated) throw new Exception('Un client vechi a pierdut personalizarea.');
    foreach ([
        ['titles' => ['delivery' => str_repeat('ă', 61)]],
        ['titles' => ['returns' => "text\ntext"]],
        ['icon_changes' => ['payment' => 'data:image/svg+xml;base64,'.base64_encode('<svg/>')]],
        ['icon_changes' => ['delivery' => 'lucide:truck', 'returns' => '../alt.svg']],
    ] as $invalid) {
        try {
            CubisDelivery::save($invalid + $updated, $dir);
            throw new Exception('Modificare invalidă acceptată.');
        } catch (InvalidArgumentException $expected) {}
    }
    if (CubisDelivery::read($dir) !== $updated || count(glob($dir . '/*.svg')) !== 1) throw new Exception('Actualizare parțială.');
    $reset = CubisDelivery::save(['icon_changes' => ['delivery'=>'', 'returns'=>'', 'payment'=>''], 'version'=>$updated['version']] + $initial, $dir);
    if ($reset !== $initial || glob($dir . '/*.svg') || glob($dir . '/*.png')) throw new Exception('Restabilire iconițe.');
    echo "delivery: OK\n";
} finally {
    foreach (['current.json', 'write.lock', 'current.tmp'] as $name) if (is_file("$dir/$name")) unlink("$dir/$name");
    if (is_dir($dir)) rmdir($dir);
}
