<?php
declare(strict_types=1);

// Public HTML only. Do not serialize whole database/API rows into the page.
function cubisServerShell(string $html): string {
    $nav = '<nav class="cs-native-header cs-container" aria-label="Navigare principală">'
        . '<a href="/"><img src="/shop-api/branding-api.php?favicon=1" width="32" height="32" alt="">Cubis Shop</a>'
        . '<a href="/magazin">Magazin</a><a href="/contact">Contact</a></nav>';
    $html = str_replace('<body ', '<body data-server-rendered ', $html);
    return preg_replace_callback('~<div data-site-header[^>]*>~', static fn($match) => $match[0] . $nav, $html, 1);
}

function cubisPrice(array $item): string {
    return number_format((float)$item['price'], 2, ',', '.') . ' ' . discoveryEscape($item['currency']);
}

function cubisStock(array $item): string {
    if (!$item['available']) return '<strong>Stoc epuizat</strong>';
    $count = $item['quantity'];
    $label = $count === null ? '' : '<small>' . $count . ($count === 1 ? ' bucată disponibilă' : ' bucăți disponibile') . '</small>';
    return '<strong>În stoc</strong> ' . $label;
}

function cubisTrailHtml(array $trail): string {
    $links = [];
    foreach ($trail as $index => $entry) {
        // Match breadcrumbMarkup before JavaScript loads, without changing the structured data.
        $name = $entry['name'];
        $parent = $index > 1 && $index === array_key_last($trail) ? $trail[$index - 1]['name'] : '';
        $label = $parent !== '' && str_starts_with($name, $parent . ' ') ? trim(substr($name, strlen($parent))) : $name;
        if ($label === '') $label = $name;
        $accessibleName = $label === $name ? '' : ' aria-label="' . discoveryEscape($name) . '"';
        $links[] = '<a href="' . discoveryEscape($entry['href']) . '"' . $accessibleName . '>' . discoveryEscape($label) . '</a>';
    }
    return implode(' ', $links);
}

function cubisProductDetails(array $product): string {
    // Preserve readable paragraph boundaries without injecting any rich text,
    // admin-provided handlers or styles into the HTML document.
    $source = (string)($product['description_html'] ?? '');
    $source = preg_replace('~<(script|style|iframe|template)\b[^>]*>.*?</\1\s*>~is', '', $source);
    $lines = preg_split('~<br\b[^>]*>|</(?:p|li|div|h[1-6]|tr|blockquote)>~i', str_replace(['</td>', '</th>'], ' ', $source));
    $paragraphs = '';
    foreach ($lines as $line) {
        $text = shopProductSeoText($line);
        if ($text !== '') $paragraphs .= '<p>' . discoveryEscape($text) . '</p>';
    }
    $content = '';
    if ($paragraphs !== '') {
        $title = shopProductSeoText($product['description_title'] ?? '') ?: 'Descriere';
        $content = '<section class="cs-rich-text"><h2>' . discoveryEscape($title) . '</h2>' . $paragraphs . '</section>';
    }
    $specs = array_filter(cubisPublicSpecifications($product),
        static fn($spec) => mb_strtolower($spec['name'], 'UTF-8') !== 'compatibilitate');
    foreach (['Compatibilitate'=>implode(', ', cubisCompatibleModels($product)), 'Model'=>$product['product_model'] ?? '',
              'Identificator'=>$product['product_identifier'] ?? ''] as $name=>$value) {
        $value = shopProductSeoText($value);
        if ($value !== '') $specs[] = compact('name', 'value');
    }
    if ($specs) {
        $content .= '<section class="cs-spec-group"><h2>Specificații și compatibilitate</h2><dl>';
        foreach ($specs as $spec) {
            $content .= '<div><dt>' . discoveryEscape($spec['name']) . '</dt><dd>' . discoveryEscape($spec['value']) . '</dd></div>';
        }
        $content .= '</dl></section>';
    }
    $questions = '';
    foreach ($product['questions'] ?? [] as $row) {
        $q = shopProductSeoText($row['question'] ?? '');
        $a = shopProductSeoText($row['answer'] ?? '');
        if ($q !== '' && $a !== '') $questions .= '<h3>' . discoveryEscape($q) . '</h3><p>' . discoveryEscape($a) . '</p>';
    }
    if ($questions !== '') $content .= '<section><h2>Întrebări și răspunsuri</h2>' . $questions . '</section>';
    return $content !== '' ? '<div class="cs-native-info" data-server-details>' . $content . '</div>' : '';
}

