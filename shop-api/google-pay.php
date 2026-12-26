<?php
declare(strict_types=1);

// Google Pay is a Stripe card wallet. Only the server can bind and confirm the
// PaymentIntent, and only after checking the wallet and recalculating the cart.
function googlePayConfigured(array $config): bool {
    return stripeIsConfigured($config)
        && preg_match('/^pk_' . stripeMode($config) . '_[a-zA-Z0-9]+$/D', trim((string)($config['stripe_publishable_key'] ?? ''))) === 1
        && trim((string)($config['stripe_webhook_secret'] ?? '')) !== '';
}

function googlePayStripe(array $config, string $method, string $path, array $params = [], ?string $key = null): array {
    if (PHP_SAPI === 'cli' && defined('CUBIS_SHOP_LIBRARY_ONLY') && isset($config['google_pay_test_transport'])) {
        return $config['google_pay_test_transport']($method, $path, $params, $key);
    }
    return stripeRequest($config, $method, $path, $params, $key, '2026-12-16.endive');
}

function googlePayValidateToken(array $token, string $id, array $config): void {
    $method = $token['payment_method_preview'] ?? [];
    if (($token['id'] ?? '') !== $id || ($token['livemode'] ?? null) !== stripeIsLiveMode($config)
        || !empty($token['payment_intent']) || !empty($token['setup_intent']) || !empty($token['setup_future_usage'])
        || (isset($token['expires_at']) && (int)$token['expires_at'] <= time())
        || ($method['type'] ?? '') !== 'card' || ($method['card']['wallet']['type'] ?? '') !== 'google_pay') {
        throw new InvalidArgumentException('Confirmarea Google Pay nu este validă. Deschide din nou Google Pay.');
    }
}

function googlePayValidateIntent(array $intent, array $order, array $config): void {
    $meta = $intent['metadata'] ?? [];
    $amount = stripeMinorAmount((float)$order['total'], 'RON');
    if (($meta['cubisshop_project'] ?? '') !== 'cubisshop' || ($meta['cubisshop_wallet'] ?? '') !== 'google_pay'
        || ($meta['cubisshop_order_id'] ?? '') !== $order['id'] || ($intent['livemode'] ?? null) !== stripeIsLiveMode($config)
        || $order['payment_method'] !== 'card' || !empty($order['stripe_checkout_session_id'])
        || !str_starts_with((string)$order['stripe_payment_token'], 'gp_')
        || !preg_match('/^pi_[A-Za-z0-9]+$/D', $intent['id'] ?? '') || $intent['id'] !== $order['stripe_payment_intent_id']
        || ($intent['currency'] ?? '') !== 'ron' || strtoupper((string)$order['currency']) !== 'RON'
        || $amount <= 0 || ($intent['amount'] ?? 0) !== $amount
        || (($intent['status'] ?? '') === 'succeeded' && ($intent['amount_received'] ?? 0) !== $amount)) {
        throw new InvalidArgumentException('Plata Google Pay nu corespunde comenzii.');
    }
}

function googlePayApplyIntent(PDO $db, array $config, array $intent): ?array {
    $orderId = (string)($intent['metadata']['cubisshop_order_id'] ?? '');
    if ($orderId === '' || !in_array($intent['status'] ?? '', ['succeeded', 'canceled'], true)) return null;
    // The intent, amount and order binding are checked under the order lock.
    $paid = $intent['status'] === 'succeeded';
    $order = stripeApplyOrderPayment($db, $config, $orderId, '', $paid ? 'paid' : 'unpaid', $intent['id'], $intent);
    if (!$paid && $order && $order['payment_status'] === 'pending') {
        stripeDiscardUnpaidCheckout($db, $orderId, 'Tentativă Google Pay anulată de Stripe.');
    }
    return $order;
}

function googlePayFindOrder(PDO $db, string $reference): ?array {
    if (!preg_match('/^[a-f0-9]{64}$/D', $reference)) throw new InvalidArgumentException('Referință Google Pay invalidă.');
    $stmt = $db->prepare('SELECT * FROM shop_orders WHERE stripe_payment_token = ? AND stripe_checkout_session_id IS NULL AND payment_method = "card" LIMIT 1');
    $stmt->execute(['gp_' . hash('sha256', $reference)]);
    return $stmt->fetch() ?: null;
}

function googlePayResult(PDO $db, array $config, array $order, array $intent, bool $checkout): array {
    googlePayValidateIntent($intent, $order, $config);
    // A decline is final only once Stripe confirms cancellation. Don't discard
    // an order on a network timeout, during 3DS or while a charge is processing.
    if ($intent['status'] === 'requires_payment_method' && !empty($intent['last_payment_error'])) {
        $intent = googlePayStripe($config, 'POST', 'payment_intents/' . $intent['id'] . '/cancel', [], 'cubis-gpay-cancel-' . $order['id']);
        googlePayValidateIntent($intent, $order, $config);
    }
    if ($intent['status'] === 'requires_action' && $checkout) {
        return ['payment_status' => 'requires_action', 'client_secret' => $intent['client_secret']];
    }
    if ($intent['status'] === 'canceled') {
        googlePayApplyIntent($db, $config, $intent);
        return ['payment_status' => 'failed'];
    }
    if ($intent['status'] === 'succeeded') {
        $saved = googlePayApplyIntent($db, $config, $intent);
        if ($saved && $saved['payment_status'] === 'paid') {
            $result = ['payment_status' => 'paid'];
            if (!$checkout) $result['order'] = stripePublicOrderReceipt($db, $config, $saved);
            return $result;
        }
    }
    return ['payment_status' => 'pending'];
}

