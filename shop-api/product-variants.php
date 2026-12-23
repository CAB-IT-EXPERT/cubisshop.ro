<?php
declare(strict_types=1);

/** One attribute per product, with one row per option in display order. */
function ensureProductVariantsSchema(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS shop_product_variants (
        id CHAR(36) NOT NULL PRIMARY KEY,
        product_id CHAR(36) NOT NULL,
        sort_order INT NOT NULL,
        attribute_name VARCHAR(48) NOT NULL,
        option_value VARCHAR(96) NOT NULL,
        color_hex CHAR(7) NULL,
        price DECIMAL(12,2) NULL,
        image_ids_json TEXT NOT NULL,
        smartbill_sku VARCHAR(80) NULL,
        smartbill_product_id VARCHAR(100) NULL,
        smartbill_warehouse_id VARCHAR(100) NULL,
        smartbill_warehouse_name VARCHAR(180) NULL,
        stock_quantity INT NULL,
        smartbill_last_synced_at DATETIME NULL,
        INDEX idx_variant_product (product_id, sort_order),
        INDEX idx_variant_stock (smartbill_sku, smartbill_warehouse_name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    if (!$db->query("SHOW COLUMNS FROM shop_product_variants LIKE 'color_hex'")->fetch()) {
        $db->exec('ALTER TABLE shop_product_variants ADD COLUMN color_hex CHAR(7) NULL');
    }
    if (!$db->query("SHOW COLUMNS FROM shop_order_items LIKE 'variant_snapshot'")->fetch()) {
        $db->exec('ALTER TABLE shop_order_items ADD COLUMN variant_snapshot TEXT NULL');
    }
}

function productVariantRows(PDO $db, array $productIds, bool $lock = false): array {
    if (!$productIds) return [];
    $keys = implode(',', array_fill(0, count($productIds), '?'));
    $stmt = $db->prepare("SELECT * FROM shop_product_variants WHERE product_id IN ($keys) ORDER BY product_id, sort_order" . ($lock ? ' FOR UPDATE' : ''));
    $stmt->execute(array_values($productIds));
    $result = [];
    foreach ($stmt as $row) $result[$row['product_id']][] = $row;
    return $result;
}

function productVariantViews(array $rows, array $images): array {
    $urls = array_column($images, 'url', 'id');
    $result = [];
    foreach ($rows as $row) {
        $ids = array_values(array_intersect(json_decode($row['image_ids_json'], true, 16, JSON_THROW_ON_ERROR), array_keys($urls)));
        $result[] = [
            'id' => $row['id'], 'attribute' => $row['attribute_name'], 'value' => $row['option_value'],
            'price' => $row['price'] === null ? null : (float)$row['price'],
            'sku' => $row['smartbill_sku'], 'color' => $row['color_hex'] ?? null,
            'stock_quantity' => $row['stock_quantity'] === null ? null : (int)$row['stock_quantity'],
            'image_ids' => $ids, 'primary_image_id' => $ids[0] ?? null,
            'image_url' => $urls[$ids[0] ?? ''] ?? null,
        ];
    }
    return $result;
}

// Each incoming image index refers only to the gallery submitted with this edit.
// Store real image IDs, primary first, so later gallery reordering is harmless.
function prepareProductVariants(PDO $db, array $config, array $body, array $product, ?array $current = null): ?array {
    if (!array_key_exists('variants', $body)) return null;
    $values = $body['variants'];
    if (!is_array($values) || !array_is_list($values) || count($values) > 60) {
        throw new InvalidArgumentException('Poți salva cel mult 60 de opțiuni pentru un produs.');
    }
    if (!$values) return [];
    $parentId = $current['id'] ?? '';
    $known = $parentId ? array_column(productVariantRows($db, [$parentId])[$parentId] ?? [], 'id') : [];
    $warehouse = trim((string)($body['variant_warehouse_id'] ?? $current['smartbill_warehouse_id'] ?? ''));
    $rows = $seen = $lookups = [];
    $attribute = null;
    foreach ($values as $entry) {
        if (!is_array($entry)) throw new InvalidArgumentException('Opțiune invalidă.');
        $id = trim((string)($entry['id'] ?? ''));
        if ($id === '') $id = uuidV4();
        elseif (!in_array($id, $known, true) || isset($rows[$id])) {
            throw new InvalidArgumentException('Opțiunea nu mai aparține produsului. Redeschide produsul.');
        }
        $name = trim((string)($entry['attribute'] ?? ''));
        $value = trim((string)($entry['value'] ?? ''));
        $attribute ??= $name;
        if ($name !== $attribute) throw new InvalidArgumentException('Toate opțiunile produsului trebuie să aibă același atribut.');
        if ($name === '' || mb_strlen($name) > 48 || $value === '' || mb_strlen($value) > 96) {
            throw new InvalidArgumentException('Completează atributul produsului și denumirea fiecărei opțiuni.');
        }
        $key = mb_strtolower($value);
        if (isset($seen[$key])) throw new InvalidArgumentException("Opțiunea „{$value}” apare de două ori.");
        $seen[$key] = true;
        $price = str_replace(',', '.', trim((string)($entry['price'] ?? '')));
        if ($price !== '' && (!preg_match('/^\d{1,10}(?:\.\d{1,2})?$/D', $price) || (float)$price <= 0)) {
            throw new InvalidArgumentException("Prețul pentru „{$value}” trebuie să fie pozitiv, cu maximum două zecimale.");
        }
        $indices = $entry['image_indices'] ?? [];
        if (!is_array($indices) || count($indices) > 12) throw new InvalidArgumentException('Lista imaginilor este invalidă.');
        foreach ($indices as $index) {
            if (!is_int($index) || !isset($product['images'][$index])) throw new InvalidArgumentException("Verifică galeria pentru „{$value}”.");
        }
        $sku = trim((string)($entry['sku'] ?? ''));
        if (mb_strlen($sku) > 80) throw new InvalidArgumentException('SKU prea lung.');
        if ($sku !== '' && $warehouse === '') throw new InvalidArgumentException('Selectează gestiunea SmartBill a produsului pentru opțiunile cu SKU propriu.');
        $color = strtoupper(trim((string)($entry['color'] ?? '')));
        if ($color !== '' && !preg_match('/^#[0-9A-F]{6}$/D', $color)) {
            throw new InvalidArgumentException("Alege o culoare validă pentru „{$value}”.");
        }
        $rows[$id] = [$name, $value, $price === '' ? null : $price, array_unique($indices), $sku, $color ?: null];
    }
    // Never trust a client-supplied lookup result. Do network I/O before taking SQL locks.
    $result = [];
    foreach ($rows as $id => [$name, $value, $price, $indices, $sku, $color]) {
        $match = null;
        if ($sku !== '') {
            $match = $lookups[$sku] ??= CubisSmartBillService::lookupSku($db, $config, $sku, $warehouse);
            if ($match['status'] !== 'verified' || empty($match['match']['id']) || $match['match']['code'] !== $sku
                || (string)($match['warehouse']['id'] ?? '') !== $warehouse || empty($match['warehouse']['name'])) {
                throw new InvalidArgumentException("SmartBill nu a confirmat un produs unic pentru SKU „{$sku}” în gestiunea aleasă.");
            }
        }
        $result[] = compact('id', 'name', 'value', 'price', 'indices', 'match', 'color');
    }
    return $result;
}

function saveProductVariants(PDO $db, string $productId, ?array $variants): void {
    if ($variants === null) return;
    $images = $db->prepare('SELECT sort_order, id FROM shop_product_images WHERE product_id = ?');
    $images->execute([$productId]);
    $ids = $images->fetchAll(PDO::FETCH_KEY_PAIR);
    $db->prepare('DELETE FROM shop_product_variants WHERE product_id = ?')->execute([$productId]);
    $insert = $db->prepare('INSERT INTO shop_product_variants
        (id, product_id, sort_order, attribute_name, option_value, price, color_hex, image_ids_json, smartbill_sku,
         smartbill_product_id, smartbill_warehouse_id, smartbill_warehouse_name, stock_quantity, smartbill_last_synced_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())');
    foreach ($variants as $index => $variant) {
        $selected = [];
        foreach ($variant['indices'] as $imageIndex) {
            if (!isset($ids[$imageIndex])) throw new InvalidArgumentException('O fotografie a opțiunii nu mai există în galerie.');
            $selected[] = $ids[$imageIndex];
        }
        $match = $variant['match'];
        $insert->execute([$variant['id'], $productId, $index, $variant['name'], $variant['value'], $variant['price'], $variant['color'],
            json_encode($selected, JSON_THROW_ON_ERROR), $match['match']['code'] ?? null, $match['match']['id'] ?? null,
            $match['warehouse']['id'] ?? null, $match['warehouse']['name'] ?? null,
            $match ? max(0, (int)floor((float)($match['stock']['quantity'] ?? 0))) : null]);
    }
}

/** Shared by the quote and checkout. Ignore client-provided SKU, price, name and inventory. */
function resolveProductSelection(array $product, array $variants, array $item, int $quantity, array &$allocated): array {
    $id = trim((string)($item['variant_id'] ?? ''));
    if ($id !== '' || $variants) {
        $variant = array_column($variants, null, 'id')[$id] ?? null;
        if (!$variant) throw new InvalidArgumentException('Alege o opțiune validă pentru ' . $product['name'] . '.');
        $label = $variant['attribute_name'] . ': ' . $variant['option_value'];
        $photo = json_decode($variant['image_ids_json'], true)[0] ?? null;
        if ($variant['price'] !== null) {
            $product['price'] = (float)$variant['price'];
            $product['sale_price'] = null;
        }
        $snapshot = ['id' => $id, 'label' => $label, 'image_id' => $photo, 'name' => $product['name']];
        $product['name'] = mb_substr($product['name'], 0, max(24, 177 - mb_strlen($label))) . ' · ' . $label;
        $product['name'] = mb_strimwidth($product['name'], 0, 180, '…');
        if ($variant['smartbill_sku'] !== null) {
            $product['sku'] = $variant['smartbill_sku'];
            $product['stock_mode'] = 'tracked';
            $product['stock_quantity'] = $variant['stock_quantity'];
            $snapshot['association'] = array_intersect_key($variant, array_flip([
                'smartbill_sku', 'smartbill_product_id', 'smartbill_warehouse_id', 'smartbill_warehouse_name',
            ]));
            $product['smartbill_warehouse_id'] = $variant['smartbill_warehouse_id'];
        }
        $product['variant_snapshot'] = $snapshot;
    }
    $key = ($product['smartbill_warehouse_id'] ?? '') . '/' . (($product['sku'] ?? '') ?: $product['id']);
    $allocated[$key] = ($allocated[$key] ?? 0) + $quantity;
    if ($product['stock_mode'] === 'tracked' && $allocated[$key] > (int)$product['stock_quantity']) {
        throw new InvalidArgumentException('Stoc insuficient pentru ' . $product['name'] . '.');
    }
    return $product;
}

function withOrderVariantAssociation(array $item): array {
    $snapshot = json_decode((string)($item['variant_snapshot'] ?? ''), true);
    if (!empty($snapshot['association'])) {
        $item = array_replace($item, $snapshot['association']);
        $item['smartbill_link_status'] = 'linked';
    }
    return $item;
}
