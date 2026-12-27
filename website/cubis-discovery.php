<?php
declare(strict_types=1);

// Read-only public catalog endpoints. The server and browser use the same product template.
const CUBIS_SITE = 'https://cubisshop.ro';
require_once __DIR__ . '/cubis-render.php';
require_once __DIR__ . '/cubis-feeds.php';

function discoveryEscape(string $s): string {
    return htmlspecialchars($s, ENT_QUOTES | ENT_XML1 | ENT_SUBSTITUTE, 'UTF-8');
}

function discoveryUrl(array $p): string {
    return CUBIS_SITE . '/magazin/produs/' . rawurlencode(shopProductSeoSafeSlug($p['slug'])) . '/';
}

function discoveryImageUrl(string $path): string {
    if ($path === '') return '';
    $url = shopProductSeoAbsoluteUrl($path, CUBIS_SITE);
    return preg_replace('~^https://cubisshop\.ro/shop-api/uploads/products/([a-z0-9_-]+\.(?:png|webp|avif|jpe?g))$~iD',
        CUBIS_SITE . '/imagini-produse/$1', $url);
}

// Keep the editor's description intact. Lead with the actual offer so even a short
// excerpt can identify it. Exact counts belong on the live page, not in a cached snippet.
function discoverySnippet(array $item): string {
    $price = number_format((float)$item['price'], 2, ',', '.') . ' '
        . ($item['currency'] === 'RON' ? 'lei' : $item['currency']);
    $facts = [$price, $item['available'] ? 'În stoc' : 'Stoc epuizat'];
    if ($item['sku'] !== '' && mb_stripos($item['description'], $item['sku']) === false) {
        $facts[] = 'SKU ' . $item['sku'];
    }
    return implode(' · ', $facts) . '. ' . $item['description'];
}

function discoveryMeta(array $properties): string {
    $result = '';
    foreach ($properties as $property=>$value) {
        if ($value !== '') $result .= '<meta property="' . $property . '" content="' . discoveryEscape($value) . '">' . "\n";
    }
    return $result;
}

function discoveryProduct(array $p): array {
    $tracked = ($p['stock_mode'] ?? 'tracked') !== 'unlimited';
    $quantity = max(0, (int)($p['stock_quantity'] ?? 0));
    $stock = !$tracked || $quantity > 0 || !empty($p['stock_available']);
    $variants = $p['variants'] ?? [];
    $available = static fn($v) => empty($v['sku']) ? $stock : (int)($v['stock_quantity'] ?? 0) > 0;
    $selection = null;
    foreach ($variants as $v) {
        if (!$selection || (!$available($selection) && $available($v))) $selection = $v;
    }
    $price = (float)($p['promotion_price'] ?? $p['sale_price'] ?? $p['price']);
    $image = $p['images'][0]['url'] ?? '';
    if ($selection) {
        $stock = $available($selection);
        if (!empty($selection['sku'])) {
            $tracked = true;
            $quantity = max(0, (int)($selection['stock_quantity'] ?? 0));
        }
        if (isset($selection['price'])) $price = (float)($selection['promotion_price'] ?? $selection['price']);
        $image = ($selection['image_url'] ?? '') ?: $image;
        foreach ($p['images'] ?? [] as $img) {
            if (isset($selection['image_ids'][0]) && $selection['image_ids'][0] === ($img['id'] ?? null)) $image = $img['url'];
        }
    }
    $description = shopProductSeoText($p['meta_description'] ?? '') ?: shopProductSeoText($p['short_description'] ?? '');
    $gtin = shopProductSeoValidGtin((string)($p['ean'] ?? ''));
    return [
        'id' => (string)$p['id'], 'url' => discoveryUrl($p), 'name' => shopProductSeoText($p['name']),
        'sku' => trim((string)(($selection['sku'] ?? '') ?: ($p['sku'] ?? ''))),
        'description' => $description ?: shopProductSeoText($p['name']),
        'image' => discoveryImageUrl($image),
        'brand' => shopProductSeoText($p['manufacturer_name'] ?? ''), 'gtin' => $gtin,
        'price' => number_format($price, 2, '.', ''), 'currency' => $p['currency'] ?? 'RON', 'available' => $stock,
        'quantity' => $tracked && $quantity > 0 ? $quantity : null,
        'category' => shopProductSeoText($p['category_name'] ?? ''),
    ];
}

