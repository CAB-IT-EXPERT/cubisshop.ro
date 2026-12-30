<?php
declare(strict_types=1);
// Uses only the disposable MariaDB checkout harness and its offline transports.
if (PHP_SAPI !== 'cli' || !defined('CUBIS_SHOP_LIBRARY_ONLY') || function_exists('curl_exec')) exit;

// Exercise a real upgrade and retry on the isolated checkout database.
$db->exec("CREATE TABLE shop_schema_meta (meta_key VARCHAR(80) PRIMARY KEY, meta_value VARCHAR(120))");
$db->exec("INSERT INTO shop_schema_meta VALUES ('schema_version','2026122602')");
$beforeUpgrade = $walletCount();
$db->exec('ALTER TABLE shop_shipping_methods DROP COLUMN payment_rules');
$db->exec('ALTER TABLE shop_orders DROP COLUMN payment_method_label');
$db->exec('ALTER TABLE shop_categories DROP COLUMN icon_motion_trigger, DROP COLUMN icon_motion_target');
$db->exec('DROP TABLE shop_mega_menu_settings');
$db->exec('ALTER TABLE shop_automation_keys DROP COLUMN token_encrypted');
$migration = file_get_contents(dirname(__DIR__) . '/migrations/20261230_shipping_payments.sql')
    . "\n" . file_get_contents(dirname(__DIR__) . '/migrations/20261230_automation_keys.sql')
    . "\n" . file_get_contents(dirname(__DIR__) . '/migrations/20261230_automation_private_keys.sql');
foreach ([1, 2] as $attempt) {
    foreach (preg_split('/;\s*(?:\R|$)/', $migration) as $sql) if (trim($sql) !== '') $db->exec($sql);
    ensureShopSchemaIsCurrent($db);
    verifyFlow($walletCount() === $beforeUpgrade && megaMenuSettings($db)['desktop_px'] === 14, 'Additive migration preserves order history');
}
echo "PASS Migration from 2026122602 and safe replay\n";

$settings = savePaymentSettings($db, [
    'card_enabled'=>true, 'cash_on_delivery_enabled'=>true, 'google_pay_enabled'=>true, 'apple_pay_enabled'=>true,
    'cash_on_delivery_label'=>'Numerar la curier', 'card_label'=>'Prin Stripe',
], $walletConfig);
$pickup = saveShippingMethod($db, ['name'=>'Ridicare de la sediu', 'cost'=>0], null, $walletConfig);
$pickupId = $pickup['id'];
$options = shippingRow($pickup, $config, $settings);
$standard = 'Plată la ridicarea din sediu (Numerar / Card)';
verifyFlow(shippingPaymentOptions(['name'=>'Ridicare din sediu'], $settings)['cash_on_delivery'] === $standard, 'Current pickup method name');
verifyFlow($options['is_pickup'] && $options['payment_options']['cash_on_delivery'] === $standard, 'Default pickup label');
verifyFlow(!isset($options['payment_rules']) && $options['payment_options']['card'] === 'Prin Stripe', 'Only resolved options are public');
verifyFlow(shippingPaymentOptions(['name'=>'Curier'], $settings)['cash_on_delivery'] === 'Numerar la curier', 'Courier retains global name');
$saveRules = static fn($rules) => saveShippingMethod($db, ['payment_rules'=>$rules], $pickupId, $walletConfig);
$blocked = static function (callable $call) {
    try { $call(); } catch (InvalidArgumentException $expected) { return; }
    throw new RuntimeException('Invalid shipping payment combination accepted');
};
foreach ([
    ['disabled'=>['card','cash_on_delivery']], ['disabled'=>['unknown']], ['labels'=>['other'=>'x']],
    ['labels'=>['card'=>str_repeat('a',121)]], ['labels'=>['card'=>"A\nB"]],
    ['order'=>['card','card','apple_pay','google_pay']], ['default'=>'card','disabled'=>['card']],
] as $badRules) $blocked(fn()=>$saveRules($badRules));
$label = 'Achit la sediu & ridic <personal>';
$rules = [
    'disabled'=>['card','apple_pay'],
    'labels'=>['cash_on_delivery'=>$label, 'google_pay'=>'Google Pay la sediu'],
    'order'=>['google_pay','apple_pay','cash_on_delivery','card'], 'default'=>'cash_on_delivery',
];
$saveRules($rules);
$saved = saveShippingMethod($db, ['eta_label'=>'Azi'], $pickupId, $walletConfig);
$public = shippingRow($saved, $config, $settings);
verifyFlow($public['payment_default'] === 'cash_on_delivery' && $public['payment_order'] === ['google_pay','cash_on_delivery']
    && $public['payment_options']['google_pay'] === 'Google Pay la sediu', 'Legacy app edit preserves order, names, flags and default');
$blocked(fn()=>savePaymentSettings($db, ['card_enabled'=>true, 'cash_on_delivery_enabled'=>false], $walletConfig));
verifyFlow(paymentSettings($db, $walletConfig)['cash_on_delivery_enabled'], 'Reject global switch which strands a delivery');
$body = ['shipping_method_id'=>$pickupId, 'payment_method_label'=>'Forged', 'payment_method'=>'cash_on_delivery'] + $walletBody;
$before = $walletCount();
$blocked(fn()=>createPublicOrder($db, ['payment_method'=>'card'] + $body, $walletConfig));
$blocked(fn()=>createPublicOrder($db, ['payment_method'=>'apple_pay'] + $body, $walletConfig, 1999));
$blocked(fn()=>createPublicOrder($db, ['payment_method'=>'google_pay'] + $body, $walletConfig));
verifyFlow($walletCount() === $before, 'Rejected methods create no order');
$created = createPublicOrder($db, $body, $walletConfig);
verifyFlow($created['payment_status'] === 'pending' && $created['payment_method'] === 'cash_on_delivery'
    && $created['payment_method_label'] === $label, 'A pickup does not become an online payment');
$saveRules([]);
$another = createPublicOrder($db, $body, $walletConfig);
verifyFlow($another['payment_method_label'] === $standard, 'Reset restores pickup default');
deleteShippingMethod($db, $pickupId);
$past = gtLoadAdminOrderNotification($db, $created['id'], $walletConfig);
verifyFlow(publicTrackingOrder($past)['payment_method_label'] === $label && customerOrderResponse($past)['payment_method_label'] === $label, 'History after deleting shipping method');
$ready = ['status'=>'shipped'] + $past;
verifyFlow(publicTrackingOrder($ready)['is_pickup'] && customerOrderResponse($ready)['status_label'] === 'Pregătită pentru ridicare', 'Pickup timeline and account');
foreach (['new','confirmed','processing','shipped','completed'] as $stage) {
    $mail = gtBuildOrderEmail($past,$walletConfig,$stage);
    verifyFlow(!str_contains($mail['html'],'Predată curierului') && str_contains($mail['html'],'Pregătită pentru ridicare'), 'Pickup timeline in customer emails');
}
foreach ([gtBuildOrderEmail($past,$walletConfig,'new'), gtBuildOrderEmail($past,$walletConfig,'confirmed'),
    gtBuildAdminOrderNotificationEmail($past,$walletConfig,'new_order_confirmed')] as $mail) {
    verifyFlow(str_contains($mail['html'], 'Achit la sediu &amp; ridic &lt;personal&gt;') && !str_contains($mail['html'],'Ramburs la curier'), 'Customer and internal emails use escaped snapshot');
}
echo "PASS Delivery-specific payments, automatic pickup, ordering, defaults, restricted wallets, old clients, history and both emails\n";
