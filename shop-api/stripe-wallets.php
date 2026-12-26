<?php
declare(strict_types=1);

// The API route selects the wallet. Never infer it from untrusted checkout data.
// Keep Google's existing receipt tokens and idempotency keys valid during upgrades.
const STRIPE_CARD_WALLETS = [
    'google_pay' => ['name' => 'Google Pay', 'prefix' => 'gp_', 'key' => 'cubis-gpay-'],
    'apple_pay' => ['name' => 'Apple Pay', 'prefix' => 'ap_', 'key' => 'cubis-applepay-'],
];

function stripeWalletConfigured(array $config): bool {
    return stripeIsConfigured($config)
        && preg_match('/^pk_' . stripeMode($config) . '_[a-zA-Z0-9]+$/D', trim((string)($config['stripe_publishable_key'] ?? ''))) === 1
        && trim((string)($config['stripe_webhook_secret'] ?? '')) !== '';
}

function stripeWalletRequireEnabled(array $settings, string $wallet): void {
    if (!isset(STRIPE_CARD_WALLETS[$wallet]) || empty($settings[$wallet . '_enabled']) || empty($settings[$wallet . '_configured'])) {
        throw new InvalidArgumentException('Metoda de plată nu este disponibilă momentan.');
    }
}

function stripeWalletRequest(array $config, string $method, string $path, array $params = [], ?string $key = null): array {
    if (PHP_SAPI === 'cli' && defined('CUBIS_SHOP_LIBRARY_ONLY') && isset($config['stripe_wallet_test_transport'])) {
        return $config['stripe_wallet_test_transport']($method, $path, $params, $key);
    }
    return stripeRequest($config, $method, $path, $params, $key, '2026-12-16.endive');
}

function stripeWalletValidateToken(array $token, string $id, array $config, string $wallet): void {
    $method = $token['payment_method_preview'] ?? [];
    if (($token['id'] ?? '') !== $id || ($token['livemode'] ?? null) !== stripeIsLiveMode($config)
        || !empty($token['payment_intent']) || !empty($token['setup_intent']) || !empty($token['setup_future_usage'])
        || (isset($token['expires_at']) && (int)$token['expires_at'] <= time())
        || ($method['type'] ?? '') !== 'card' || ($method['card']['wallet']['type'] ?? '') !== $wallet) {
        throw new InvalidArgumentException('Confirmarea nu este validă. Deschide din nou ' . STRIPE_CARD_WALLETS[$wallet]['name'] . '.');
    }
}

function stripeWalletValidateIntent(array $intent, array $order, array $config): void {
    $meta = $intent['metadata'] ?? [];
    $wallet = $meta['cubisshop_wallet'] ?? null;
    $amount = stripeMinorAmount((float)$order['total'], 'RON');
    if (($meta['cubisshop_project'] ?? '') !== 'cubisshop' || !is_string($wallet) || !isset(STRIPE_CARD_WALLETS[$wallet])
        || ($meta['cubisshop_order_id'] ?? '') !== $order['id'] || ($intent['livemode'] ?? null) !== stripeIsLiveMode($config)
        || $order['payment_method'] !== 'card' || !empty($order['stripe_checkout_session_id'])
        || !str_starts_with((string)$order['stripe_payment_token'], STRIPE_CARD_WALLETS[$wallet]['prefix'])
        || !preg_match('/^pi_[A-Za-z0-9]+$/D', $intent['id'] ?? '') || $intent['id'] !== $order['stripe_payment_intent_id']
        || ($intent['currency'] ?? '') !== 'ron' || strtoupper((string)$order['currency']) !== 'RON'
        || $amount <= 0 || ($intent['amount'] ?? 0) !== $amount
        || (($intent['status'] ?? '') === 'succeeded' && ($intent['amount_received'] ?? 0) !== $amount)) {
        throw new InvalidArgumentException('Plata din portofelul digital nu corespunde comenzii.');
    }
}

function stripeWalletApplyIntent(PDO $db, array $config, array $intent): ?array {
    $orderId = (string)($intent['metadata']['cubisshop_order_id'] ?? '');
    if ($orderId === '' || !in_array($intent['status'] ?? '', ['succeeded', 'canceled'], true)) return null;
    // The intent, amount and order binding are checked under the order lock.
    $paid = $intent['status'] === 'succeeded';
    $order = stripeApplyOrderPayment($db, $config, $orderId, '', $paid ? 'paid' : 'unpaid', $intent['id'], $intent);
    if (!$paid && $order && $order['payment_status'] === 'pending') {
        stripeDiscardUnpaidCheckout($db, $orderId, 'Tentativă de plată prin portofel digital anulată de Stripe.');
    }
    return $order;
}

function stripeWalletFindOrder(PDO $db, string $wallet, string $reference): ?array {
    if (!isset(STRIPE_CARD_WALLETS[$wallet]) || !preg_match('/^[a-f0-9]{64}$/D', $reference)) throw new InvalidArgumentException('Referință de plată invalidă.');
    $stmt = $db->prepare('SELECT * FROM shop_orders WHERE stripe_payment_token = ? AND stripe_checkout_session_id IS NULL AND payment_method = "card" LIMIT 1');
    $stmt->execute([STRIPE_CARD_WALLETS[$wallet]['prefix'] . hash('sha256', $reference)]);
    return $stmt->fetch() ?: null;
}