function discoveryHtml(array $p, array $categories = []): string {
    $item = discoveryProduct($p);
    $url = $item['url'];
    $schema = [
        '@context' => 'https://schema.org', '@type' => 'Product', '@id' => $url . '#product',
        'url' => $url, 'name' => $item['name'], 'description' => $item['description'],
        'offers' => [
            '@type' => 'Offer', 'url' => $url, 'price' => $item['price'], 'priceCurrency' => $item['currency'],
            'availability' => 'https://schema.org/' . ($item['available'] ? 'InStock' : 'OutOfStock'),
            'seller' => ['@type' => 'OnlineStore', '@id'=>CUBIS_SITE . '/#store', 'name' => 'Cubis Shop', 'url'=>CUBIS_SITE . '/'],
        ],
    ];
    if ($item['image']) {
        $images = array_map('discoveryImageUrl', array_column($p['images'] ?? [], 'url'));
        $schema['image'] = array_values(array_unique(array_filter([$item['image'], ...$images])));
    }
    if ($item['sku']) $schema['sku'] = $item['sku'];
    if ($item['quantity'] !== null) {
        $schema['offers']['inventoryLevel'] = ['@type'=>'QuantitativeValue', 'value'=>$item['quantity'], 'unitCode'=>'C62'];
    }
    if ($item['brand']) $schema['brand'] = ['@type' => 'Brand', 'name' => $item['brand']];
    if ($item['gtin']) $schema['gtin' . strlen($item['gtin'])] = $item['gtin'];
    if ($item['category']) $schema['category'] = $item['category'];
    if ($model = shopProductSeoText($p['product_model'] ?? '')) $schema['model'] = $model;
    foreach (cubisCompatibleModels($p) as $compatible) {
        $schema['additionalProperty'][] = ['@type'=>'PropertyValue', 'name'=>'Compatibilitate', 'value'=>$compatible];
    }
    foreach (shopProductSeoCatalogSpecifications($p) as $spec) {
        if (mb_strtolower($spec['name'], 'UTF-8') === 'compatibilitate') continue;
        $schema['additionalProperty'][] = ['@type'=>'PropertyValue'] + $spec;
    }
    $html = file_get_contents(__DIR__ . '/produs.html');
    $title = shopProductSeoText($p['meta_title'] ?? '') ?: $item['name'] . ' | Cubis Shop';
    $snippet = discoverySnippet($item);
    $html = preg_replace_callback('~<title>.*?</title>~s', static fn() => '<title>' . discoveryEscape($title) . '</title>', $html, 1);
    $html = preg_replace_callback('~<meta name="description"[^>]*>~', static fn() =>
        '<meta name="description" content="' . discoveryEscape($snippet) . '">', $html, 1);
    $html = preg_replace_callback('~<link rel="canonical"[^>]*>~', static fn() =>
        '<link rel="canonical" href="' . discoveryEscape($url) . '">', $html, 1);
    $preview = [
        'og:type'=>'product', 'og:site_name'=>'Cubis Shop', 'og:locale'=>'ro_RO', 'og:url'=>$url,
        'og:title'=>$title, 'og:description'=>$snippet, 'og:image'=>$item['image'],
        'og:image:alt'=>$item['image'] !== '' ? $item['name'] : '',
        'product:retailer_item_id'=>$item['sku'], 'product:price:amount'=>$item['price'],
        'product:price:currency'=>$item['currency'], 'product:availability'=>$item['available'] ? 'in stock' : 'out of stock',
    ];
    $markup = discoveryMeta($preview);
    $markup .= '<link rel="alternate" type="text/plain" title="Fișa produsului în format text" href="'
        . discoveryEscape($url) . 'fisa.txt">' . "\n";
    $markup .= '<script id="cubis-product-schema" type="application/ld+json">'
        . json_encode($schema, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_THROW_ON_ERROR)
        . '</script>';
    $html = str_replace('</head>', $markup . "\n</head>", $html);
    return cubisRenderProduct($html, $p, $item, $categories);
}

