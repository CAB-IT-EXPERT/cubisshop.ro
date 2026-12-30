<?php
declare(strict_types=1);
define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once dirname(__DIR__) . '/api.php';

function assertShippingIcon(bool $ok, string $reason): void {
    if (!$ok) throw new RuntimeException($reason);
}

$db = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$db->exec('CREATE TABLE shop_shipping_methods (
    id TEXT PRIMARY KEY, name TEXT, description TEXT, cost REAL, return_cost REAL, free_above REAL,
    show_free_shipping_banner INTEGER, eta_label TEXT, is_active INTEGER, sort_order INTEGER,
    icon_key TEXT, icon_path TEXT, icon_background TEXT, payment_rules TEXT
)');
$config = ['public_base_url' => 'https://example.invalid/shop-api'];
$page = categoryIconPage('', 'shipping', 1);
assertShippingIcon($page['total'] >= 16, 'Shipping library is incomplete');
assertShippingIcon(categoryIconPage('poșta română', 'shipping', 1)['items'][0]['key'] === 'shipping:posta-romana', 'Romanian search');
assertShippingIcon(categoryIconPage('locker', 'shipping', 1)['total'] >= 4, 'Locker options');
$initial = ['name'=>'Curier', 'cost'=>25, 'free_above'=>399.99, 'show_free_shipping_banner'=>true, 'return_cost'=>12];
$id = null;
try {
    $standard = saveShippingMethod($db, $initial, null);
    $id = $standard['id'];
    $defaults = shippingRow($standard, $config);
    assertShippingIcon($defaults['icon_key'] === null && $defaults['icon_url'] === null && $defaults['icon_background'] === 'transparent', 'New method without artwork should use the default truck');
    $legacy = shippingRow(array_diff_key($standard, array_flip(['icon_key', 'icon_path', 'icon_background'])), $config);
    ksort($legacy);
    ksort($defaults);
    assertShippingIcon($legacy === $defaults, 'Methods created before the migration must still show the default truck');
    foreach ($page['items'] as $entry) {
        $row = saveShippingMethod($db, $initial + ['icon_key'=>$entry['key']], $id);
        $id = $row['id'];
        $path = dirname(__DIR__) . '/' . $row['icon_path'];
        assertShippingIcon(file_get_contents($path) === $entry['svg'], 'Wrong image ' . $entry['key']);
        $public = shippingRow($row, $config);
        assertShippingIcon(!isset($public['icon_path']) && str_ends_with($public['icon_url'], $row['icon_path']), 'Public URL');
        foreach (['white', 'transparent'] as $color) {
            $update = saveShippingMethod($db, ['icon_background'=>$color], $id);
            assertShippingIcon($update['icon_background'] === $color && $update['icon_path'] === $row['icon_path'], 'Background or icon lost');
        }
        $oldApp = saveShippingMethod($db, ['name'=>'Metodă redenumită'], $id);
        assertShippingIcon($oldApp['icon_key'] === $entry['key'] && $oldApp['icon_path'] === $row['icon_path'], 'Older apps must preserve icons');
        assertShippingIcon((float)$oldApp['cost'] === 25.0 && (float)$oldApp['free_above'] === 399.99 && (float)$oldApp['return_cost'] === 12.0, 'Price changed');
    }
    foreach ([['icon_key'=>'shipping:../unknown'], ['icon_key'=>'unknown:missing'], ['icon_background'=>'red'], ['icon_base64'=>base64_encode('<svg/>')]] as $bad) {
        try {
            saveShippingMethod($db, $bad, $id);
            throw new RuntimeException('Invalid icon accepted');
        } catch (InvalidArgumentException $expected) {
            assertShippingIcon(is_file($path) && !$db->inTransaction(), 'Failed write removed previous icon');
        }
    }
    $classic = categoryIconPage('', '', 1)['items'][0];
    $updated = saveShippingMethod($db, ['icon_key'=>$classic['key']], $id);
    assertShippingIcon($updated['icon_key'] === $classic['key'] && !is_file($path), 'Category icon or cleanup');
    $cleared = saveShippingMethod($db, ['icon_remove'=>true], $id);
    assertShippingIcon(!$cleared['icon_path'] && !$cleared['icon_key'] && shippingRow($cleared, $config)['icon_url'] === null, 'Removing a custom icon restores the default truck');
    $upload = base64_encode(file_get_contents(dirname(__DIR__) . '/shipping-icons/cargus-locker.png'));
    $updated = saveShippingMethod($db, ['icon_base64'=>$upload], $id);
    assertShippingIcon(str_ends_with($updated['icon_path'], '.png'), 'Custom PNG');
} finally {
    if ($id) deleteShippingMethod($db, $id);
}
assertShippingIcon(!is_file(dirname(__DIR__) . '/' . $updated['icon_path']), 'Deleted shipping method left an orphan file');
echo "Shipping methods: {$page['total']} icons, both backgrounds, upload, update, rollback and cleanup OK\n";
