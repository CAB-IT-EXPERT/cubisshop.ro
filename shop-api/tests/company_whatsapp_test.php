<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once __DIR__ . '/../api.php';
foreach (['+40 726 285 155','0726285155','0040726285155','726285155'] as $value) {
    if (companyWhatsAppNumber($value) !== '40726285155') throw new RuntimeException('Invalid conversion');
}
foreach (['', ' ', 'abc', '123'] as $value) {
    if (companyWhatsAppNumber($value) !== '') throw new RuntimeException('Invalid phone accepted');
}
$payload = companySettingsPayload(['phone'=>'0726285155','whatsapp_enabled'=>true]);
if (!$payload['whatsapp_enabled'] || companySettingsPayload([])['whatsapp_enabled']) throw new RuntimeException('Invalid switch default');
$port = (int)getenv('CUBIS_TEST_DB_PORT');
if (!$port) exit("Phone checks passed. Set CUBIS_TEST_DB_PORT for the migration test.\n");
$db = new PDO("mysql:host=127.0.0.1;port=$port;charset=utf8mb4",'root','',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$name = 'company_test_' . bin2hex(random_bytes(6));
$db->exec("CREATE DATABASE $name");
try {
    $db->exec("USE $name");
    $db->exec("CREATE TABLE shop_company_settings (id INT PRIMARY KEY,phone VARCHAR(50))");
    $db->exec("INSERT INTO shop_company_settings VALUES (1,'0726285155')");
    ensurePrivacyAndWhatsAppSchema($db);
    ensurePrivacyAndWhatsAppSchema($db);
    $saved = $db->query('SELECT * FROM shop_company_settings')->fetch(PDO::FETCH_ASSOC);
    if ($saved['phone'] !== '0726285155' || (int)$saved['whatsapp_enabled'] !== 0 || privacyInbox($db)) throw new RuntimeException('Migration failed');
    echo "WhatsApp phone checks and repeat migration OK\n";
} finally { $db->exec("DROP DATABASE $name"); }
