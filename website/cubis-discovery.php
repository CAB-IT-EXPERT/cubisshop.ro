<?php
declare(strict_types=1);

// Read-only public catalog endpoints. The server and browser use the same product template.
const CUBIS_SITE = 'https://cubisshop.ro';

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

function discoveryProduct(array $p): array {
    $stock = ($p['stock_mode'] ?? '') === 'unlimited' || (int)($p['stock_quantity'] ?? 0) > 0;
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
        if (isset($selection['price'])) $price = (float)($selection['promotion_price'] ?? $selection['price']);
        $image = ($selection['image_url'] ?? '') ?: $image;
        foreach ($p['images'] as $img) {
            if (isset($selection['image_ids'][0]) && $selection['image_ids'][0] === $img['id']) $image = $img['url'];
        }
    }
    $description = shopProductSeoText($p['meta_description'] ?? '') ?: shopProductSeoText($p['short_description'] ?? '');
    $gtin = shopProductSeoValidGtin((string)($p['ean'] ?? ''));
    return [
        'id' => (string)$p['id'], 'url' => discoveryUrl($p), 'name' => shopProductSeoText($p['name']),
        'sku' => (string)(($selection['sku'] ?? '') ?: ($p['sku'] ?? '')),
        'description' => $description ?: shopProductSeoText($p['name']),
        'image' => discoveryImageUrl($image),
        'brand' => shopProductSeoText($p['manufacturer_name'] ?? ''), 'gtin' => $gtin,
        'price' => number_format($price, 2, '.', ''), 'currency' => $p['currency'] ?? 'RON', 'available' => $stock,
        'category' => shopProductSeoText($p['category_name'] ?? ''),
    ];
}

function discoveryHtml(array $p): string {
    $item = discoveryProduct($p);
    $url = $item['url'];
    $schema = [
        '@context' => 'https://schema.org', '@type' => 'Product', '@id' => $url . '#product',
        'url' => $url, 'name' => $item['name'], 'description' => $item['description'],
        'offers' => [
            '@type' => 'Offer', 'url' => $url, 'price' => $item['price'], 'priceCurrency' => $item['currency'],
            'availability' => 'https://schema.org/' . ($item['available'] ? 'InStock' : 'OutOfStock'),
            'seller' => ['@type' => 'Organization', 'name' => 'Cubis Shop'],
        ],
    ];
    if ($item['image']) $schema['image'] = [$item['image']];
    if ($item['sku']) $schema['sku'] = $item['sku'];
    if ($item['brand']) $schema['brand'] = ['@type' => 'Brand', 'name' => $item['brand']];
    if ($item['gtin']) $schema['gtin' . strlen($item['gtin'])] = $item['gtin'];
    $html = file_get_contents(__DIR__ . '/produs.html');
    $title = shopProductSeoText($p['meta_title'] ?? '') ?: $item['name'] . ' | Cubis Shop';
    $html = preg_replace_callback('~<title>.*?</title>~s', static fn() => '<title>' . discoveryEscape($title) . '</title>', $html, 1);
    $html = preg_replace_callback('~<meta name="description"[^>]*>~', static fn() =>
        '<meta name="description" content="' . discoveryEscape($item['description']) . '">', $html, 1);
    $html = preg_replace_callback('~<link rel="canonical"[^>]*>~', static fn() =>
        '<link rel="canonical" href="' . discoveryEscape($url) . '">', $html, 1);
    $markup = '<script id="cubis-product-schema" type="application/ld+json">'
        . json_encode($schema, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_THROW_ON_ERROR)
        . '</script>';
    $html = str_replace('</head>', $markup . "\n</head>", $html);
    $fallback = '<article><h1>' . discoveryEscape($item['name']) . '</h1><p>' . discoveryEscape($item['description'])
        . '</p><p>' . discoveryEscape($item['price'] . ' ' . $item['currency']) . ' · ' . ($item['available'] ? 'În stoc' : 'Stoc epuizat') . '</p>';
    if ($item['image']) $fallback .= '<img src="' . discoveryEscape($item['image']) . '" alt="' . discoveryEscape($item['name']) . '">';
    return str_replace('<noscript data-static-product></noscript>', '<noscript data-static-product>' . $fallback . '</article></noscript>', $html);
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

// Both Merchant API and the XML fallback consume this exact public inventory.
function discoveryOffers(PDO $db, array $config, array $ids): Generator {
    $delivery = discoveryDelivery($db);
    foreach (array_chunk($ids, 250) as $batch) {
        $stmt = $db->prepare(publicCatalogProductSelectSql() . ' WHERE p.is_active = 1 AND p.id IN ('
            . implode(',', array_fill(0, count($batch), '?')) . ') ORDER BY p.slug');
        $stmt->execute($batch);
        $rows = publicCatalogRows($db, $stmt->fetchAll(), $config);
        foreach (applyCatalogPromotionPrices($db, $rows, null) as $row) {
            if (empty($row['slug'])) continue;
            $item = discoveryProduct(publicCatalogProductRow($row));
            if (!$item['image'] || (float)$item['price'] <= 0) continue;
            $item['delivery'] = $delivery;
            yield $item;
        }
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
        'g:product_type' => $item['category'] ?? '',
    ];
    $result = '<item>';
    foreach ($fields as $tag => $value) {
        if ($value !== null && $value !== '') $result .= "<$tag>" . discoveryEscape((string)$value) . "</$tag>";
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

if (defined('CUBIS_DISCOVERY_LIBRARY_ONLY')) return;
$path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once (is_file(__DIR__ . '/shop-api/api.php') ? __DIR__ : dirname(__DIR__)) . '/shop-api/api.php';
try {
    $config = shopConfig();
    $db = shopDb($config);
    if (preg_match('~^/magazin/produs/([^/]+)/?$~D', $path, $match)) {
        $slug = shopProductSeoSafeSlug(rawurldecode($match[1]));
        $product = findProduct($db, $slug, $config, true, false);
        if ($product['slug'] !== $slug) throw new InvalidArgumentException();
        $result = discoveryHtml(applyCatalogPromotionPrices($db, [$product], null)[0]);
        header('Content-Type: text/html; charset=utf-8');
    } elseif (preg_match('~^/sitemap-produse(?:-([1-9]\d*))?\.xml$~D', $path, $match) || $path === '/google-products.xml') {
        $result = discoveryXml($db, $config, $path === '/google-products.xml', (int)($match[1] ?? 0));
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
