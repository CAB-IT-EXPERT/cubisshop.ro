<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli' || !defined('CUBIS_SHOP_LIBRARY_ONLY') || !getenv('CUBIS_TEST_DB_DIR') ||
    realpath($db->query('SELECT @@datadir')->fetchColumn()) !== realpath(getenv('CUBIS_TEST_DB_DIR'))) exit(1);
require_once dirname(__DIR__) . '/automation-keys.php';

$db->exec("CREATE TABLE app_users (
    id CHAR(36) PRIMARY KEY, username VARCHAR(80), display_name VARCHAR(80), role VARCHAR(16),
    is_active TINYINT DEFAULT 1, platform_access VARCHAR(16) DEFAULT 'both', created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP, password_hash VARCHAR(255), support_chat_access TINYINT, client_panel_access TINYINT,
    client_edit_access TINYINT, service_sheet_access TINYINT, client_financial_access TINYINT)");
$db->exec('CREATE TABLE app_sessions (id CHAR(36) PRIMARY KEY, user_id CHAR(36), platform VARCHAR(16), token_hash CHAR(64), expires_at DATETIME)');
foreach (['owner'=>'admin', 'other'=>'admin', 'mobileAdmin'=>'admin', 'staff'=>'user'] as $name=>$role) {
    $db->prepare('INSERT INTO app_users (id,username,display_name,role) VALUES (?,?,?,?)')->execute([$name,$name,$name,$role]);
    $token = hash('sha256',getenv('CUBIS_TEST_PASSWORD').$name);
    $db->prepare("INSERT INTO app_sessions VALUES (UUID(),?,'desktop',?,NOW()+INTERVAL 1 DAY)")->execute([$name,hash('sha256',$token)]);
}
foreach (['QA-CASH'=>['cash_on_delivery','pending','new'], 'QA-CARD'=>['card','paid','processing'],
    'QA-WAIT'=>['card','pending','new'], 'QA-DONE'=>['card','paid','shipped']] as $id=>[$pay,$payment,$state]) {
    $db->prepare("INSERT INTO shop_orders (id,order_number,payment_method,payment_status,status,customer_name,customer_phone,address,city,shipping_method_name,subtotal,total)
        VALUES (?,?,?,?,?,'Private name','Private phone','Private address','Local','Curier',100,125)")->execute([$id,$id,$pay,$payment,$state]);
    $db->prepare("INSERT INTO shop_order_items (id,order_id,product_name,product_sku,quantity,unit_price,line_total)
        VALUES (UUID(),?,'Husă test','TEST-1',2,50,100)")->execute([$id]);
}
foreach (CUBIS_AUTOMATION_DATA as $op => $_) automationReadData($db,$op,[]);
$expired = automationManageKeys($db,['id'=>'owner','role'=>'admin'],['intent'=>'create','name'=>'Expirată','grants'=>['packingList']]);
$db->prepare("UPDATE shop_automation_keys SET expires_at=UTC_TIMESTAMP()-INTERVAL 1 SECOND, token_hash=? WHERE id=?")
    ->execute([hash('sha256','cubis_'.hash('sha256', getenv('CUBIS_TEST_PASSWORD').'expired')), $expired['id']]);
echo "PASS API database views and isolated users\n";