// Use the paid home delivery option, never the free pickup price.
function discoveryDelivery(PDO $db): ?array {
    $row = $db->query('SELECT name, cost, free_above, eta_label FROM shop_shipping_methods
        WHERE is_active = 1 AND cost > 0 ORDER BY sort_order, name LIMIT 1')->fetch();
    if (!$row) return null;
    $delivery = ['service' => $row['name'], 'cost' => number_format((float)$row['cost'], 2, '.', '')];
    if ((float)$row['free_above'] > 0) $delivery['threshold'] = number_format((float)$row['free_above'], 2, '.', '');
    if (preg_match('/^(\d+)\s*[-–]\s*(\d+)\s*zile/iu', trim((string)$row['eta_label']), $days)) {
        $delivery['min'] = (int)$days[1];
        $delivery['max'] = (int)$days[2];
    }
    return $delivery;
}

// Ads uses the first product type for grouping. Keep the primary branch first,
// even when the editor also assigns parents or unrelated secondary categories.
function discoveryClassification(array $product, array $categories): array {
    $primary = (string)($product['category_id'] ?? '');
    $assigned = array_unique(array_merge([$primary], $product['category_ids'] ?? []));
    $paths = $ancestors = [];
    foreach ($assigned as $leaf) {
        $id = (string)$leaf;
        if ($id === '') continue;
        $trail = [];
        while ($id !== '') {
            // An inactive parent, a broken link or a cycle must not leak a private
            // category or turn a child into an unrelated top-level category.
            if (!isset($categories[$id]) || isset($trail[$id])) continue 2;
            $node = $categories[$id];
            $name = str_replace('>', '›', shopProductSeoText($node['name']));
            if ($name === '') continue 2;
            $trail[$id] = $name;
            $id = (string)($node['parent_id'] ?? '');
        }
        $paths[$leaf] = array_reverse($trail, true);
        $ancestors += array_slice($trail, 1, null, true);
    }
    $paths = array_diff_key($paths, $ancestors);
    // Stable ordering prevents a DB row-order change from moving a product between ads.
    ksort($paths, SORT_STRING);
    uasort($paths, static function(array $a, array $b) use ($primary): int {
        return (isset($b[$primary]) <=> isset($a[$primary])) ?: (count($b) <=> count($a));
    });
    $types = $labels = [];
    foreach ($paths as $path) {
        if (!$types) {
            foreach (array_slice($path, 0, 5) as $name) {
                $labels[] = mb_strlen($name) <= 100 ? $name
                    : mb_substr($name, 0, 90) . '… ' . substr(hash('sha256', $name), 0, 8);
            }
        }
        $type = implode(' > ', $path);
        if (mb_strlen($type) > 750) $type = rtrim(mb_substr($type, 0, 749), ' >') . '…';
        if (!in_array($type, $types, true)) $types[] = $type;
        if (count($types) === 5) break;
    }
    return ['product_types'=>$types, 'category_labels'=>$labels];
}

// All storefront listings, Merchant API and the XML feed share public rows and prices.
function discoveryCatalogProducts(PDO $db, array $config, array $ids): Generator {
    foreach (array_chunk($ids, 250) as $batch) {
        $stmt = $db->prepare(publicCatalogProductSelectSql() . ' WHERE p.is_active = 1 AND p.id IN ('
            . implode(',', array_fill(0, count($batch), '?')) . ') ORDER BY p.slug');
        $stmt->execute($batch);
        $rows = publicCatalogRows($db, $stmt->fetchAll(), $config);
        foreach (applyCatalogPromotionPrices($db, $rows, null) as $row) {
            if (empty($row['slug'])) continue;
            yield publicCatalogProductRow($row);
        }
    }
}

function discoveryOffers(PDO $db, array $config, array $ids): Generator {
    $delivery = discoveryDelivery($db);
    $categories = array_column(shopProductSeoCategories($db), null, 'id');
    foreach (discoveryCatalogProducts($db, $config, $ids) as $product) {
        $item = discoveryProduct($product);
        if (!$item['image'] || (float)$item['price'] <= 0) continue;
        $item += discoveryClassification($product, $categories);
        $item['delivery'] = $delivery;
        yield $item;
    }
}

function discoveryFeedItem(array $item): string {
    if (!$item['image'] || (float)$item['price'] <= 0) return '';
    $fields = [
        'g:id' => $item['id'], 'title' => mb_substr($item['name'], 0, 150),
        'description' => mb_substr($item['description'], 0, 5000), 'link' => $item['url'],
        'g:image_link' => $item['image'], 'g:price' => $item['price'] . ' ' . $item['currency'],
        'g:availability' => $item['available'] ? 'in_stock' : 'out_of_stock',
        'g:brand' => $item['brand'], 'g:gtin' => $item['gtin'],
    ];
    $result = '<item>';
    foreach ($fields as $tag => $value) {
        if ($value !== null && $value !== '') $result .= "<$tag>" . discoveryEscape((string)$value) . "</$tag>";
    }
    foreach ($item['product_types'] ?? [] as $type) {
        $result .= '<g:product_type>' . discoveryEscape($type) . '</g:product_type>';
    }
    foreach ($item['category_labels'] ?? [] as $level => $name) {
        $tag = 'g:custom_label_' . $level;
        $result .= "<$tag>" . discoveryEscape($name) . "</$tag>";
    }
    if ($d = $item['delivery'] ?? null) {
        $result .= '<g:shipping><g:country>RO</g:country><g:service>' . discoveryEscape($d['service'])
            . '</g:service><g:price>' . $d['cost'] . ' RON</g:price>';
        if (isset($d['min'])) {
            $result .= '<g:min_handling_time>0</g:min_handling_time><g:max_handling_time>0</g:max_handling_time>'
                . '<g:min_transit_time>' . $d['min'] . '</g:min_transit_time><g:max_transit_time>' . $d['max'] . '</g:max_transit_time>';
        }
        $result .= '</g:shipping>';
        if (isset($d['threshold'])) $result .= '<g:free_shipping_threshold><g:country>RO</g:country><g:price_threshold>'
            . $d['threshold'] . ' RON</g:price_threshold></g:free_shipping_threshold>';
    }
    return $result . "</item>\n";
}

function discoveryXml(PDO $db, array $config, bool $feed, int $page): string {
    $ids = array_keys(catalogRepresentativeProductIds($db));
    $xml = '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
    $pages = max(1, (int)ceil(count($ids) / 40000));
    if (!$feed && !$page && $pages > 1) {
        $xml .= '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
        for ($i = 1; $i <= $pages; ++$i) $xml .= '<sitemap><loc>' . CUBIS_SITE . "/sitemap-produse-$i.xml</loc></sitemap>\n";
        return $xml . '</sitemapindex>';
    }
    if ($page > $pages) throw new InvalidArgumentException();
    if (!$feed) $ids = array_slice($ids, max(0, $page - 1) * 40000, 40000);
    $xml .= $feed ? '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Cubis Shop</title><link>'
        . CUBIS_SITE . '/</link><description>Catalogul public Cubis Shop</description>'
        : '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
    if ($feed) {
        foreach (discoveryOffers($db, $config, $ids) as $item) $xml .= discoveryFeedItem($item);
        return $xml . '</channel></rss>';
    }
    foreach (array_chunk($ids, 250) as $batch) {
        $query = $db->prepare('SELECT p.slug FROM shop_products p WHERE p.is_active = 1 AND p.id IN (' . implode(',', array_fill(0, count($batch), '?')) . ') ORDER BY p.slug');
        $query->execute($batch);
        $rows = $query->fetchAll();
        foreach ($rows as $product) {
            if (empty($product['slug'])) continue;
            $xml .= '<url><loc>' . discoveryEscape(discoveryUrl($product)) . "</loc></url>\n";
        }
    }
    return $xml . '</urlset>';
}

// The same public URL inventory is also available to readers without XML support.
// Only parse the local sitemap or the XML built above, never a request-supplied URL.
function discoveryTextSitemap(string $xml): string {
    $map = simplexml_load_string($xml, SimpleXMLElement::class, LIBXML_NONET);
    if ($map === false || !in_array($map->getName(), ['sitemapindex', 'urlset'], true)) {
        throw new RuntimeException('Invalid sitemap');
    }
    $index = $map->getName() === 'sitemapindex';
    $text = '';
    foreach (($index ? $map->sitemap : $map->url) as $entry) {
        $url = trim((string)$entry->loc);
        if (!str_starts_with($url, CUBIS_SITE . '/') || preg_match('/[\x00-\x20]/', $url)) {
            throw new RuntimeException('Invalid public location');
        }
        $text .= ($index ? preg_replace('~\.xml$~D', '.txt', $url) : $url) . "\n";
    }
    return $text;
}

function discoverySitemapResponse(string $xml, string $path): string {
    if (str_ends_with($path, '.txt')) {
        header('Content-Type: text/plain; charset=utf-8');
        return discoveryTextSitemap($xml);
    }
    header('Content-Type: text/xml; charset=utf-8');
    return $xml;
}

if (defined('CUBIS_DISCOVERY_LIBRARY_ONLY')) return;
$path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
try {
    if ($path === '/sitemap.txt') {
        header('Cache-Control: no-cache, must-revalidate');
        echo discoverySitemapResponse(file_get_contents(__DIR__ . '/sitemap.xml'), $path);
        return;
    }
    define('CUBIS_SHOP_LIBRARY_ONLY', true);
    require_once (is_file(__DIR__ . '/shop-api/api.php') ? __DIR__ : dirname(__DIR__)) . '/shop-api/api.php';
    $config = shopConfig();
    $db = shopDb($config);
    if (in_array($path, ['/', '/index.html', '/magazin', '/magazin/', '/magazin.html', '/magazin/index.html'], true)) {
        $result = cubisRenderListing($db, $config, $path === '/' || $path === '/index.html', $_GET);
        header('Content-Type: text/html; charset=utf-8');
        if ($path === '/magazin' && !$_GET) {
            header('Link: </catalog-produse.txt>; rel="alternate"; type="text/plain", </ai-catalog.json>; rel="alternate"; type="application/json"');
        }
    } elseif (preg_match('~^/magazin/produs/([^/]+)(?:/fisa\.txt|/?)$~D', $path, $match)) {
        $slug = shopProductSeoSafeSlug(rawurldecode($match[1]));
        $product = findProduct($db, $slug, $config, true, false);
        if ($product['slug'] !== $slug) throw new InvalidArgumentException();
        $product = applyCatalogPromotionPrices($db, [$product], null)[0];
        $categories = shopProductSeoCategories($db);
        $url = discoveryUrl($product);
        if (str_ends_with($path, '/fisa.txt')) {
            $result = cubisProductText($product, $categories);
            header('Content-Type: text/plain; charset=utf-8');
            header('Link: <' . $url . '>; rel="canonical"');
        } else {
            $result = discoveryHtml($product, $categories);
            header('Content-Type: text/html; charset=utf-8');
            header('Link: <' . $url . 'fisa.txt>; rel="alternate"; type="text/plain"');
        }
    } elseif (preg_match('~^/catalog-produse(?:-([1-9]\d*))?\.txt$~D', $path, $match)) {
        $result = cubisCatalogText($db, $config, (int)($match[1] ?? 1));
        header('Content-Type: text/plain; charset=utf-8');
    } elseif (in_array($path, ['/ai-catalog.json', '/openai-products.jsonl', '/openai-products.jsonl.gz', '/openai-products-status.json'], true)) {
        $result = cubisCatalogExport($db, $config, $path);
        $type = str_ends_with($path, '.gz') ? 'application/gzip'
            : (str_ends_with($path, '.jsonl') ? 'application/x-ndjson; charset=utf-8' : 'application/json; charset=utf-8');
        header('Content-Type: ' . $type);
    } elseif (in_array($path, ['/sitemap-categorii.xml', '/sitemap-categorii.txt'], true)) {
        $result = discoverySitemapResponse(cubisCategorySitemap($db), $path);
    } elseif (preg_match('~^/sitemap-produse(?:-([1-9]\d*))?\.(?:xml|txt)$~D', $path, $match)) {
        $result = discoverySitemapResponse(discoveryXml($db, $config, false, (int)($match[1] ?? 0)), $path);
    } elseif ($path === '/google-products.xml') {
        $result = discoveryXml($db, $config, true, 0);
        header('Content-Type: application/xml; charset=utf-8');
    } else {
        throw new InvalidArgumentException();
    }
    header('Cache-Control: no-cache, must-revalidate');
    echo $result;
} catch (InvalidArgumentException $e) {
    http_response_code(404);
    header('Content-Type: text/html; charset=utf-8');
    header('X-Robots-Tag: noindex');
    readfile(__DIR__ . '/404.html');
} catch (Throwable $e) {
    error_log('[Cubis discovery] ' . get_class($e) . ' at ' . basename($e->getFile()) . ':' . $e->getLine());
    http_response_code(503);
    header('Retry-After: 120');
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Catalogul nu este disponibil momentan.';
}