function cubisBreadcrumbData(array $trail): string {
    $list = [];
    foreach ($trail as $entry) {
        $list[] = ['@type'=>'ListItem', 'position'=>count($list)+1, 'name'=>$entry['name'], 'item'=>CUBIS_SITE . $entry['href']];
    }
    return '<script type="application/ld+json" data-gt-breadcrumb-schema>'
        . json_encode(['@context'=>'https://schema.org','@type'=>'BreadcrumbList','itemListElement'=>$list],
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_THROW_ON_ERROR) . '</script>';
}

function cubisRenderProduct(string $html, array $p, array $item, array $categories): string {
    $trail = shopProductSeoTrail($p, $categories);
    $crumbs = cubisBreadcrumbData($trail);
    $name = discoveryEscape($item['name']);
    $subtitle = shopProductSeoText($p['short_description'] ?? '') ?: $item['category'];
    $manufacturer = trim((string)($p['manufacturer_id'] ?? '')) ?: $item['brand'];
    $brand = $item['brand'] !== '' ? '<a href="/magazin?manufacturer=' . rawurlencode($manufacturer) . '">Producător: ' . discoveryEscape($item['brand']) . '</a>' : '';
    $image = $item['image'] !== '' ? 'src="' . discoveryEscape($item['image']) . '" alt="' . $name . '" fetchpriority="high"' : 'alt="" hidden';
    return strtr(cubisServerShell($html), [
        '</head>' => $crumbs . '</head>',
        'data-product-breadcrumb></nav>' => 'data-product-breadcrumb>' . cubisTrailHtml($trail) . '</nav>',
        '<noscript data-static-product></noscript>' => '',
        '<div><strong>Încărcăm produsul din catalog</strong><p>Verificăm imaginile, prețul și disponibilitatea actuală.</p></div>' => '',
        'data-product-loading aria-live' => 'data-product-loading hidden aria-live',
        'data-product-detail hidden>' => 'data-product-detail>',
        'data-product-image src="" alt=""' => 'data-product-image ' . $image,
        'data-product-sku></span>' => 'data-product-sku>' . ($item['sku'] ? 'SKU: ' . discoveryEscape($item['sku']) : '') . '</span>',
        'data-product-brand></span>' => 'data-product-brand>' . $brand . '</span>',
        'data-product-title>Produs Cubis Shop</h1>' => 'data-product-title>' . $name . '</h1>',
        'data-product-subtitle></p>' => 'data-product-subtitle>' . discoveryEscape($subtitle) . '</p>',
        'data-product-price></div>' => 'data-product-price><strong>' . cubisPrice($item) . '</strong></div>',
        'class="cs-product-stock" data-product-stock></div>' => 'class="cs-product-stock' . ($item['available'] ? '' : ' is-out')
            . '" data-product-stock>' . cubisStock($item) . '</div>',
        '<section class="cs-product-info"' => cubisProductDetails($p) . '<section class="cs-product-info"',
    ]);
}

function cubisCatalogUrl(?array $category, int $page = 1): string {
    $query = [];
    if ($category) $query['category'] = $category['slug'] ?: $category['id'];
    if ($page > 1) $query['page'] = $page;
    return '/magazin' . ($query ? '?' . http_build_query($query, '', '&', PHP_QUERY_RFC3986) : '');
}

function cubisNativeCard(array $product, array $item): string {
    $name = discoveryEscape($item['name']);
    $url = discoveryEscape($item['url']);
    $photo = $item['image'] !== '' ? '<img class="cs-product-card__image" loading="lazy" decoding="async" width="360" height="300" src="'
        . discoveryEscape($item['image']) . '" alt="' . $name . '">' : '';
    $summary = shopProductSeoExcerpt($product['short_description'] ?? '', 130);
    return '<article class="cs-product-card cs-native-card">'
        . '<div class="cs-product-card__media"><a href="' . $url . '" aria-label="' . $name . '">' . $photo . '</a></div>'
        . '<div class="cs-product-card__body"><p class="cs-product-card__compatibility">' . discoveryEscape($item['category']) . '</p>'
        . '<a class="cs-product-card__title" href="' . $url . '">' . $name . '</a>'
        . ($summary ? '<p class="cs-product-card__description">' . discoveryEscape($summary) . '</p>' : '')
        . '<div class="cs-product-card__price"><strong>' . cubisPrice($item) . '</strong></div>'
        . '<div class="cs-native-stock' . ($item['available'] ? '' : ' is-out') . '">' . cubisStock($item) . '</div></div></article>';
}

