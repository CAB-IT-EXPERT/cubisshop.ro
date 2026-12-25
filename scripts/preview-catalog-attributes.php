<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/shop-api/product-page-service.php';

// Only static files on the shop's own host. Loading publicProduct would record
// a view and could trigger a stock refresh on every visit to the filter page.
function previewCatalogFiles(array $paths, int $deadline): array {
    $files = [];
    $pool = curl_multi_init();
    foreach (array_chunk($paths, 6, true) as $batch) {
        $timeout = (int)(($deadline - hrtime(true)) / 1000000);
        if ($timeout < 1) break;
        $handles = [];
        foreach ($batch as $key => $path) {
            $handle = curl_init('https://cubisshop.ro' . $path);
            curl_setopt_array($handle, [
                CURLOPT_RETURNTRANSFER=>true, CURLOPT_FAILONERROR=>true, CURLOPT_ENCODING=>'',
                CURLOPT_CONNECTTIMEOUT_MS=>min(1000, $timeout), CURLOPT_TIMEOUT_MS=>$timeout,
                CURLOPT_FOLLOWLOCATION=>false, CURLOPT_HTTPHEADER=>['Cache-Control: no-cache'],
            ]);
            $handles[$key] = $handle;
            curl_multi_add_handle($pool, $handle);
        }
        do {
            $status = curl_multi_exec($pool, $running);
            if ($status !== CURLM_OK || !$running) break;
            if (curl_multi_select($pool, 0.1) === -1) usleep(1000);
        } while (hrtime(true) < $deadline);
        foreach ($handles as $key => $handle) {
            if (curl_getinfo($handle, CURLINFO_RESPONSE_CODE) === 200 && !curl_errno($handle)) {
                $files[$key] = curl_multi_getcontent($handle);
            }
            curl_multi_remove_handle($pool, $handle);
        }
    }
    return $files;
}

function previewCatalogAttributes(?callable $read = null): array {
    $read ??= previewCatalogFiles(...);
    // Stay within the storefront's 2.5 second configuration timeout.
    $deadline = hrtime(true) + 2000000000;
    $feed = $read(['/ai-catalog.json'], $deadline);
    $data = json_decode($feed[0] ?? '', true);
    if (!is_array($data['products'] ?? null)) return ['specifications'=>null];

    // Older feeds capped each product at 16. Only those at the old boundary
    // can need a supplement. New feeds and short records need one request total.
    $products = $data['products'];
    $incomplete = false;
    if (($data['specifications_limit'] ?? 16) === 16) {
        $paths = [];
        foreach ($products as $i => $product) {
            if (count((array)($product['specifications'] ?? [])) !== 16) continue;
            if (!preg_match('~^https://cubisshop\.ro(/magazin/produs/[a-zA-Z0-9_-]+/?)$~D', (string)($product['url'] ?? ''), $match)) {
                $incomplete = true;
                continue;
            }
            $paths[$i] = rtrim($match[1], '/') . '/index.html';
        }
        $pages = $paths ? $read($paths, $deadline) : [];
        foreach ($paths as $i => $path) {
            $html = $pages[$i] ?? '';
            $tag = '<script type="application/json" id="gt-product-bootstrap">';
            $start = strpos($html, $tag);
            $start = $start === false ? null : $start + strlen($tag);
            $end = $start === null ? false : strpos($html, '</script>', $start);
            $full = $end === false ? null : json_decode(substr($html, $start, $end - $start), true);
            $specs = is_array($full) ? shopProductSeoCatalogSpecifications($full) : [];
            // A stale page or a reused slug must never populate a different product.
            if ((string)($full['id'] ?? '') !== (string)($products[$i]['id'] ?? '')
                || array_slice($specs, 0, 16) != $products[$i]['specifications']) {
                $incomplete = true;
                continue;
            }
            $products[$i]['specifications'] = $specs;
        }
    }
    return ['specifications'=>CubisCatalogFilters::attributeIndex($products), 'specificationsIncomplete'=>$incomplete];
}
