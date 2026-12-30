<?php
declare(strict_types=1);
// Run once per wallet inside the disposable MariaDB harness with network functions disabled.
if (PHP_SAPI !== 'cli' || !defined('CUBIS_SHOP_LIBRARY_ONLY') || function_exists('curl_exec')) exit;

$otherWallet = $wallet === 'apple_pay' ? 'google_pay' : 'apple_pay';
$enabledKey = $wallet . '_enabled';
$walletConfig = array_replace($config, [
    'stripe_publishable_key' => 'pk_test_fixture', 'stripe_webhook_secret' => 'whsec_local',
    'email_enabled' => false, 'admin_email_enabled' => false, 'website_base_url' => 'https://cubisshop.ro',
]);
$walletBody = [
    'payment_method' => $wallet, 'accept_terms' => true, 'customer_name' => 'Local Wallet',
    'customer_phone' => '0700000000', 'customer_email' => 'wallet@example.invalid', 'city' => 'Test',
    'county' => 'Test', 'address' => 'Test 1', 'shipping_method_id' => $shippingId,
    'items' => [$cart(null)], 'amount_minor' => 3998, 'confirmation_token' => 'ctoken_' . $testPrefix . '001',
];
$walletReject = static function (callable $call, string $reason): void {
    try { $call(); } catch (InvalidArgumentException $expected) { return; }
    throw new RuntimeException('Wallet must reject ' . $reason);
};
$walletDefaults = paymentSettings($db, $walletConfig);
verifyFlow(!$walletDefaults[$enabledKey] && $walletDefaults[$wallet . '_configured'], 'Wallet must default to off');
$walletReject(fn() => createStripeWalletOrder($db, $walletConfig, $wallet, $walletBody), 'disabled method');
$walletReject(fn() => savePaymentSettings($db, [$enabledKey=>true, 'card_enabled'=>false, 'cash_on_delivery_enabled'=>false], $walletConfig), 'wallet as only method');
$walletReject(fn() => savePaymentSettings($db, [$enabledKey=>true], $config), 'missing key');
$walletEnabled = [$enabledKey=>true, 'card_enabled'=>false, 'cash_on_delivery_enabled'=>true];
verifyFlow(savePaymentSettings($db, $walletEnabled, $walletConfig)[$enabledKey], 'Enable wallet');
verifyFlow(savePaymentSettings($db, ['card_enabled'=>false], $walletConfig)[$enabledKey], 'Preserve wallet on legacy saves');
$walletReject(fn() => createPublicOrder($db, $walletBody, $walletConfig), 'wallet in regular checkout');
$walletReject(fn() => createPublicOrder($db, ['payment_method'=>'card'] + $walletBody, $walletConfig), 'disabled card via regular checkout');
$walletReject(fn() => savePaymentSettings($db, [$enabledKey=>'false'], $walletConfig), 'non-boolean switch');
$both = savePaymentSettings($db, [$otherWallet . '_enabled'=>true], $walletConfig);
verifyFlow($both['apple_pay_enabled'] && $both['google_pay_enabled'], 'Updating a single switch preserves the other one');
$walletReject(fn() => createStripeWalletOrder($db, $walletConfig, $otherWallet, $walletBody), 'wrong route');
$single = savePaymentSettings($db, [$otherWallet . '_enabled'=>false], $walletConfig);
verifyFlow($single[$enabledKey] && !$single[$otherWallet . '_enabled'], 'Independent wallet switches');
$orderKeys = ['cash_on_delivery', $otherWallet, $wallet, 'card'];
$options = savePaymentSettings($db, ['method_order'=>$orderKeys, 'first_order_method'=>$wallet] + $walletEnabled, $walletConfig);
verifyFlow($options['method_order'] === $orderKeys && $options['first_order_method'] === $wallet, 'Custom order and preferred method are independent');
foreach ([[], [$wallet], [$wallet, $wallet, 'card', 'cash_on_delivery'], [$wallet, 'fake', 'card', 'cash_on_delivery'], 'invalid', [[],2]] as $badOrder) {
    $walletReject(fn() => savePaymentSettings($db, ['method_order'=>$badOrder], $walletConfig), 'invalid order');
}
foreach ([$otherWallet, 'card', 'unknown', null, []] as $disabled) {
    $walletReject(fn() => savePaymentSettings($db, ['first_order_method'=>$disabled], $walletConfig), 'invalid or inactive default');
}
$legacy = savePaymentSettings($db, ['cash_on_delivery_enabled'=>true], $walletConfig);
verifyFlow($legacy['method_order'] === $orderKeys && $legacy['first_order_method'] === $wallet, 'Legacy saves preserve payment preferences');
$fallback = savePaymentSettings($db, [$enabledKey=>false], $walletConfig);
verifyFlow($fallback['first_order_method'] === 'cash_on_delivery', 'No disabled defaults');
savePaymentSettings($db, $options, $walletConfig);
echo "PASS $wallet defaults, fallback, save and legacy clients\n";

