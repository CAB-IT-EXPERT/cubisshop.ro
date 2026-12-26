<?php
declare(strict_types=1);

function orderItemRemovalAssert(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}

$root = dirname(__DIR__, 2);
$api = file_get_contents($root . '/shop-api/api.php');
$desktop = file_get_contents($root . '/electron-app/renderer/js/shop-commerce.js');
$mobile = file_get_contents($root . '/components/ShopOrdersManager.tsx');
$styles = file_get_contents($root . '/electron-app/renderer/theme/orders.css');

orderItemRemovalAssert(is_string($api) && str_contains($api, 'function shopAdminRemoveOrderItems'), 'API-ul nu implementează ștergerea produselor din comandă.');
orderItemRemovalAssert(str_contains($api, 'Nu poți șterge produse după emiterea facturii. Factura și pozițiile facturate rămân neschimbate.'), 'API-ul nu blochează ștergerea după emiterea oricărei facturi.');
orderItemRemovalAssert(str_contains($api, 'Comanda trebuie să păstreze cel puțin un produs.'), 'API-ul permite golirea integrală a comenzii.');
orderItemRemovalAssert(str_contains($api, 'GtrotsShippingNoteService::reviseForOrder'), 'Avizul nu este regenerat după ștergere.');
orderItemRemovalAssert(str_contains($api, "array_key_exists('removed_item_ids', \$body)"), 'Ruta de actualizare nu acceptă produsele șterse.');
orderItemRemovalAssert(str_contains($api, 'if ($itemsChanged) {') && str_contains($api, 'gtSendOrderModifiedEmail'), 'Clientul nu primește sumarul actualizat după modificarea produselor.');

orderItemRemovalAssert(is_string($desktop) && str_contains($desktop, 'removed_item_ids:'), 'Aplicația desktop nu trimite produsele șterse către API.');
orderItemRemovalAssert(str_contains($desktop, 'removedOrderItemIds'), 'Aplicația desktop nu detectează pozițiile șterse.');
orderItemRemovalAssert(str_contains($desktop, 'Ștergi „${draft.product_name}” din comandă?'), 'Aplicația desktop nu cere confirmarea ștergerii.');
foreach ([$desktop, $mobile] as $source) {
    orderItemRemovalAssert(str_contains($source, 'Produsele sunt blocate după facturare.'), 'Aplicația nu explică blocarea după facturare.');
}
orderItemRemovalAssert(preg_match('/const canAddOrderItems = [^;]*&& !invoiceLocked;/', $desktop) === 1
    && str_contains($desktop, 'const remove = canAddOrderItems') && str_contains($desktop, 'data-order-item-remove='),
    'Ștergerea în desktop trebuie blocată la emiterea facturii.');
orderItemRemovalAssert(is_string($styles) && str_contains($styles, '.od-line-actions .remove'), 'Acțiunea de ștergere nu are stil distinct în desktop.');
orderItemRemovalAssert(is_string($mobile) && str_contains($mobile, 'removed_item_ids:'), 'Aplicația mobilă nu trimite produsele șterse către API.');
orderItemRemovalAssert(str_contains($mobile, "Alert.alert('Ștergi produsul?'"), 'Aplicația mobilă nu cere confirmarea ștergerii.');
orderItemRemovalAssert(str_contains($mobile, 'disabled={!canAddProducts} style={[styles.itemChangeButton, styles.removeNewItemButton')
    && str_contains($mobile, 'orderItemDrafts.length <= 1'), 'Aplicația mobilă nu protejează comenzile facturate sau ultima poziție.');

echo "Order item removal contract tests passed.\n";
