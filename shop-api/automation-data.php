<?php
declare(strict_types=1);

// Fixed projections only. No caller-supplied SQL, joins, wildcards or new columns.
const CUBIS_AUTOMATION_DATA = [
    'dataProducts' => ['shop_products', 'id sku ean name slug category_id manufacturer_id price sale_price stock_quantity is_active updated_at'],
    'dataProductCosts' => ['shop_products', 'id sku cost_price currency'],
    'dataCategories' => ['shop_categories', 'id name parent_id slug'],
    'dataProductCategories' => ['shop_product_categories', 'product_id category_id is_primary'],
    'dataBrands' => ['shop_brands', 'id name slug is_active'],
    'dataProductBrands' => ['shop_product_brands', 'product_id brand_id'],
    'dataManufacturers' => ['shop_manufacturers', 'id name slug website_url is_active'],
    'dataImages' => ['shop_product_images', 'id product_id image_path alt_text sort_order'],
    'dataOrders' => ['shop_orders', 'id order_number status payment_status payment_method payment_method_label shipping_method_name total currency created_at updated_at'],
    'dataOrderContacts' => ['shop_orders', 'id order_number customer_name customer_email customer_phone address city county postal_code'],
    'dataItems' => ['shop_order_items', 'id order_id product_id product_sku product_name quantity unit_price line_total'],
    'dataHistory' => ['shop_order_status_history', 'id order_id from_status to_status created_at'],
    'dataCustomers' => ['shop_customers', 'id email full_name phone customer_type company_name'],
    'dataInvoices' => ['shop_invoices', 'id order_id series invoice_number invoice_type document_status issue_date due_date currency total'],
    'dataShippingNotes' => ['shop_shipping_notes', 'id order_id series shipping_note_number issue_date currency total'],
    'dataMovements' => ['shop_inventory_movements', 'id product_id order_id movement_type quantity_delta quantity_after created_at'],
    'dataSuppliers' => ['shop_suppliers', 'id name alias contact_person email phone website cui is_active'],
    'dataWarehouses' => ['shop_warehouses', 'id code name is_default is_active'],
    'dataPromotions' => ['shop_coupons', 'id code title discount_type discount_value min_order_value audience scope'],
    'dataShipping' => ['shop_shipping_methods', 'id name cost return_cost free_above eta_label is_active'],
];

// The data view, CRM actions and XLSX exports must expose the same stock movements.
function automationVisibleMovementSql(bool $joined = false): string {
    $p = $joined ? 'im.' : '';
    return "{$p}nir_document_id IS NULL AND {$p}nir_line_id IS NULL"
        . " AND UPPER(TRIM({$p}movement_type)) NOT LIKE 'NIR%'"
        . " AND UPPER(TRIM({$p}movement_type)) <> 'REVERSAL_OUT'";
}

function automationReadData(PDO $db, string $operation, array $params): array {
    [$table, $columns] = CUBIS_AUTOMATION_DATA[$operation];
    $allowed = explode(' ', $columns);
    $fields = $params['fields'] ?? $allowed;
    $filters = $params['where'] ?? [];
    if (!is_array($fields) || !$fields || !is_array($filters)
        || array_diff(array_keys($params), ['fields','where','limit','offset'])) {
        throw new InvalidArgumentException('Alege coloanele, filtrele și pagina de rezultate.');
    }
    foreach (array_merge(array_values($fields), array_keys($filters)) as $field) {
        if (!is_string($field) || !in_array($field, $allowed, true)) {
            throw new InvalidArgumentException('Coloană indisponibilă pentru acest set de date.');
        }
    }
    $where = [];
    if ($operation === 'dataMovements') {
        $where[] = automationVisibleMovementSql();
    }
    foreach ($filters as $field => $value) {
        if (!is_scalar($value)) throw new InvalidArgumentException('Filtrul trebuie să aibă o singură valoare.');
        $where[] = "`$field` = ?";
    }
    $limit = min(200, max(1, (int)($params['limit'] ?? 50)));
    $offset = max(0, (int)($params['offset'] ?? 0));
    $order = $allowed[0] === 'id' ? 'id' : $allowed[0] . ',' . $allowed[1];
    $sql = "SELECT `" . implode('`,`', array_unique($fields)) . "` FROM $table"
        . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . " ORDER BY $order LIMIT " . ($limit + 1) . " OFFSET $offset";
    $stmt = $db->prepare($sql);
    $stmt->execute(array_values($filters));
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
    return ['rows'=>array_slice($rows, 0, $limit), 'next_offset'=>count($rows) > $limit ? $offset + $limit : null];
}

function automationPackingList(PDO $db, array $params): array {
    $offset = max(0, (int)($params['offset'] ?? 0));
    $orders = $db->query("SELECT id, order_number, status, shipping_method_name, created_at FROM shop_orders
        WHERE status IN ('new','confirmed','processing')
        AND (payment_status = 'paid' OR (payment_method = 'cash_on_delivery' AND payment_status = 'pending'))
        ORDER BY created_at, id LIMIT 101 OFFSET $offset")->fetchAll(PDO::FETCH_ASSOC);
    $result = ['orders'=>[], 'next_offset'=>count($orders)>100 ? $offset + 100 : null];
    if (!$orders) return $result;
    $orders = array_slice($orders, 0, 100);
    $ids = array_column($orders, 'id');
    $items = $db->prepare("SELECT order_id, product_sku, product_name, quantity, variant_snapshot FROM shop_order_items WHERE order_id IN ("
        . implode(',',array_fill(0,count($ids),'?')) . ") ORDER BY order_id, id");
    $items->execute($ids);
    $lines = $items->fetchAll(PDO::FETCH_GROUP | PDO::FETCH_ASSOC);
    foreach ($orders as $order) {
        $order['items'] = $lines[$order['id']] ?? [];
        foreach ($order['items'] as &$item) {
            $snapshot = json_decode((string)($item['variant_snapshot'] ?? ''), true);
            $item['variant'] = (string)($snapshot['label'] ?? '');
            unset($item['variant_snapshot']);
        }
        unset($item, $order['id']);
        $result['orders'][] = $order;
    }
    return $result;
}
