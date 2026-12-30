<?php
declare(strict_types=1);

// Public exports are read-only and use the exact same visibility rules as the sitemap.
// Never output a complete API row. In particular, compatibility is not a product brand.
function cubisExportProducts(PDO $db, array $config, ?array $visibleIds = null): Generator {
    foreach (array_chunk($visibleIds ?? array_keys(catalogRepresentativeProductIds($db)), 100) as $ids) {
        $statement = $db->prepare(productSelectSql() . ' WHERE p.is_active = 1 AND p.id IN ('
            . implode(',', array_fill(0, count($ids), '?')) . ') ORDER BY p.slug');
        $statement->execute($ids);
        $products = productRows($db, $statement->fetchAll(), $config, true, false);
        foreach (applyCatalogPromotionPrices($db, $products, null) as $product) {
            if (!empty($product['slug'])) yield $product;
        }
    }
}

// Normalize legacy headings only for display. Keep the saved attributes and their values intact.
function cubisPublicSpecifications(array $p): array {
    $specs = shopProductSeoCatalogSpecifications($p);
    foreach ($specs as $index => $spec) {
        if (preg_match('/^compatibilit[ăa][țţt]i$/iu', $spec['name'])) $specs[$index]['name'] = 'Compatibilitate';
    }
    return $specs;
}

function cubisCompatibleModels(array $p): array {
    $models = array_map('shopProductSeoText', array_column($p['brands'] ?? [], 'name'));
    foreach (cubisPublicSpecifications($p) as $spec) {
        if (mb_strtolower($spec['name'], 'UTF-8') === 'compatibilitate') $models[] = $spec['value'];
    }
    $unique = [];
    foreach ($models as $model) {
        if ($model !== '') $unique[mb_strtolower($model, 'UTF-8')] = $model;
    }
    return array_values($unique);
}

function cubisPublicDescription(array $p, string $fallback): string {
    // Keep model numbers, table cells and adjacent list items separate after stripping HTML.
    $html = preg_replace('~<(script|style|iframe|template)\b[^>]*>.*?</\1\s*>~is', ' ', (string)($p['description_html'] ?? ''));
    $html = preg_replace('~<br\b[^>]*>|</(?:p|li|td|th|tr|div|h[1-6])\s*>~i', ' ', $html);
    return shopProductSeoExcerpt($html, 5000) ?: $fallback;
}

function cubisCatalogRecord(array $p): array {
    $item = discoveryProduct($p);
    $short = shopProductSeoExcerpt($p['short_description'] ?? '', 320);
    $description = cubisPublicDescription($p, $item['description']);
    return [
        'id'=>$item['id'], 'name'=>$item['name'], 'url'=>$item['url'], 'sku'=>$item['sku'],
        'text_url'=>$item['url'] . 'fisa.txt',
        'meta_title'=>shopProductSeoText($p['meta_title'] ?? '') ?: $item['name'] . ' | Cubis Shop',
        'meta_description'=>shopProductSeoText($p['meta_description'] ?? ''), 'short_description'=>$short,
        'description_excerpt'=>shopProductSeoExcerpt($description, 650), 'description'=>$description,
        'gtin'=>$item['gtin'] ?? '', 'manufacturer'=>$item['brand'], 'category'=>$item['category'],
        'compatibility'=>cubisCompatibleModels($p), 'specifications'=>cubisPublicSpecifications($p),
        'price'=>(float)$item['price'], 'currency'=>$item['currency'], 'image'=>$item['image'],
        'availability'=>'https://schema.org/' . ($item['available'] ? 'InStock' : 'OutOfStock'),
        'stock_quantity'=>$item['available'] ? $item['quantity'] : 0,
        'warranty'=>['legal_months'=>(int)($p['legal_warranty_months'] ?? 0),
                     'commercial_months'=>(int)($p['commercial_warranty_months'] ?? 0)],
    ];
}

