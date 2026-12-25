<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once dirname(__DIR__) . '/api.php';
require_once dirname(__DIR__) . '/catalog-filters-api.php';
require_once dirname(__DIR__, 2) . '/scripts/preview-catalog-attributes.php';

function expectAttribute(bool $condition, string $reason): void {
    if (!$condition) throw new RuntimeException($reason);
}

$db = new class extends PDO { public function __construct() {} };
$specs = array_map(static fn(int $i) => [
    'label'=>"Atribut $i", 'value'=>$i === 60 ? 'Prindere magnetică' : (string)($i-1),
], range(1,60));
$product = ['id'=>'sample', 'slug'=>'piesa-test', 'name'=>'Piesă test', 'price'=>10, 'specifications'=>$specs];
$payload = productPayload($db, $product);
$product['specifications'] = json_decode($payload['specifications_json'], true, 16, JSON_THROW_ON_ERROR);
$pairs = shopProductSeoCatalogSpecifications($product);
expectAttribute(count($pairs) === 60 && $pairs[0]['value'] === '0' && $pairs[59]['value'] === 'Prindere magnetică', 'Lost attributes on input or export');
$tooMany = $product;
$tooMany['specifications'][] = ['label'=>'În plus', 'value'=>'61'];
try {
    productPayload($db, $tooMany);
    throw new RuntimeException('Silently accepted a 61st specification');
} catch (InvalidArgumentException $expected) {
    expectAttribute(str_contains($expected->getMessage(), '60'), 'Unexpected rejection');
}

$feedRow = ['id'=>'sample','url'=>'https://cubisshop.ro/magazin/produs/piesa-test/','specifications'=>$pairs];
$legacyRow = array_replace($feedRow, ['specifications'=>array_slice($pairs, 0, 16)]);
$short = ['id'=>'short','specifications'=>array_slice($pairs,0,15)];
$page = shopProductSeoRender($product, []);
expectAttribute(str_contains($page, '"@type":"PropertyValue","name":"Atribut 60"'), 'The product schema stopped before the last attribute');
$run = static function (array $data, ?string $page = null): array {
    $calls = [];
    $result = previewCatalogAttributes(static function (array $paths) use ($data,$page,&$calls) {
        $calls[] = $paths;
        if ($paths === ['/ai-catalog.json']) return [json_encode($data, JSON_THROW_ON_ERROR)];
        expectAttribute($paths === [1=>'/magazin/produs/piesa-test/index.html'], 'Unexpected product or URL requested');
        return $page !== null ? [1=>$page] : [];
    });
    return [$result,count($calls)];
};

foreach ([0, 1, 15, 16, 17, 40, 41, 59, 60] as $n) {
    $row = array_replace($feedRow, ['specifications'=>array_slice($pairs,0,$n)]);
    [$direct,$count] = $run(['specifications_limit'=>60, 'products'=>[$short,$row]]);
    expectAttribute($count === 1 && !$direct['specificationsIncomplete'], 'Complete feed requested extra data');
    expectAttribute(($direct['specifications']->sample ?? []) === array_slice($specs,0,$n), "Wrong result for $n attributes");
}
$legacy = ['products'=>[$short,$legacyRow]];
[$loaded,$count] = $run($legacy,$page);
expectAttribute($count === 2 && !$loaded['specificationsIncomplete'], 'Legacy hydration failed');
expectAttribute($loaded['specifications']->sample === $specs && count($loaded['specifications']->short) === 15, 'Wrong hydrated product');
expectAttribute(count(CubisCatalogFilters::attributeNames(null,$loaded['specifications'])) === 60, 'Incomplete editor suggestions');
$product['specifications'][59]['value'] = 'Cu șurub';
[$updated] = $run($legacy, shopProductSeoRender($product, []));
expectAttribute($updated['specifications']->sample[59]['value'] === 'Cu șurub', 'Changed value 60 was ignored');
$product['specifications'] = array_slice($specs,0,16);
[$reduced] = $run($legacy,shopProductSeoRender($product,[]));
expectAttribute(!$reduced['specificationsIncomplete'] && count($reduced['specifications']->sample) === 16, 'Removed values lingered');
foreach ([null, 'unavailable', shopProductSeoRender(array_replace($product,['id'=>'another']),[]),
    shopProductSeoRender(array_replace($product,['specifications'=>array_reverse($specs)]),[])] as $invalidPage) {
    [$partial] = $run($legacy,$invalidPage);
    expectAttribute($partial['specificationsIncomplete'] && $partial['specifications']->sample === array_slice($specs,0,16), 'Invalid or stale page was trusted');
}
$legacy['products'][1]['url'] = 'https://other.invalid/magazin/produs/piesa-test/';
[$partial,$count] = $run($legacy);
expectAttribute($count === 1 && $partial['specificationsIncomplete'], 'External page was requested');
echo "Catalog specification input, feed, product page, preview, fallback and refresh passed.\n";
