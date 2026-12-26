<?php
declare(strict_types=1);

// CLI only. Keep this file outside the document root, beside the release checks.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
umask(0077);
ini_set('display_errors', '0');
ini_set('zend.exception_ignore_args', '1');

function cubisCheckStripeWallets(callable $request, bool $apply): array {
    $host = 'cubisshop.ro';
    $url = 'https://' . $host . '/shop-api/api-v2.php?action=stripeWebhook';
    $required = [
        'checkout.session.completed', 'checkout.session.expired',
        'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed',
        'payment_intent.succeeded', 'payment_intent.canceled',
    ];
    $list = $request('GET', 'webhook_endpoints', ['limit' => 100]);
    $targets = array_values(array_filter($list['data'], static fn($w) =>
        $w['livemode'] && $w['status'] === 'enabled' && in_array($w['url'], [$url, $url . '&source=live'], true)
    ));
    if (count($targets) !== 1 || $list['has_more']) throw new RuntimeException('webhook_target');
    $endpoint = $targets[0];
    $events = $endpoint['enabled_events'];
    $missing = in_array('*', $events, true) ? [] : array_diff($required, $events);
    if ($apply && $missing) {
        // Preserve the endpoint, the signing secret and every previous event subscription.
        $path = 'webhook_endpoints/' . rawurlencode($endpoint['id']);
        $request('POST', $path, ['enabled_events' => array_values(array_unique(array_merge($events, $required)))]);
        $after = $request('GET', $path, []);
        if (!$after['livemode'] || $after['status'] !== 'enabled' || $after['url'] !== $endpoint['url']
            || array_diff($events, $after['enabled_events'])) throw new RuntimeException('webhook_changed');
        $missing = array_diff($required, $after['enabled_events']);
    }
    $domains = $request('GET', 'payment_method_domains', ['limit' => 100]);
    $existing = array_values(array_filter($domains['data'], static fn($d) => $d['domain_name'] === $host && $d['livemode']));
    if ($domains['has_more'] || count($existing) > 1) throw new RuntimeException('domain_target');
    $domain = $existing[0] ?? null;
    if ($apply) {
        if (!$domain) {
            $domain = $request('POST', 'payment_method_domains', ['domain_name' => $host]);
        }
        if (!$domain['livemode'] || $domain['domain_name'] !== $host || !$domain['enabled']) {
            throw new RuntimeException('domain_not_enabled');
        }
        $path = 'payment_method_domains/' . rawurlencode($domain['id']);
        if ($domain['apple_pay']['status'] !== 'active' || $domain['google_pay']['status'] !== 'active') {
            $request('POST', $path . '/validate', []);
        }
        $domain = $request('GET', $path, []);
    }
    return [
        'webhook_missing' => array_values($missing),
        'domain' => $domain['domain_name'] ?? null,
        'enabled' => $domain['enabled'] ?? false,
        'apple_pay' => $domain['apple_pay']['status'] ?? null,
        'google_pay' => $domain['google_pay']['status'] ?? null,
    ];
}

function cubisCheckDefaultWalletConfig(callable $request, bool $enableGooglePay): array {
    $options = $request('GET', 'payment_method_configurations', ['limit'=>100]);
    $defaults = array_values(array_filter($options['data'], static fn($c) =>
        !empty($c['is_default']) && !empty($c['livemode']) && !empty($c['active']) && empty($c['parent'])
    ));
    if (count($defaults) !== 1 || $options['has_more']) throw new RuntimeException('configuration_target');
    $entry = $defaults[0];
    if ($enableGooglePay && !$entry['google_pay']['available']
        && ($entry['google_pay']['display_preference']['preference'] ?? null) === 'off') {
        $path = 'payment_method_configurations/' . rawurlencode($entry['id']);
        $request('POST', $path, ['google_pay' => ['display_preference' => ['preference' => 'on']]]);
        $entry = $request('GET', $path, []);
    }
    return ['default_config' => $entry['active'], 'card_available' => $entry['card']['available'] ?? null,
        'apple_pay_available' => $entry['apple_pay']['available'] ?? null,
        'google_pay_available' => $entry['google_pay']['available'] ?? null,
        'google_pay_preference' => $entry['google_pay']['display_preference']['preference'] ?? null,
        'google_pay_effective' => $entry['google_pay']['display_preference']['value'] ?? null];
}

if (realpath($argv[0]) !== __FILE__) return;
try {
    if (!in_array($argv[1] ?? '', ['--check', '--apply-live'], true)) throw new RuntimeException('usage');
    $root = dirname(__DIR__) . '/cubisshop.ro';
    if (!is_file($root . '/shop-api/api.php')) throw new RuntimeException('private_location_required');
    define('CUBIS_SHOP_LIBRARY_ONLY', true);
    require $root . '/shop-api/api.php';
    $config = shopConfig();
    if (!stripeIsLiveMode($config) || !stripeWalletConfigured($config)) throw new RuntimeException('live_config_required');
    $settings = paymentSettings(shopDb($config), $config);
    if (!$settings['card_enabled'] || (!$settings['google_pay_enabled'] && !$settings['apple_pay_enabled'])) {
        throw new RuntimeException('wallet_not_selected');
    }
    $request = static fn($method, $path, $params) => stripeRequest($config, $method, $path, $params);
    $result = cubisCheckStripeWallets($request, $argv[1] === '--apply-live');
    echo json_encode($result, JSON_UNESCAPED_SLASHES) . PHP_EOL;
    $enableGooglePay = $argv[1] === '--apply-live' && $settings['google_pay_enabled']
        && !$result['webhook_missing'] && $result['enabled'] && $result['google_pay'] === 'active';
    echo json_encode(cubisCheckDefaultWalletConfig($request, $enableGooglePay)) . PHP_EOL;
} catch (Throwable $e) {
    // Stripe exceptions may contain credentials. Never write provider messages or configuration.
    fwrite(STDERR, 'Stripe check stopped at ' . basename($e->getFile()) . ':' . $e->getLine() . PHP_EOL);
    exit(1);
}
