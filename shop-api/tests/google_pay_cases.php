<?php
declare(strict_types=1);
// Included only by the disposable MariaDB checkout harness with all network functions disabled.
if (PHP_SAPI !== 'cli' || !defined('CUBIS_SHOP_LIBRARY_ONLY') || function_exists('curl_exec')) exit;

$walletConfig = array_replace($config, [
    'stripe_publishable_key' => 'pk_test_fixture', 'stripe_webhook_secret' => 'whsec_local',
    'email_enabled' => false, 'admin_email_enabled' => false, 'website_base_url' => 'https://cubisshop.ro',
]);
$walletBody = [
    'payment_method' => 'google_pay', 'accept_terms' => true, 'customer_name' => 'Local Wallet',
    'customer_phone' => '0700000000', 'customer_email' => 'wallet@example.invalid', 'city' => 'Test',
    'county' => 'Test', 'address' => 'Test 1', 'shipping_method_id' => $shippingId,
    'items' => [$cart(null)], 'amount_minor' => 3998, 'confirmation_token' => 'ctoken_fixture001',
];
$walletReject = static function (callable $call, string $reason): void {
    try { $call(); } catch (InvalidArgumentException $expected) { return; }
    throw new RuntimeException('Google Pay must reject ' . $reason);
};
$walletDefaults = paymentSettings($db, $walletConfig);
verifyFlow(!$walletDefaults['google_pay_enabled'] && $walletDefaults['google_pay_configured'], 'Google Pay must default to off');
$walletReject(fn() => createGooglePayOrder($db, $walletConfig, $walletBody), 'disabled method');
$walletReject(fn() => savePaymentSettings($db, ['google_pay_enabled'=>true, 'card_enabled'=>false, 'cash_on_delivery_enabled'=>false], $walletConfig), 'wallet as only method');
$walletReject(fn() => savePaymentSettings($db, ['google_pay_enabled'=>true], $config), 'missing key');
$walletEnabled = ['google_pay_enabled'=>true, 'card_enabled'=>false, 'cash_on_delivery_enabled'=>true];
verifyFlow(savePaymentSettings($db, $walletEnabled, $walletConfig)['google_pay_enabled'], 'Enable wallet');
verifyFlow(savePaymentSettings($db, ['card_enabled'=>false], $walletConfig)['google_pay_enabled'], 'Preserve wallet on legacy saves');
$walletReject(fn() => createPublicOrder($db, $walletBody, $walletConfig), 'wallet in regular checkout');
$walletReject(fn() => createPublicOrder($db, ['payment_method'=>'card'] + $walletBody, $walletConfig), 'disabled card via regular checkout');
echo "PASS Google Pay defaults, fallback, save and legacy clients\n";

