<?php
declare(strict_types=1);

$assert = static function (bool $condition, string $message): void {
    if (!$condition) {
        fwrite(STDERR, "order_customer_edit_contract_test: {$message}\n");
        exit(1);
    }
};

$root = dirname(__DIR__, 2);
$api = (string)file_get_contents($root . '/shop-api/api.php');
$mobile = (string)file_get_contents($root . '/components/ShopOrdersManager.tsx');
$mobileApi = (string)file_get_contents($root . '/services/shopApi.ts');
$desktop = (string)file_get_contents($root . '/electron-app/renderer/js/shop-commerce.js');

foreach (['customer_name', 'customer_phone', 'customer_email'] as $field) {
    $assert(str_contains($api, "array_key_exists('{$field}', \$body)"), "API-ul nu acceptă {$field} din editorul comenzii.");
    $assert(str_contains($mobileApi, "{$field}?: string"), "Tipul mobil nu permite trimiterea {$field}.");
    $assert(str_contains($mobile, "{$field}: canEditCustomer"), "Aplicația mobilă nu trimite controlat {$field}.");
    $assert(str_contains($desktop, "{$field}: customerEditAllowed"), "Aplicația desktop nu trimite controlat {$field}.");
}

// The SmartBill workflow locks identity immediately on invoice issue, including before SPV processing.
$assert(str_contains($api, 'if ($customerDataChanged || $deliveryDataChanged) {')
    && str_contains($api, "WHERE order_id = ? AND invoice_type IN ('invoice', 'corrected_invoice')")
    && str_contains($api, 'if ($assignedInvoice) {')
    && str_contains($api, 'Datele clientului și livrării nu mai pot fi modificate după emiterea facturii'),
    'API-ul trebuie să protejeze datele pentru orice factură emisă, inclusiv în timpul și după transmiterea SPV.');
$assert(str_contains($api, 'GtrotsInvoiceService::refreshUnsentPayloadForOrder($db, $id)'), 'Factura netrimisă nu este regenerată după modificare.');
$assert(str_contains($api, 'GtrotsShippingNoteService::reviseForOrder($db, $id)'), 'Avizul existent nu este resincronizat după modificare.');
$assert(str_contains($api, 'GtrotsShippingNoteService::refreshStoredForOrder($db, $id, $config)'), 'PDF-ul avizului nu este regenerat pe server.');
$assert(str_contains($mobile, "toLocaleUpperCase('ro-RO')") && str_contains($desktop, "toLocaleUpperCase('ro-RO')"), 'Numele clientului nu este afișat și salvat cu majuscule în ambele aplicații.');
$assert(substr_count($mobile, 'canEdit={!selected.invoice}') >= 2 && str_contains($mobile, 'const canEditOrderIdentity = !selected.invoice;')
    && str_contains($desktop, 'const invoiceLocked = Boolean(order.invoice);')
    && str_contains($desktop, 'const orderIdentityEditAllowed = !state.editingOrder.invoice;'),
    'Ambele interfețe trebuie să blocheze datele clientului și ale livrării imediat după facturare.');

echo "order_customer_edit_contract_test: OK\n";
