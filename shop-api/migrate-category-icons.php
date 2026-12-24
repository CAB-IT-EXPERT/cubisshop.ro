<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once __DIR__ . '/api.php';
require_once __DIR__ . '/migration-service.php';

if (!in_array('--apply', $argv, true)) {
    echo "Plan 2026122405: adaugă icon_key, icon_path, icon_motion, icon_color, home_image_source și menu_icon_source în shop_categories, fără modificarea fotografiilor. Nu s-a deschis conexiunea.\n";
    exit;
}
if (!in_array('--confirm=cabitro_cubisshop.ro', $argv, true)) throw new RuntimeException('Confirmă baza țintă.');
$config = shopConfig();
if ($config['db_name'] !== 'cabitro_cubisshop.ro') throw new RuntimeException('Bază incorectă.');
$db = new PDO(
    'mysql:host=' . $config['db_host'] . ';port=' . (int)$config['db_port'] . ';dbname=' . $config['db_name'] . ';charset=utf8mb4',
    $config['db_user'], $config['db_pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
);
cubisAssertMigrationTarget($db);
if ((int)$db->query("SELECT GET_LOCK('cubisshop-schema-migration', 15)")->fetchColumn() !== 1)
    throw new RuntimeException('Altă migrare este în curs.');
try {
    $version = (int)$db->query("SELECT meta_value FROM shop_schema_meta WHERE meta_key='schema_version'")->fetchColumn();
    if ($version < 2026122402) throw new RuntimeException('Este necesară mai întâi versiunea 2026122402.');
    ensureCategoryIconsSchema($db);
    if ($version < 2026122405) {
        $db->exec("UPDATE shop_schema_meta SET meta_value='2026122405' WHERE meta_key='schema_version'");
    }
    echo "Câmpurile pentru iconițele categoriilor sunt disponibile.\n";
} finally {
    $db->query("SELECT RELEASE_LOCK('cubisshop-schema-migration')");
}
