<?php
declare(strict_types=1);

function normalizedSearchText(mixed $value): string {
    $text = strtr((string)$value, [
        'ă'=>'a','â'=>'a','î'=>'i','ș'=>'s','ş'=>'s','ț'=>'t','ţ'=>'t',
        'Ă'=>'a','Â'=>'a','Î'=>'i','Ș'=>'s','Ş'=>'s','Ț'=>'t','Ţ'=>'t',
    ]);
    if (function_exists('iconv')) {
        $ascii = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $text);
        if ($ascii !== false) $text = $ascii;
    }
    return trim(preg_replace('/[^a-z0-9]+/', ' ', strtolower($text)) ?? '');
}

function normalizedProductIdentifier(mixed $value): string {
    return strtoupper(str_replace(' ', '', normalizedSearchText($value)));
}

function productIdentifierValues(array $row, bool $internal = true): array {
    $codes = [$row['sku'] ?? '', ...explode(',', (string)($row['search_variant_skus'] ?? ''))];
    if ($internal) array_push($codes, $row['supplier_product_code'] ?? '', $row['ean'] ?? '');
    return array_values(array_filter(array_map('normalizedProductIdentifier', $codes), 'strlen'));
}

function productSearchWords(string $value): array {
    $value = preg_replace('/\b([a-z]+)-(?=[a-z]*\d)/i', '$1', $value);
    $value = preg_replace('/\b([a-z]|insta) (?=\d)/', '$1', normalizedSearchText($value));
    return explode(' ', preg_replace('/\b(lp|en) (?=[a-z]+\d)/', '$1', $value));
}

function productSearchQuery(string $raw): array {
    $query = trim($raw);
    if (preg_match('~^(?:[a-z]+:|/|(?:www\.)?cubisshop\.ro/)~i', $query)) {
        $valid = preg_match('~^(?:(?:https?://)?(?:(?:www\.)?cubisshop\.ro|(?:localhost|127\.0\.0\.1)(?::\d+)?))?/magazin/produs/([^/?#]+)/?(?:[?#].*)?$~i', $query, $parts);
        return ['slug' => $valid ? strtolower(rawurldecode($parts[1])) : ''];
    }
    $ignored = explode(' ', 'de la cu si sau in pe din pentru un o al ale pt compatibil compatibila compatibile');
    return [
        'text' => normalizedSearchText($query),
        'id' => normalizedProductIdentifier($query),
        'terms' => array_diff(array_unique(productSearchWords($query)), $ignored, ['']),
    ];
}

function productSearchFieldScore(array $words, string $term): int {
    static $aliases = null;
    if ($aliases === null) {
        $aliases = [];
        foreach ([
            'incarcator incarcatoare charger', 'acumulator acumulatori baterie baterii',
            'cauciuc cauciucuri anvelopa anvelope pneu', 'controller controler',
            'trotineta trotinete', 'frana frane', 'maneta manete', 'husa huse',
            'cablu cabluri', 'adaptor adaptoare', 'card carduri', 'ceas ceasuri',
        ] as $group) {
            foreach (explode(' ', $group) as $word) $aliases[$word] = $group;
        }
    }
    if (in_array($term, $words, true)) return 4;
    $prefix = $term !== 'pro' && preg_match('/^[a-z]{3,}$/', $term);
    $best = 0;
    foreach ($words as $word) {
        if (isset($aliases[$term]) && ($aliases[$word] ?? null) === $aliases[$term]) return 3;
        if ($prefix && str_starts_with($word, $term)) $best = 2;
    }
    return $best;
}

