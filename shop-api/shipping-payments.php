<?php
declare(strict_types=1);

// Only exceptions belong to a shipping method. New payment methods and changes
// to global labels propagate to every delivery that hasn't overridden them.
function shippingPaymentRules($raw): array {
    if (is_string($raw)) $raw = json_decode($raw, true, 16, JSON_THROW_ON_ERROR);
    $raw ??= [];
    if (!is_array($raw) || array_diff(array_keys($raw), ['disabled', 'labels', 'order', 'default'])
        || !is_array($raw['disabled'] ?? []) || !is_array($raw['labels'] ?? [])) {
        throw new InvalidArgumentException('Configurarea metodelor de plată nu este validă.');
    }
    $rules = ['disabled' => [], 'labels' => []];
    foreach ($raw['disabled'] ?? [] as $key) {
        if (!in_array($key, SHOP_PAYMENT_METHODS, true)) throw new InvalidArgumentException('Metodă de plată necunoscută.');
        if (!in_array($key, $rules['disabled'], true)) $rules['disabled'][] = $key;
    }
    foreach ($raw['labels'] ?? [] as $key => $label) {
        if (!in_array($key, SHOP_PAYMENT_METHODS, true) || !is_string($label)) {
            throw new InvalidArgumentException('Denumirea metodei de plată nu este validă.');
        }
        $label = trim($label);
        if (mb_strlen($label) > 120 || preg_match('/[\x00-\x1F\x7F]/u', $label)) {
            throw new InvalidArgumentException('Folosește o singură linie de cel mult 120 de caractere pentru denumirea plății.');
        }
        if ($label !== '') $rules['labels'][$key] = $label;
    }
    if (isset($raw['order'])) {
        $order = $raw['order'];
        if (!is_array($order) || array_values($order) !== $order || count($order) !== count(SHOP_PAYMENT_METHODS)
            || array_filter($order, 'is_string') !== $order || array_diff(SHOP_PAYMENT_METHODS, $order)) {
            throw new InvalidArgumentException('Include fiecare metodă de plată o singură dată în ordine.');
        }
        $rules['order'] = $order;
    }
    if (isset($raw['default'])) {
        if (!in_array($raw['default'], SHOP_PAYMENT_METHODS, true) || in_array($raw['default'], $rules['disabled'], true)) {
            throw new InvalidArgumentException('Alege o metodă de plată activă pentru această livrare.');
        }
        $rules['default'] = $raw['default'];
    }
    return $rules;
}

function shopIsOfficePickup(string $name): bool {
    return (bool)preg_match('/^ridicare(?:\s+personal[ăa])?\s+(?:de\s+la|din|la)\s+sediu(?:l)?\b/iu', trim($name));
}

function shippingPaymentOptions(array $shipping, array $settings): array {
    $rules = shippingPaymentRules($shipping['payment_rules'] ?? null);
    $options = [];
    foreach ($rules['order'] ?? $settings['method_order'] ?? SHOP_PAYMENT_METHODS as $key) {
        if (!paymentMethodAvailable($key, $settings) || in_array($key, $rules['disabled'], true)) continue;
        $default = trim((string)($settings[$key . '_label'] ?? ''));
        if ($default === '') $default = match ($key) {
            'card' => 'Card online', 'cash_on_delivery' => 'Ramburs la curier',
            default => STRIPE_CARD_WALLETS[$key]['name'],
        };
        if ($key === 'cash_on_delivery' && shopIsOfficePickup($shipping['name'])) {
            $default = 'Plată la ridicarea din sediu (Numerar / Card)';
        }
        $options[$key] = $rules['labels'][$key] ?? $default;
    }
    return $options;
}

function requireShippingPayment(array $shipping, array $settings): void {
    $options = shippingPaymentOptions($shipping, $settings);
    if (!isset($options['card']) && !isset($options['cash_on_delivery'])) {
        throw new InvalidArgumentException('Pentru „' . $shipping['name'] . '” păstrează cardul online sau plata la primire. Portofelele digitale nu sunt disponibile pe toate dispozitivele.');
    }
}

// Older orders have no snapshot. Never infer their label from today's settings.
function shopOrderPaymentLabel(array $order): string {
    $label = trim((string)($order['payment_method_label'] ?? ''));
    return $label !== '' ? $label : (($order['payment_method'] ?? '') === 'card' ? 'Card online' : 'Ramburs la curier');
}