$walletMode = 'succeeded';
$intent = null;
$creates = 0;
$walletConfig['google_pay_test_transport'] = static function ($method, $path, $params, $key) use (&$intent, &$walletMode, &$creates) {
    if (str_starts_with($path, 'confirmation_tokens/')) {
        return ['id'=>basename($path), 'livemode'=>false, 'expires_at'=>time()+60,
            'payment_method_preview'=>['type'=>'card','card'=>['wallet'=>['type'=>$walletMode === 'wrong' ? 'apple_pay' : 'google_pay']]]];
    }
    if ($method === 'GET') return $intent;
    verifyFlow(!empty($key), 'Idempotent POST required');
    if ($path === 'payment_intents') {
        ++$creates;
        verifyFlow($params['amount'] === 3998 && $params['currency'] === 'ron', 'Recalculated delivery and product price');
        return $intent = $params + ['id'=>'pi_fixture'.$creates, 'livemode'=>false,'status'=>'requires_payment_method'];
    }
    if (str_ends_with($path, '/cancel')) {
        $intent['status'] = 'canceled';
        return $intent;
    }
    verifyFlow(str_ends_with($path,'/confirm') && str_starts_with($params['confirmation_token'], 'ctoken_'), 'Confirmation token required');
    $intent['status'] = $walletMode;
    if ($walletMode === 'requires_action') $intent['client_secret'] = 'fixture';
    if ($walletMode === 'succeeded') $intent['amount_received'] = $intent['amount'];
    if ($walletMode === 'requires_payment_method') $intent['last_payment_error'] = ['code'=>'card_declined'];
    if ($walletMode === 'processing') throw new RuntimeException('Simulated network interruption');
    return $intent;
};
$walletCount = static fn() => (int)$db->query('SELECT COUNT(*) FROM shop_orders')->fetchColumn();
$before = $walletCount();
$walletMode = 'wrong';
$walletReject(fn() => createGooglePayOrder($db, $walletConfig, $walletBody), 'other wallet');
$walletMode = 'requires_payment_method';
$walletReject(fn() => createGooglePayOrder($db, $walletConfig, ['amount_minor'=>3997] + $walletBody), 'wrong total by one ban');
verifyFlow($creates === 0 && $walletCount() === $before, 'No order on validation errors');
verifyFlow(createGooglePayOrder($db, $walletConfig, $walletBody)['payment_status'] === 'failed' && $walletCount() === $before, 'Decline leaves no order');
$walletMode = 'processing';
$pending = createGooglePayOrder($db, $walletConfig, ['confirmation_token'=>'ctoken_fixture002'] + $walletBody);
verifyFlow($pending['payment_status'] === 'pending' && $walletCount() === $before + 1, 'Timeout keeps uncertain payment');
$walletMode = 'requires_action';
$walletBody['confirmation_token'] = 'ctoken_fixture003';
$ref = hash('sha256', $walletBody['confirmation_token']);
$sca = createGooglePayOrder($db, $walletConfig, $walletBody);
verifyFlow($sca['payment_status'] === 'requires_action' && $sca['client_secret'] === 'fixture', '3DS');
$stored = googlePayFindOrder($db, $ref);
verifyFlow($stored['payment_status'] === 'pending' && $stored['payment_method'] === 'card', '3DS cannot mark paid');
verifyFlow($walletCount() === $before + 2 && $creates === 3, 'Expected exactly two remaining orders');
$intent['status'] = 'succeeded';
$intent['amount_received'] = 3998;
foreach (['livemode'=>true, 'currency'=>'eur', 'amount_received'=>3997, 'amount'=>3999, 'id'=>'pi_foreign'] as $name=>$wrong) {
    $walletReject(fn() => googlePayApplyIntent($db, $walletConfig, [$name=>$wrong]+$intent), $name);
}
$event = json_encode(['id'=>'evt_local_wallet', 'livemode'=>false, 'type'=>'payment_intent.succeeded', 'data'=>['object'=>$intent]]);
$time = time();
$header = 't='.$time.',v1='.hash_hmac('sha256', $time.'.'.$event, $walletConfig['stripe_webhook_secret']);
stripeProcessWebhook($db, $walletConfig, $event, $header);
verifyFlow(stripeProcessWebhook($db, $walletConfig, $event, $header)['duplicate'] === true, 'Duplicate webhook');
verifyFlow(createGooglePayOrder($db, $walletConfig, $walletBody)['payment_status'] === 'paid' && $creates === 3, 'Token replay did not create an order');
savePaymentSettings($db, $walletDefaults, $walletConfig);
$receipt = googlePayStatus($db, $walletConfig, $ref);
verifyFlow($receipt['payment_status'] === 'paid' && $receipt['order']['orderNumber'] === $stored['order_number'] && !isset($receipt['client_secret']), 'Receipt after deactivation');
$history = $db->prepare('SELECT COUNT(*) FROM shop_order_status_history WHERE order_id = ?');
$history->execute([$stored['id']]);
verifyFlow((int)$history->fetchColumn() === 2, 'Only one paid transition');
verifyFlow(googlePayStatus($db, $walletConfig, str_repeat('a',64)) === ['payment_status'=>'unknown'], 'No receipt disclosure');
echo "PASS Google Pay validation, decline, interrupted response, 3DS, signed webhook, replay and receipt\n";