// Name the store once and reuse the seller ID on product offers. Resolve the
// public artwork from the admin's current manifest, without an extra HTTP request.
function cubisHomeEntities(): array {
    $root = is_file(__DIR__ . '/shop-api/branding.php') ? __DIR__ : dirname(__DIR__);
    if (is_file($root . '/shop-api/branding.php')) require_once $root . '/shop-api/branding.php';
    $logo = class_exists('CubisBranding') ? CubisBranding::logoUrl() : CUBIS_SITE . '/assets/cubis-shop-logo.png';
    return [
        ['@type'=>'OnlineStore', '@id'=>CUBIS_SITE . '/#store', 'name'=>'Cubis Shop',
         'url'=>CUBIS_SITE . '/', 'logo'=>$logo, 'areaServed'=>'RO',
         'contactPoint'=>['@type'=>'ContactPoint','contactType'=>'customer support',
                          'url'=>CUBIS_SITE . '/contact','availableLanguage'=>'ro']],
        ['@type'=>'WebSite', '@id'=>CUBIS_SITE . '/#website', 'name'=>'Cubis Shop',
         'url'=>CUBIS_SITE . '/', 'inLanguage'=>'ro-RO', 'publisher'=>['@id'=>CUBIS_SITE . '/#store']],
    ];
}

function cubisListingHead(string $html, string $url, string $title, string $description, array $entities,
                         string $image, string $extra = '', bool $index = true): string {
    $markup = $index ? '<meta name="robots" content="index, follow, max-image-preview:large">'
        : '<meta name="robots" content="noindex, follow">';
    $markup .= "\n" . discoveryMeta(['og:type'=>'website','og:locale'=>'ro_RO','og:site_name'=>'Cubis Shop',
        'og:url'=>$url,'og:title'=>$title,'og:description'=>$description,'og:image'=>$image]);
    if ($entities) {
        $markup .= '<script type="application/ld+json" data-cubis-entities>'
            . json_encode(['@context'=>'https://schema.org','@graph'=>$entities],
                JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_THROW_ON_ERROR) . '</script>';
    }
    // Both listing templates provide one canonical URL, one title and one description.
    return preg_replace_callback('~<title>.*?</title>|<meta name="description"[^>]*>|<link rel="canonical"[^>]*>|</head>~s',
        static fn($match) => match (true) {
            str_starts_with($match[0], '<title>') => '<title>' . discoveryEscape($title) . '</title>',
            str_starts_with($match[0], '<meta ') => '<meta name="description" content="' . discoveryEscape($description) . '">',
            str_starts_with($match[0], '<link ') => '<link rel="canonical" href="' . discoveryEscape($url) . '">',
            default => $markup . $extra . "\n</head>",
        }, $html);
}

function cubisCardList(array $ids, array $cards): string {
    $out = '';
    foreach ($ids as $id) $out .= $cards[$id] ?? '';
    return $out ?: '<div class="cs-empty-state">Nu există produse disponibile în această categorie.</div>';
}