$walletMode = 'succeeded';
$intent = null;
$creates = 0;
$walletConfig['stripe_wallet_test_transport'] = static function ($method, $path, $params, $key) use (&$intent, &$walletMode, &$creates, $wallet, $otherWallet, $testPrefix) {
    if (str_starts_with($path, 'confirmation_tokens/')) {
        return ['id'=>basename($path), 'livemode'=>false, 'expires_at'=>time()+60,
            'payment_method_preview'=>['type'=>'card','card'=>['wallet'=>['type'=>$walletMode === 'wrong' ? $otherWallet : $wallet]]]];
    }
    if ($method === 'GET') return $intent;
    verifyFlow(str_starts_with($key, STRIPE_CARD_WALLETS[$wallet]['key']), 'Idempotent POST required');
    if ($path === 'payment_intents') {
        ++$creates;
        verifyFlow($params['metadata']['cubisshop_wallet'] === $wallet, 'Wallet-specific intent');
        verifyFlow($params['amount'] === 3998 && $params['currency'] === 'ron', 'Recalculated delivery and product price');
        return $intent = $params + ['id'=>'pi_' . $testPrefix . $creates, 'livemode'=>false,'status'=>'requires_payment_method'];
    }
    if (str_ends_with($path, '/cancel')) {
        $intent['status'] = 'canceled';
        return $intent;
    }
    verifyFlow(str_ends_with($path,'/confirm') && str_starts_with($params['confirmation_token'], 'ctoken_'), 'Confirmation token required');
    verifyFlow(str_contains($params['return_url'], '?metoda=' . $wallet . '#'), 'Correct return route');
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
$walletReject(fn() => createStripeWalletOrder($db, $walletConfig, $wallet, $walletBody), 'other wallet');
$walletMode = 'requires_payment_method';
$walletReject(fn() => createStripeWalletOrder($db, $walletConfig, $wallet, ['amount_minor'=>3997] + $walletBody), 'wrong total by one ban');
verifyFlow($creates === 0 && $walletCount() === $before, 'No order on validation errors');
verifyFlow(createStripeWalletOrder($db, $walletConfig, $wallet, $walletBody)['payment_status'] === 'failed' && $walletCount() === $before, 'Decline leaves no order');
$walletMode = 'processing';
$pending = createStripeWalletOrder($db, $walletConfig, $wallet, ['confirmation_token'=>'ctoken_' . $testPrefix . '002'] + $walletBody);
verifyFlow($pending['payment_status'] === 'pending' && $walletCount() === $before + 1, 'Timeout keeps uncertain payment');
$walletMode = 'requires_action';
$walletBody['confirmation_token'] = 'ctoken_' . $testPrefix . '003';
$ref = hash('sha256', $walletBody['confirmation_token']);
$sca = createStripeWalletOrder($db, $walletConfig, $wallet, $walletBody);
verifyFlow($sca['payment_status'] === 'requires_action' && $sca['client_secret'] === 'fixture', '3DS');
$stored = stripeWalletFindOrder($db, $wallet, $ref);
verifyFlow($stored['payment_status'] === 'pending' && $stored['payment_method'] === 'card', '3DS cannot mark paid');
verifyFlow($walletCount() === $before + 2 && $creates === 3, 'Expected exactly two remaining orders');
$intent['status'] = 'succeeded';
$intent['amount_received'] = 3998;
verifyFlow(stripeWalletStatus($db, $walletConfig, $otherWallet, $ref) === ['payment_status'=>'unknown'], 'No cross-wallet status');
$wrongMeta = ['cubisshop_wallet'=>$otherWallet] + $intent['metadata'];
$walletReject(fn() => stripeWalletApplyIntent($db, $walletConfig, ['metadata'=>$wrongMeta]+$intent), 'cross-wallet webhook');
foreach (['livemode'=>true, 'currency'=>'eur', 'amount_received'=>3997, 'amount'=>3999, 'id'=>'pi_foreign'] as $name=>$wrong) {
    $walletReject(fn() => stripeWalletApplyIntent($db, $walletConfig, [$name=>$wrong]+$intent), $name);
}
$event = json_encode(['id'=>'evt_local_' . $wallet, 'livemode'=>false, 'type'=>'payment_intent.succeeded', 'data'=>['object'=>$intent]]);
$time = time();
$header = 't='.$time.',v1='.hash_hmac('sha256', $time.'.'.$event, $walletConfig['stripe_webhook_secret']);
stripeProcessWebhook($db, $walletConfig, $event, $header);
verifyFlow(stripeProcessWebhook($db, $walletConfig, $event, $header)['duplicate'] === true, 'Duplicate webhook');
verifyFlow(createStripeWalletOrder($db, $walletConfig, $wallet, $walletBody)['payment_status'] === 'paid' && $creates === 3, 'Token replay did not create an order');
savePaymentSettings($db, $walletDefaults, $walletConfig);
$receipt = stripeWalletStatus($db, $walletConfig, $wallet, $ref);
verifyFlow($receipt['order']['paymentLabel'] === STRIPE_CARD_WALLETS[$wallet]['name'], 'Receipt keeps wallet title');
verifyFlow(customerLastPaymentMethod($db, $walletBody['customer_email']) === $wallet, 'Remember actual wallet for returning customer');
verifyFlow(customerLastPaymentMethod($db, 'no-orders@example.invalid') === null, 'New customer uses preferred method');
verifyFlow($receipt['payment_status'] === 'paid' && $receipt['order']['orderNumber'] === $stored['order_number'] && !isset($receipt['client_secret']), 'Receipt after deactivation');
$history = $db->prepare('SELECT COUNT(*) FROM shop_order_status_history WHERE order_id = ?');
$history->execute([$stored['id']]);
verifyFlow((int)$history->fetchColumn() === 2, 'Only one paid transition');
verifyFlow(stripeWalletStatus($db, $walletConfig, $wallet, str_repeat('a',64)) === ['payment_status'=>'unknown'], 'No receipt disclosure');
echo "PASS $wallet validation, decline, interrupted response, 3DS, signed webhook, replay and receipt\n";
