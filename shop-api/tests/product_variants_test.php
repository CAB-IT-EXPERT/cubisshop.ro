<?php
declare(strict_types=1);

define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once dirname(__DIR__) . '/api.php';

function checkChoice(bool $ok, string $what): void {
    if (!$ok) throw new RuntimeException($what);
}
function rejectChoice(callable $fn): void {
    try { $fn(); } catch (InvalidArgumentException $expected) { return; }
    throw new RuntimeException('Invalid option was accepted');
}

$db = new class extends PDO { public function __construct() {} };
$product = ['id'=>'product', 'name'=>'Set', 'price'=>200, 'sale_price'=>190, 'sku'=>'BASE',
    'stock_mode'=>'tracked', 'stock_quantity'=>3, 'images'=>[['id'=>'a','url'=>'a.jpg'], ['id'=>'b','url'=>'b.jpg']]];
$draft = ['variants'=>[
    ['attribute'=>'Culoare','value'=>'Negru','color'=>'#222222'],
    ['attribute'=>'Culoare','value'=>'Alb','image_indices'=>[1,0]],
    ['attribute'=>'Culoare','value'=>'Roșu'],
    ['attribute'=>'Culoare','value'=>'Albastru','price'=>'294,99'],
]];
$prepared = prepareProductVariants($db, [], $draft, $product);
checkChoice($prepared[3]['price'] === '294.99' && $prepared[1]['indices'] === [1,0], 'price and cover order');
foreach ([['value'=>'negru'], ['color'=>'#bad'], ['image_indices'=>[5]], ['price'=>'-1']] as $bad) {
    $invalid = $draft;
    $invalid['variants'][1] = array_replace($invalid['variants'][1], $bad);
    rejectChoice(fn()=>prepareProductVariants($db, [], $invalid, $product));
}
$multi = $draft;
$multi['variants'][] = ['attribute'=>'Pachet', 'value'=>'Două bucăți'];
rejectChoice(fn()=>prepareProductVariants($db, [], $multi, $product));
$limit = ['variants'=>array_map(fn($i)=>['attribute'=>'Pachet','value'=>"Set $i"], range(1,60))];
checkChoice(count(prepareProductVariants($db, [], $limit, $product)) === 60, '60 options in one group');
$limit['variants'][] = ['attribute'=>'Pachet','value'=>'Set 61'];
rejectChoice(fn()=>prepareProductVariants($db, [], $limit, $product));

$rows = array_map(fn($row, $index)=>[
    'id'=>'v'.$index, 'attribute_name'=>$row['name'], 'option_value'=>$row['value'], 'price'=>$row['price'],
    'color_hex'=>$row['color'], 'smartbill_sku'=>null, 'stock_quantity'=>null,
    'image_ids_json'=>json_encode(array_map(fn($i)=>$product['images'][$i]['id'], $row['indices'])),
], $prepared, array_keys($prepared));
$views = productVariantViews($rows, array_reverse($product['images']));
checkChoice($views[1]['primary_image_id']==='b' && $views[1]['image_url']==='b.jpg', 'cover survives gallery reorder');
checkChoice($views[0]['color']==='#222222' && $views[0]['image_url']===null, 'color without image');
$resolve = static function (string $id, array &$allocated, int $qty=1) use ($product, &$rows): array {
    return resolveProductSelection($product,$rows,['variant_id'=>$id,'sku'=>'FAKE','price'=>1],$qty,$allocated);
};
$allocated = [];
$a = $resolve('v0', $allocated);
$b = $resolve('v3', $allocated, 2);
checkChoice($a['sale_price']===190 && $b['price']===294.99 && $b['sale_price']===null && $b['sku']==='BASE', 'independent fallbacks');
checkChoice($b['variant_snapshot']['label']==='Culoare: Albastru', 'order selection label');
rejectChoice(fn()=>$resolve('v1', $allocated)); // Shared stock exhausted.
$empty = [];
foreach (['v0.v3', '', 'unknown', 'v1.v0', 'v0.fake'] as $id) rejectChoice(fn()=>$resolve($id,$empty));
$rows[2]['smartbill_sku']='OTHER';
$rows[2]['stock_quantity']=2;
$rows[2]['smartbill_warehouse_id']='W';
$c = $resolve('v2',$allocated);
checkChoice($c['sku']==='OTHER' && $c['sale_price']===190 && $c['stock_quantity']===2, 'distinct stock with inherited price');
$invoiceRow=withOrderVariantAssociation(['smartbill_sku'=>'BASE','variant_snapshot'=>json_encode($c['variant_snapshot'])]);
checkChoice($invoiceRow['smartbill_sku']==='OTHER', 'order retains verified SKU');
$baseLine = ['smartbill_sku'=>'BASE', 'smartbill_product_id'=>'base-id', 'smartbill_warehouse_name'=>'Gestiune',
    'product_name'=>'Set', 'quantity'=>1, 'unit_of_measure'=>'buc', 'unit_price'=>190];
$line = new ReflectionMethod(CubisSmartBillService::class, 'invoiceProductLine');
$inherited = withOrderVariantAssociation($baseLine + ['variant_snapshot'=>json_encode($b['variant_snapshot'])]);
$matched = ['id'=>'base-id', 'code'=>'BASE', 'measuring_unit'=>'BUC'];
$payload = $line->invoke(null, $inherited, $matched, 0, 'ron');
checkChoice($payload['code']==='BASE' && $payload['measuringUnitName']==='BUC', 'inherited SKU uses exact SmartBill unit');
$rows[2]['smartbill_product_id'] = 'other-id';
$rows[2]['smartbill_warehouse_name'] = 'Depozit';
$explicit = $resolve('v2', $allocated);
$selected = withOrderVariantAssociation($baseLine + ['variant_snapshot'=>json_encode($explicit['variant_snapshot'])]);
$other = ['id'=>'other-id', 'code'=>'OTHER', 'measuring_unit'=>'SET'];
$payload = $line->invoke(null, $selected, $other, 0, 'ron');
checkChoice($payload['code']==='OTHER' && $payload['measuringUnitName']==='SET'
    && $payload['warehouseName']==='Depozit' && $payload['useSBProductName'], 'independent SKU, warehouse and unit');
foreach ([null, $matched, array_replace($other, ['id'=>'different']), array_replace($other, ['measuring_unit'=>''])] as $wrong) {
    rejectChoice(fn() => $line->invoke(null, $selected, $wrong, 0, 'ron'));
}
// Two different options with the same explicit SKU must share one stock pool.
foreach ([0, 1] as $i) {
    $rows[$i]['smartbill_sku'] = 'SET-23';
    $rows[$i]['smartbill_warehouse_id'] = 'W';
    $rows[$i]['stock_quantity'] = 7;
}
$shared = [];
$first = $resolve('v0', $shared, 4);
$second = $resolve('v1', $shared, 3);
checkChoice($first['sku'] === $second['sku'] && $first['variant_snapshot']['id'] !== $second['variant_snapshot']['id'], 'same SKU, distinct choices');
rejectChoice(fn() => $resolve('v1', $shared));
echo "Product variant tests passed.\n";
