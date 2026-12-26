<?php
declare(strict_types=1);

require_once __DIR__ . '/check-stripe-wallets.php';

function checkResult(bool $condition): void {
    if (!$condition) throw new RuntimeException('Unexpected Stripe operation');
}

$hook = ['id'=>'we_shop', 'livemode'=>true, 'status'=>'enabled', 'url'=>'https://cubisshop.ro/shop-api/api-v2.php?action=stripeWebhook&source=live', 'enabled_events'=>['checkout.session.completed', 'charge.refunded']];
$other = array_replace($hook, ['id'=>'we_other','url'=>'https://example.invalid/']);
$domains = [];
$writes = [];
$mock = static function(string $method, string $path, array $params) use (&$hook, &$domains, &$writes, $other) {
    if ($method === 'POST') $writes[] = $path;
    switch ("$method $path") {
        case 'GET webhook_endpoints': return ['data'=>[$hook, $other], 'has_more'=>false];
        case 'GET webhook_endpoints/we_shop': return $hook;
        case 'POST webhook_endpoints/we_shop':
            checkResult(array_keys($params) === ['enabled_events'] && in_array('charge.refunded', $params['enabled_events'], true));
            return $hook = array_replace($hook, $params);
        case 'GET payment_method_domains': return ['data'=>$domains, 'has_more'=>false];
        case 'POST payment_method_domains':
            checkResult($params === ['domain_name'=>'cubisshop.ro']);
            return $domains[] = $params + ['id'=>'pmd_shop', 'livemode'=>true, 'enabled'=>true, 'apple_pay'=>['status'=>'inactive'], 'google_pay'=>['status'=>'active']];
        case 'POST payment_method_domains/pmd_shop/validate':
            $domains[0]['apple_pay']['status'] = 'active';
            return $domains[0];
        case 'GET payment_method_domains/pmd_shop': return $domains[0];
        default: throw new LogicException('Unexpected request');
    }
};
$before = cubisCheckStripeWallets($mock, false);
checkResult(!$writes && !$before['enabled'] && count($before['webhook_missing']) === 5);
$after = cubisCheckStripeWallets($mock, true);
checkResult(!$after['webhook_missing'] && $after['apple_pay'] === 'active' && $after['google_pay'] === 'active');
checkResult($writes === ['webhook_endpoints/we_shop', 'payment_method_domains', 'payment_method_domains/pmd_shop/validate']);
$writes = [];
checkResult(cubisCheckStripeWallets($mock, true) === $after && !$writes);
$hook['livemode'] = false;
try {
    cubisCheckStripeWallets($mock, true);
    throw new LogicException('Wrong Stripe environment');
} catch (RuntimeException $error) {
    checkResult($error->getMessage() === 'webhook_target' && !$writes);
}
$default = ['id'=>'pmc_cubis','is_default'=>true,'active'=>true,'livemode'=>true,
    'google_pay'=>['available'=>false,'display_preference'=>['preference'=>'off']]];
$configMock = static function(string $method, string $path, array $params) use (&$default, &$writes) {
    if ($path === 'payment_method_configurations' && $method === 'GET') return ['data'=>[$default], 'has_more'=>false];
    checkResult($path === 'payment_method_configurations/pmc_cubis');
    if ($method === 'POST') {
        $writes[] = $path;
        checkResult($params === ['google_pay'=>['display_preference'=>['preference'=>'on']]]);
        $default['google_pay'] = ['available'=>true,'display_preference'=>['preference'=>'on','value'=>'on']];
    }
    return $default;
};
checkResult(!cubisCheckDefaultWalletConfig($configMock, false)['google_pay_available'] && !$writes);
checkResult(cubisCheckDefaultWalletConfig($configMock, true)['google_pay_available']);
checkResult(cubisCheckDefaultWalletConfig($configMock, true)['google_pay_available'] && count($writes) === 1);
echo "PASS read-only, scope, subscriptions, validation, idempotency, environment, Google Pay preference\n";