// Plain text companion to the public HTML catalog. A missing manufacturer never hides a product here.
function cubisCatalogSummary(array $row): array {
    $stock = $row['availability'] === 'https://schema.org/InStock' ? 'În stoc' : 'Stoc epuizat';
    if ($row['stock_quantity'] > 0) $stock .= ' (' . $row['stock_quantity'] . ' buc.)';
    $summary = [number_format($row['price'], 2, ',', '') . ' ' . $row['currency'], $stock];
    if ($row['sku'] !== '') $summary[] = 'SKU ' . shopProductSeoText($row['sku']);
    if ($row['manufacturer'] !== '') $summary[] = 'Producător ' . $row['manufacturer'];
    $lines = [$row['name'], implode(' · ', $summary)];
    if ($row['compatibility']) $lines[] = 'Compatibil cu ' . implode(', ', $row['compatibility']);
    $specs = [];
    foreach ($row['specifications'] as $spec) {
        if (mb_strtolower($spec['name'], 'UTF-8') !== 'compatibilitate') $specs[] = $spec['name'] . ' ' . $spec['value'];
    }
    if ($specs) $lines[] = implode(' · ', $specs);
    $details = $row['short_description'] ?: shopProductSeoExcerpt($row['description'], 280);
    if ($details && $details !== $row['name']) $lines[] = $details;
    return $lines;
}

function cubisCatalogTextEntry(array $p): string {
    $row = cubisCatalogRecord($p);
    return implode("\n", cubisCatalogSummary($row)) . "\n" . $row['url'] . "\n";
}

// Use the very same public product lookup as the HTML view. No API credentials,
// private product fields or customer-specific discounts in this representation.
function cubisProductText(array $p, array $categories): string {
    $row = cubisCatalogRecord($p);
    $lines = cubisCatalogSummary($row);
    $lines[] = 'Cubis Shop · ' . $row['url'];
    $lines[] = 'Ofertă verificată la ' . gmdate('Y-m-d H:i:s') . ' UTC';
    $trail = shopProductSeoTrail($p, $categories);
    $lines[] = implode(' › ', array_column($trail, 'name'));
    if ($row['gtin'] !== '') $lines[] = 'GTIN ' . $row['gtin'];
    if ($row['image'] !== '') $lines[] = 'Imagine ' . $row['image'];
    if ($row['description'] !== '' && !in_array($row['description'], $lines, true)) {
        $lines[] = "\nDescriere";
        $lines[] = $row['description'];
    }
    foreach ($p['questions'] ?? [] as $question) {
        $q = shopProductSeoText($question['question'] ?? '');
        $a = shopProductSeoText($question['answer'] ?? '');
        if ($q !== '' && $a !== '') $lines[] = "\n" . $q . "\n" . $a;
    }
    $lines[] = "\nLivrare și plată " . CUBIS_SITE . '/livrare-si-plata';
    $lines[] = 'Retur ' . CUBIS_SITE . '/politica-de-retur';
    $lines[] = 'Contact ' . CUBIS_SITE . '/contact';
    return implode("\n", $lines) . "\n";
}

function cubisCatalogText(PDO $db, array $config, int $page): string {
    $ids = array_keys(catalogRepresentativeProductIds($db));
    $pages = max(1, (int)ceil(count($ids) / 50));
    if ($page < 1 || $page > $pages) throw new InvalidArgumentException();
    $text = "Cubis Shop · România · Catalog de produse · Pagina $page din $pages\n";
    $text .= "Prețul și disponibilitatea curentă se verifică în pagina fiecărui produs.\n";
    $text .= "Pentru fișa în format text, adaugă fisa.txt după ultima bară oblică din adresa produsului.\n";
    foreach (cubisExportProducts($db, $config, array_slice($ids, ($page - 1) * 50, 50)) as $p) {
        $text .= "\n" . cubisCatalogTextEntry($p);
    }
    if ($page < $pages) $text .= "\nPagina următoare · " . CUBIS_SITE . '/catalog-produse-' . ($page + 1) . ".txt\n";
    return $text;
}