function googlePayStatus(PDO $db, array $config, string $reference): array {
    // Payments in flight can finish after the shop has disabled new ones.
    $order = googlePayFindOrder($db, $reference);
    if (!$order) return ['payment_status' => 'unknown'];
    $intent = googlePayStripe($config, 'GET', 'payment_intents/' . rawurlencode($order['stripe_payment_intent_id']));
    return googlePayResult($db, $config, $order, $intent, false);
}

function createGooglePayOrder(PDO $db, array $config, array $body): array {
    $settings = paymentSettings($db, $config);
    if (!$settings['google_pay_enabled'] || !$settings['google_pay_configured'] || ($body['payment_method'] ?? '') !== 'google_pay') {
        throw new InvalidArgumentException('Google Pay nu este disponibil momentan.');
    }
    $tokenId = (string)($body['confirmation_token'] ?? '');
    $amount = $body['amount_minor'] ?? null;
    if (!is_int($amount) || $amount <= 0 || $amount > 99999999 || !preg_match('/^ctoken_[A-Za-z0-9]{8,128}$/D', $tokenId)) {
        throw new InvalidArgumentException('Date Google Pay invalide.');
    }
    // A retry of the same single-use token must never create a second order.
    // The browser knows the receipt reference even if the HTTP response is lost.
    $reference = hash('sha256', $tokenId);
    $lock = $db->prepare('SELECT GET_LOCK(?, 0)');
    $lock->execute([$reference]);
    if ((int)$lock->fetchColumn() !== 1) return ['payment_status' => 'pending'];
    try {
        $existing = googlePayFindOrder($db, $reference);
        if ($existing) {
            $intent = googlePayStripe($config, 'GET', 'payment_intents/' . rawurlencode($existing['stripe_payment_intent_id']));
            return googlePayResult($db, $config, $existing, $intent, true);
        }
        try {
            $token = googlePayStripe($config, 'GET', 'confirmation_tokens/' . $tokenId);
        } catch (RuntimeException $error) {
            throw new InvalidArgumentException('Nu am putut verifica Google Pay. Încearcă din nou sau alege altă metodă.');
        }
        googlePayValidateToken($token, $tokenId, $config);
        $order = createPublicOrder($db, $body, $config, $amount);
        $id = (string)$order['id'];
        try {
            $intent = googlePayStripe($config, 'POST', 'payment_intents', [
                'amount' => stripeMinorAmount((float)$order['total'], 'RON'),
                'currency' => 'ron', 'allowed_payment_method_types' => ['card'],
                'description' => 'Cubis Shop · ' . $order['order_number'],
                'metadata' => ['cubisshop_project' => 'cubisshop', 'cubisshop_order_id' => $id,
                    'cubisshop_order_number' => $order['order_number'], 'cubisshop_wallet' => 'google_pay'],
            ], 'cubis-gpay-create-' . $id);
            $order['stripe_payment_intent_id'] = $intent['id'];
            $order['stripe_payment_token'] = 'gp_' . hash('sha256', $reference);
            googlePayValidateIntent($intent, $order, $config);
            $bind = $db->prepare('UPDATE shop_orders SET stripe_payment_intent_id = ?, stripe_payment_token = ? WHERE id = ? AND payment_status = "pending" AND stripe_payment_intent_id IS NULL');
            $bind->execute([$intent['id'], $order['stripe_payment_token'], $id]);
            if ($bind->rowCount() !== 1) throw new RuntimeException('Nu am asociat plata cu această comandă.');
        } catch (Throwable $error) {
            // No payment method has been attached or confirmed at this point.
            stripeDiscardUnpaidCheckout($db, $id, 'Inițializare Google Pay nereușită.');
            throw new InvalidArgumentException('Nu am putut inițializa Google Pay. Încearcă din nou sau alege altă metodă.');
        }
        $path = 'payment_intents/' . $intent['id'];
        try {
            $intent = googlePayStripe($config, 'POST', $path . '/confirm', [
                'confirmation_token' => $tokenId, 'use_stripe_sdk' => 'true',
                'return_url' => stripeCheckoutReturnBase($config, $body) . '/plata-finalizata?metoda=google_pay#' . $reference,
            ], 'cubis-gpay-confirm-' . $id);
        } catch (RuntimeException $error) {
            $intent = googlePayStripe($config, 'GET', $path);
        }
        return googlePayResult($db, $config, $order, $intent, true);
    } finally {
        $db->prepare('SELECT RELEASE_LOCK(?)')->execute([$reference]);
    }
}