function productMatchScore(array $row, array $query, bool $internal): float {
    if (isset($query['slug'])) {
        return $query['slug'] !== '' && strtolower($row['slug'] ?? '') === $query['slug'] ? 1000000 : 0;
    }
    $manager = $internal && !empty($query['manager']);
    $codes = productIdentifierValues($row, $internal);
    if ($manager) {
        foreach (['smartbill_sku', 'product_identifier', 'supplier_external_id'] as $key) {
            $code = normalizedProductIdentifier($row[$key] ?? '');
            if ($code !== '') $codes[] = $code;
        }
    }
    if (in_array($query['id'], $codes, true)) return 1000000;
    if (!$query['terms']) return 0;
    $skus = $manager ? $codes : productIdentifierValues($row, false);
    if ($manager && strlen($query['id']) >= 2) {
        if ($query['text'] === normalizedSearchText($row['slug'] ?? '')) return 950;
        foreach ($codes as $code) {
            if (str_starts_with($code, $query['id'])) return 850;
        }
        foreach ($codes as $code) {
            if (strlen($query['id']) >= 3 && str_contains($code, $query['id'])) return 800;
        }
    }
    foreach ($skus as $sku) {
        if (strlen($query['id']) >= 4 && str_ends_with($sku, $query['id'])) return 800;
    }
    $name = normalizedSearchText($row['name'] ?? '');
    $score = $name === $query['text'] ? 500 : (str_contains($name, $query['text']) ? 100 : 0);
    $fields = [];
    foreach (['name'=>6, 'product_model'=>6, 'manufacturer_name'=>5, 'search_brand_names'=>5, 'search_short_description'=>2] as $key=>$weight) {
        if (empty($row[$key])) continue;
        $words = productSearchWords($row[$key]);
        if ($manager && $weight > 2 && str_contains($row[$key], '-')) {
            $words = array_merge($words, explode(' ', normalizedSearchText($row[$key])));
        }
        $fields[] = [$words, $weight];
    }
    if ($manager && count($query['terms']) > 1) {
        // Keep individual code segments searchable alongside a name, e.g. "cablu AX 07".
        $segments = implode(' ', array_map(static fn($field) => (string)($row[$field] ?? ''), [
            'sku', 'search_variant_skus', 'smartbill_sku', 'product_identifier', 'supplier_product_code', 'supplier_external_id',
        ]));
        $fields[] = [explode(' ', normalizedSearchText($segments)), 5];
    }
    foreach ($query['terms'] as $term) {
        $best = 0;
        foreach ($fields as [$words, $weight]) {
            $best = max($best, $weight * productSearchFieldScore($words, $term));
            if ($manager && !$best && $weight > 2 && preg_match('/^[a-z]{2}$/', $term)) {
                foreach ($words as $word) if (str_starts_with($word, $term)) { $best = $weight; break; }
            }
        }
        if ($manager && strlen($term) >= 3) {
            foreach ($codes as $code) if (str_contains($code, strtoupper($term))) $best = max($best, 20);
        } elseif (strlen($term) >= 4) {
            foreach ($skus as $sku) if (str_ends_with($sku, strtoupper($term))) $best = max($best, 20);
        }
        if (!$best) return 0;
        $score += $best;
    }
    return $score;
}

function productSemanticSearchScore(array $row, string $query): float {
    return productMatchScore($row, productSearchQuery($query), true);
}

function productManagerSearchRows(array $rows, string $query, bool $internal = true, ?string $managerSort = null): array {
    if (trim($query) === '') return $rows;
    if ($managerSort !== null) {
        $query = preg_replace('/^\s*(?:sku|ean|cod)\s*:\s*/i', '', $query);
    }
    $parsed = productSearchQuery($query);
    $parsed['manager'] = $managerSort !== null;
    $matches = $exact = [];
    foreach ($rows as $row) {
        $score = productMatchScore($row, $parsed, $internal);
        if ($score <= 0) continue;
        $row['_search_score'] = $score;
        if ($score === 1000000.0) $exact[] = $row;
        else $matches[] = $row;
    }
    if ($exact) return $exact;
    // Explicit manager sorting already orders the candidates before pagination.
    if ($managerSort === null || $managerSort === 'default') {
        usort($matches, static fn($a, $b) => $b['_search_score'] <=> $a['_search_score']);
    }
    return $matches;
}