function cubisOfferRecord(array $p, ?array $variant): ?array {
    if ($variant !== null) $p['variants'] = [$variant];
    $item = discoveryProduct($p);
    if (!$item['brand'] || !$item['name'] || !$item['image'] || (float)$item['price'] <= 0) return null;
    $regular = max((float)($variant['price'] ?? $p['price'] ?? 0), (float)$item['price']);
    $url = $item['url'] . '?utm_source=chatgpt.com&utm_medium=feed&utm_campaign=product_discovery';
    $row = [
        'item_id'=>$item['id'], 'title'=>shopProductSeoExcerpt($item['name'], 150),
        'description'=>cubisPublicDescription($p, $item['description']),
        'url'=>$url, 'brand'=>$item['brand'], 'seller_name'=>'Cubis Shop', 'seller_url'=>CUBIS_SITE . '/magazin',
        'image_url'=>$item['image'], 'availability'=>$item['available'] ? 'in_stock' : 'out_of_stock',
        'price'=>number_format($regular, 2, '.', '') . ' ' . $item['currency'],
        // These are local exports for our actual market. They do not enroll the shop or enable checkout.
        'target_countries'=>['RO'], 'is_eligible_search'=>true,
    ];
    if ((float)$item['price'] < $regular) $row['sale_price'] = $item['price'] . ' ' . $item['currency'];
    if ($item['category']) $row['product_category'] = $item['category'];
    if ($variant !== null) {
        $attribute = shopProductSeoText($variant['attribute'] ?? '');
        $value = shopProductSeoText($variant['value'] ?? '');
        if (empty($variant['id']) || $attribute === '' || $value === '') return null;
        $row['group_id'] = $item['id'];
        $row['item_id'] = (string)$variant['id'];
        $row['listing_has_variations'] = true;
        $row['variant_dict'] = (object)[$attribute=>$value];
        $row['url'] .= '&optiune=' . rawurlencode($row['item_id']);
        $row['title'] = shopProductSeoExcerpt($item['name'] . ' – ' . $value, 150);
    } else {
        if ($item['gtin']) $row['gtin'] = $item['gtin'];
        $images = array_map('discoveryImageUrl', array_column($p['images'] ?? [], 'url'));
        $extra = array_values(array_diff(array_unique($images), ['', $item['image']]));
        if ($extra) $row['additional_image_urls'] = array_slice($extra, 0, 10);
    }
    return $row;
}

function cubisCatalogExport(PDO $db, array $config, string $path): string {
    $json = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR;
    $catalog = $path === '/ai-catalog.json';
    $products = $lines = [];
    $missing = $invalid = $count = 0;
    foreach (cubisExportProducts($db, $config) as $p) {
        if ($catalog) {
            $products[] = cubisCatalogRecord($p);
            continue;
        }
        foreach (($p['variants'] ?? []) ?: [null] as $variant) {
            $record = cubisOfferRecord($p, $variant);
            if (!$record) {
                if (shopProductSeoText($p['manufacturer_name'] ?? '') === '') ++$missing;
                else ++$invalid;
                continue;
            }
            ++$count;
            if ($path !== '/openai-products-status.json') $lines[] = json_encode($record, $json);
        }
    }
    if ($catalog) {
        return json_encode([
            'schema_version'=>4, 'generated_at'=>gmdate(DATE_ATOM), 'specifications_limit'=>CUBIS_PRODUCT_SPECIFICATION_LIMIT,
            'publisher'=>['name'=>'Cubis Shop','url'=>CUBIS_SITE . '/','currency'=>'RON','market'=>'RO','language'=>'ro-RO'],
            'business'=>['shop_url'=>CUBIS_SITE . '/magazin','contact_url'=>CUBIS_SITE . '/contact','delivery_area'=>['România']],
            'source_of_truth'=>'Pagina produsului indică prețul și disponibilitatea curentă.',
            'products'=>$products,
        ], $json);
    }
    if ($path === '/openai-products-status.json') {
        return json_encode([
            'generated_at'=>gmdate(DATE_ATOM), 'encoding'=>'UTF-8', 'market'=>'RO',
            'products'=>$count, 'excluded'=>$invalid+$missing, 'excluded_missing_brand'=>$missing,
            'excluded_other_invalid'=>$invalid, 'feed_url'=>CUBIS_SITE . '/openai-products.jsonl',
            'gzip_url'=>CUBIS_SITE . '/openai-products.jsonl.gz',
            'catalog_url'=>CUBIS_SITE . '/ai-catalog.json',
            'scope'=>'Export local pentru România. Numărul de articole nu indică indexarea sau acceptarea de către OpenAI.',
        ], $json);
    }
    $body = $lines ? implode("\n", $lines) . "\n" : '';
    if ($path === '/openai-products.jsonl.gz') {
        $gzip = gzencode($body, 6);
        if ($gzip === false) throw new RuntimeException('Nu s-a putut comprima exportul.');
        return $gzip;
    }
    return $body;
}