// A single pass through category assignments, including secondary ones. Load full
// public rows only for the current page or the two home rails, even for large shops.
function cubisListingIndex(PDO $db, array $categories, ?array $selected, bool $home): array {
    $visible = catalogRepresentativeProductIds($db);
    $popularity = $created = $used = $matches = [];
    $query = $db->query('SELECT p.id, p.category_id, p.view_count, p.created_at, pc.category_id AS assigned
        FROM shop_products p LEFT JOIN shop_product_categories pc ON pc.product_id = p.id WHERE p.is_active = 1');
    foreach ($query as $row) {
        $id = $row['id'];
        if (!isset($visible[$id])) continue;
        if ($home) {
            $popularity[$id] = (int)$row['view_count'];
            $created[$id] = $row['created_at'];
        }
        foreach (array_unique([$row['category_id'], $row['assigned']]) as $categoryId) {
            $visited = [];
            while (isset($categories[$categoryId]) && !isset($visited[$categoryId])) {
                $visited[$categoryId] = $used[$categoryId] = true;
                if ($selected && (string)$categoryId === (string)$selected['id']) $matches[$id] = true;
                $categoryId = $categories[$categoryId]['parent_id'];
            }
        }
    }
    $ids = array_keys($selected ? array_intersect_key($visible, $matches) : $visible);
    $rails = [];
    if ($home) {
        foreach (['featured'=>$popularity, 'new'=>$created] as $key=>$values) {
            $ordered = $ids;
            usort($ordered, static fn($a,$b) => ($values[$b] ?? null) <=> ($values[$a] ?? null));
            $rails[$key] = array_slice($ordered, 0, 20);
        }
    }
    return [$ids, array_intersect_key($categories, $used), $rails];
}

function cubisCategorySitemap(PDO $db): string {
    $categories = array_column(shopProductSeoCategories($db), null, 'id');
    [, $used] = cubisListingIndex($db, $categories, null, false);
    $xml = '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
    ksort($used);
    foreach ($used as $category) {
        $xml .= '<url><loc>' . discoveryEscape(CUBIS_SITE . cubisCatalogUrl($category)) . "</loc></url>\n";
    }
    return $xml . '</urlset>';
}

function cubisCategoryLinks(array $categories, ?array $selected, bool $home, int $count): string {
    $links = '';
    $parent = (string)($selected['id'] ?? '');
    foreach ($categories as $category) {
        if ((string)($category['parent_id'] ?? '') !== $parent) continue;
        $name = discoveryEscape(shopProductSeoText($category['name']));
        $links .= '<a href="' . discoveryEscape(cubisCatalogUrl($category)) . '">'
            . ($selected ? $name : '<strong>' . $name . '</strong>') . '</a>';
    }
    if ($home) return $links;
    if ($selected) {
        return $links ? '<a href="' . discoveryEscape(cubisCatalogUrl($selected)) . '" aria-current="page">Toate (' . $count . ')</a>' . $links : '';
    }
    return $links ? '<nav class="cs-native-links" aria-label="Categorii de produse" data-server-categories>' . $links . '</nav>' : '';
}

function cubisRenderListing(PDO $db, array $config, bool $home, array $params): string {
    $categories = array_column(shopProductSeoCategories($db), null, 'id');
    $selected = null;
    $key = is_string($params['category'] ?? null) ? trim($params['category']) : '';
    if (!$home && $key !== '') {
        $selected = $categories[$key] ?? array_column($categories, null, 'slug')[$key]
            ?? array_column($categories, null, 'name')[$key] ?? null;
        if (!$selected) throw new InvalidArgumentException('Unknown category');
    }
    [$ids, $used, $rails] = cubisListingIndex($db, $categories, $selected, $home);
    $pages = max(1, (int)ceil(count($ids) / 25));
    $page = $home ? 1 : max(1, (int)filter_var($params['page'] ?? 1, FILTER_VALIDATE_INT));
    if ($page > $pages) throw new InvalidArgumentException('Unknown catalog page');
    $current = $home ? array_unique(array_merge(...array_values($rails))) : array_slice($ids, ($page - 1) * 25, 25);
    $cards = $items = [];
    foreach (discoveryCatalogProducts($db, $config, $current) as $p) {
        $items[$p['id']] = discoveryProduct($p);
        $cards[$p['id']] = cubisNativeCard($p, $items[$p['id']]);
    }
    uasort($used, static fn($a, $b) => strnatcasecmp($a['name'], $b['name']));
    $links = cubisCategoryLinks($used, $selected, $home, count($ids));
    if ($home) {
        $html = cubisServerShell(file_get_contents(__DIR__ . '/index.html'));
        $entities = cubisHomeEntities();
        $html = cubisListingHead($html, CUBIS_SITE . '/', 'Cubis Shop | Piese pentru trotinete și accesorii foto-video',
            'Piese pentru trotinete electrice și accesorii pentru camere foto și video, ceasuri, console și laptopuri. Verifică modelul compatibil, prețul și stocul.',
            $entities, $entities[0]['logo']);
        $html = strtr($html, [
            'aria-labelledby="departments-title" hidden>' => 'aria-labelledby="departments-title"' . ($links ? '' : ' hidden') . '>',
            'data-home-categories></div>' => 'data-home-categories>' . $links . '</div>',
        ]);
        return preg_replace_callback('~(data-home-(featured|new)\b[^>]*>)<div class="cs-loading-card">[^<]*</div>~',
            static fn($m) => $m[1] . cubisCardList($rails[$m[2]], $cards), $html);
    }
    $html = cubisServerShell(file_get_contents(__DIR__ . '/magazin.html'));
    $path = shopProductSeoTrail(['category_id'=>$selected['id'] ?? ''], $categories);
    $title = $selected ? shopProductSeoText(end($path)['name']) : 'Magazin';
    $heading = discoveryEscape($title);
    $intro = [];
    if ($selected) {
        $words = explode(' ', $title, 2);
        if (isset($words[1])) $heading = discoveryEscape($words[0]) . ' <span>' . discoveryEscape($words[1]) . '</span>';
        $query = $db->prepare('SELECT description FROM shop_categories WHERE id = ? AND is_active = 1');
        $query->execute([$selected['id']]);
        $intro = [
            'class="cs-catalog-hero"' => 'class="cs-catalog-hero has-category"',
            'data-category-count></span>' => 'data-category-count>' . (count($ids) === 1 ? '1 produs' : count($ids) . ' produse') . '</span>',
            'data-category-description></p>' => 'data-category-description>' . discoveryEscape(trim((string)$query->fetchColumn())) . '</p>',
            'data-category-links></nav>' => 'data-category-links>' . $links . '</nav>',
        ];
    }
    $canonical = CUBIS_SITE . cubisCatalogUrl($selected, $page);
    $paging = '';
    foreach ([-1=>'Pagina anterioară', 1=>'Pagina următoare'] as $step=>$label) {
        $other = $page + $step;
        if ($other < 1 || $other > $pages) continue;
        $paging .= '<a href="' . discoveryEscape(cubisCatalogUrl($selected, $other)) . '">' . $label . '</a>';
    }
    $titlePage = ($selected ? $title : 'Toate produsele') . ($page > 1 ? ' · Pagina ' . $page : '');
    $range = count($ids) ? (($page - 1) * 25 + 1) . '–' . min($page * 25, count($ids)) . ' din ' . count($ids) : '0';
    $trail = '<a href="/">Acasă</a><span aria-current="page">Magazin</span>';
    $breadcrumbs = $selected ? cubisTrailHtml($path) : $trail;
    $index = $ids && !isset($params['q']) && !isset($params['manufacturer']) && !isset($params['brand']) && !isset($params['compatibility']);
    $label = $selected ? end($path)['name'] : 'Piese și accesorii';
    $description = $label . ' la Cubis Shop. ' . (count($ids) === 1 ? 'Un produs' : count($ids) . ' produse')
        . ' în catalog.' . ($pages > 1 ? " Pagina $page din $pages." : '')
        . ' Verifică prețul, stocul și compatibilitatea cu modelul tău.';
    $entries = [];
    $image = '';
    foreach ($current as $id) {
        if (!isset($items[$id])) continue;
        $item = $items[$id];
        if ($image === '') $image = $item['image'];
        $entries[] = ['@type'=>'ListItem', 'position'=>count($entries)+1, 'url'=>$item['url'], 'name'=>$item['name']];
    }
    $entities = $index ? [[
        '@type'=>'CollectionPage', '@id'=>$canonical . '#catalog', 'url'=>$canonical,
        'name'=>$titlePage, 'inLanguage'=>'ro-RO', 'isPartOf'=>['@id'=>CUBIS_SITE . '/#website'],
        'mainEntity'=>['@type'=>'ItemList', 'numberOfItems'=>count($entries), 'itemListElement'=>$entries],
    ]] : [];
    $extra = cubisBreadcrumbData($path);
    if (!$selected && $page === 1 && $index) {
        $extra .= '<link rel="alternate" type="text/plain" href="/catalog-produse.txt">'
            . '<link rel="alternate" type="application/json" href="/ai-catalog.json">';
    }
    $html = cubisListingHead($html, $canonical, $titlePage . ' | Cubis Shop', $description, $entities, $image, $extra, $index);
    return strtr($html, $intro + [
        $trail => $breadcrumbs,
        'id="catalog-page-title">Magazin</h1>' => 'id="catalog-page-title"' . ($selected ? ' class="is-category"' : '') . '>' . $heading . '</h1>',
        '<div class="cs-catalog-layout"' => ($selected ? '' : $links) . '<div class="cs-catalog-layout"',
        'data-results-range>0 produse' => 'data-results-range>' . $range . ' produse',
        '<div class="cs-loading-card">Se încarcă produsele din API…</div>' => cubisCardList($current, $cards),
        'aria-label="Paginare catalog"></nav>' => 'aria-label="Paginare catalog">' . $paging . '</nav>',
    ]);
}