function stripeWalletResult(PDO $db, array $config, array $order, array $intent, bool $checkout): array {
    stripeWalletValidateIntent($intent, $order, $config);
    $wallet = STRIPE_CARD_WALLETS[$intent['metadata']['cubisshop_wallet']];
    // A decline is final only once Stripe confirms cancellation. Don't discard
    // an order on a network timeout, during 3DS or while a charge is processing.
    if ($intent['status'] === 'requires_payment_method' && !empty($intent['last_payment_error'])) {
        $intent = stripeWalletRequest($config, 'POST', 'payment_intents/' . $intent['id'] . '/cancel', [], $wallet['key'] . 'cancel-' . $order['id']);
        stripeWalletValidateIntent($intent, $order, $config);
    }
    if ($intent['status'] === 'requires_action' && $checkout) {
        return ['payment_status' => 'requires_action', 'client_secret' => $intent['client_secret']];
    }
    if ($intent['status'] === 'canceled') {
        stripeWalletApplyIntent($db, $config, $intent);
        return ['payment_status' => 'failed'];
    }
    if ($intent['status'] === 'succeeded') {
        $saved = stripeWalletApplyIntent($db, $config, $intent);
        if ($saved && $saved['payment_status'] === 'paid') {
            $result = ['payment_status' => 'paid'];
            if (!$checkout) $result['order'] = stripePublicOrderReceipt($db, $config, $saved);
            return $result;
        }
    }
    return ['payment_status' => 'pending'];
}

function stripeWalletStatus(PDO $db, array $config, string $wallet, string $reference): array {
    // Payments in flight can finish after the shop has disabled new ones.
    $order = stripeWalletFindOrder($db, $wallet, $reference);
    if (!$order) return ['payment_status' => 'unknown'];
    $intent = stripeWalletRequest($config, 'GET', 'payment_intents/' . rawurlencode($order['stripe_payment_intent_id']));
    return stripeWalletResult($db, $config, $order, $intent, false);
}

function createStripeWalletOrder(PDO $db, array $config, string $wallet, array $body): array {
    stripeWalletRequireEnabled(paymentSettings($db, $config), $wallet);
    if (($body['payment_method'] ?? '') !== $wallet) throw new InvalidArgumentException('Metoda de plată nu corespunde.');
    $name = STRIPE_CARD_WALLETS[$wallet]['name'];
    $key = STRIPE_CARD_WALLETS[$wallet]['key'];
    $tokenId = (string)($body['confirmation_token'] ?? '');
    $amount = $body['amount_minor'] ?? null;
    if (!is_int($amount) || $amount <= 0 || $amount > 99999999 || !preg_match('/^ctoken_[A-Za-z0-9]{8,128}$/D', $tokenId)) {
        throw new InvalidArgumentException("Date $name invalide.");
    }
    // A retry of the same single-use token must never create a second order.
    // The browser knows the receipt reference even if the HTTP response is lost.
    $reference = hash('sha256', $tokenId);
    $lock = $db->prepare('SELECT GET_LOCK(?, 0)');
    $lock->execute([$reference]);
    if ((int)$lock->fetchColumn() !== 1) return ['payment_status' => 'pending'];
    try {
        $existing = stripeWalletFindOrder($db, $wallet, $reference);
        if ($existing) {
            $intent = stripeWalletRequest($config, 'GET', 'payment_intents/' . rawurlencode($existing['stripe_payment_intent_id']));
            return stripeWalletResult($db, $config, $existing, $intent, true);
        }
        try {
            $token = stripeWalletRequest($config, 'GET', 'confirmation_tokens/' . $tokenId);
        } catch (RuntimeException $error) {
            throw new InvalidArgumentException("Nu am putut verifica $name. Încearcă din nou sau alege altă metodă.");
        }
        stripeWalletValidateToken($token, $tokenId, $config, $wallet);
        $order = createPublicOrder($db, $body, $config, $amount);
        $id = (string)$order['id'];
        try {
            $intent = stripeWalletRequest($config, 'POST', 'payment_intents', [
                'amount' => stripeMinorAmount((float)$order['total'], 'RON'),
                'currency' => 'ron', 'allowed_payment_method_types' => ['card'],
                'description' => 'Cubis Shop · ' . $order['order_number'],
                'metadata' => ['cubisshop_project' => 'cubisshop', 'cubisshop_order_id' => $id,
                    'cubisshop_order_number' => $order['order_number'], 'cubisshop_wallet' => $wallet],
            ], $key . 'create-' . $id);
            $order['stripe_payment_intent_id'] = $intent['id'];
            $order['stripe_payment_token'] = STRIPE_CARD_WALLETS[$wallet]['prefix'] . hash('sha256', $reference);
            stripeWalletValidateIntent($intent, $order, $config);
            $bind = $db->prepare('UPDATE shop_orders SET stripe_payment_intent_id = ?, stripe_payment_token = ? WHERE id = ? AND payment_status = "pending" AND stripe_payment_intent_id IS NULL');
            $bind->execute([$intent['id'], $order['stripe_payment_token'], $id]);
            if ($bind->rowCount() !== 1) throw new RuntimeException('Nu am asociat plata cu această comandă.');
        } catch (Throwable $error) {
            // No payment method has been attached or confirmed at this point.
            stripeDiscardUnpaidCheckout($db, $id, "Inițializare $name nereușită.");
            throw new InvalidArgumentException("Nu am putut inițializa $name. Încearcă din nou sau alege altă metodă.");
        }
        $path = 'payment_intents/' . $intent['id'];
        try {
            $intent = stripeWalletRequest($config, 'POST', $path . '/confirm', [
                'confirmation_token' => $tokenId, 'use_stripe_sdk' => 'true',
                'return_url' => stripeCheckoutReturnBase($config, $body) . '/plata-finalizata?metoda=' . $wallet . '#' . $reference,
            ], $key . 'confirm-' . $id);
        } catch (RuntimeException $error) {
            $intent = stripeWalletRequest($config, 'GET', $path);
        }
        return stripeWalletResult($db, $config, $order, $intent, true);
    } finally {
        $db->prepare('SELECT RELEASE_LOCK(?)')->execute([$reference]);
    }
}
