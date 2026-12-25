<?php
declare(strict_types=1);
// Included only by the disposable loopback database runner, inside a rolled-back transaction.
if (PHP_SAPI !== 'cli' || !defined('CUBIS_SHOP_LIBRARY_ONLY') || !isset($db) || !$db->inTransaction()) exit;

(function (PDO $db): void {
    $db->exec("INSERT INTO shop_categories (id,name,slug) VALUES ('pm-root','Foto','pm-foto'), ('pm-other','Altele','pm-altele')");
    $db->exec("INSERT INTO shop_categories (id,name,slug,parent_id) VALUES ('pm-child','Energie','pm-energie','pm-root')");
    $db->exec("INSERT INTO shop_manufacturers (id,name,slug) VALUES ('pm-m','Producător','pm-m')");
    $db->exec("INSERT INTO shop_brands (id,name,slug) VALUES ('pm-b','Canon','pm-b')");
    $db->exec("INSERT INTO shop_product_sources (id,name,domain) VALUES ('pm-s','Test','catalog.invalid')");
    $insert = $db->prepare("INSERT INTO shop_products (id, name, slug, sku, stock_quantity, price, is_active, stock_mode, low_stock_threshold, category_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 2, ?, ?, ?)");
    for ($i = 1; $i <= 13; $i++) {
        $n = sprintf('%02d', $i);
        $insert->execute(["pm-$n", "Încărcător foto $n", "pm-incarcator-$n", "CUB-AX-$n", $i === 13 ? 0 : $i,
            10 * $i, $i % 2, $i === 12 ? 'unlimited' : 'tracked', $i <= 3 ? 'pm-child' : 'pm-other',
            "2025-01-$n", "2025-02-$n"]);
    }
    $db->exec("UPDATE shop_products SET manufacturer_id='pm-m', source_id='pm-s', is_featured=1,
        product_model='Power MAX', smartbill_link_status='linked', smartbill_product_id='pm-1', smartbill_sku='Bill-981',
        product_identifier='PART-841', supplier_external_id='EXT-001', supplier_product_code='TEST-523', ean='5900000001234',
        updated_at='2025-02-01' WHERE id='pm-01'");
    $db->exec("INSERT INTO shop_product_brands (product_id,brand_id) VALUES ('pm-01','pm-b')");
    $db->exec("INSERT INTO shop_product_categories (product_id,category_id) VALUES ('pm-01','pm-child'), ('pm-07','pm-child')");
    $db->exec("INSERT INTO shop_product_variants (id, product_id, sort_order, attribute_name, option_value, image_ids_json, smartbill_sku)
        VALUES ('pm-v','pm-01',0,'Culoare','Verde','[]','VAR-7788')");
    $db->exec("UPDATE shop_products SET price=0, supplier_base_price=27, updated_at='2025-02-11' WHERE id='pm-11'");
    $db->exec("UPDATE shop_products SET sale_price=6, updated_at='2025-02-12' WHERE id='pm-12'");
    $db->exec("INSERT INTO shop_coupons (id,code,title,scope,product_id,discount_value,auto_apply) VALUES ('pm-c','PM-SALE','Test','product','pm-13',98,1)");

    $page = static fn(array $args) => productManagerPage($db, $args + ['page_size'=>5], ['public_base_url'=>'https://example.invalid']);
    $ids = static fn(array $args) => array_column($page($args)['products'], 'id');
    $matches = static fn(array $filters) => $page(['filters'=>$filters])['total'];
    verifyFlow($page([])['total'] === 13, 'Catalog size');
    foreach (['încărcător', '  FOTO   incarc  ', 'CUB AX', 'charger foto'] as $term) {
        verifyFlow($page(['q'=>$term])['total'] === 13, "Full catalog search $term");
    }
    foreach (['SKU: cub ax 01', 'EAN: 5900000001234', 'cod:TEST523', 'part841', 'EXT-001', 'BILL981', 'var7788',
        '778', '0000123', 'producator canon', 'max incarcator', 'foto cub ax 01', 'ca', 'https://cubisshop.ro/magazin/produs/pm-incarcator-01/?a=1'] as $term) {
        verifyFlow($ids(['q'=>$term]) === ['pm-01'], "Identifier or multi-term match $term");
    }
    verifyFlow($matches(['status'=>'active','stock'=>'low','category_id'=>'pm-root','manufacturer_id'=>'pm-m','brand_id'=>'pm-b',
        'source_id'=>'pm-s','featured'=>'yes','smartbill'=>'linked']) === 1, 'All filters together');
    verifyFlow($matches(['source_id'=>'__unassigned']) === 12, 'Unassigned source');
    verifyFlow($matches(['category_id'=>[]]) === 13, 'Clearing the checkbox tree resets the list');
    verifyFlow($matches(['category_id'=>['pm-root']]) === 0, 'An explicit list never expands unchecked children');
    verifyFlow($matches(['category_id'=>['pm-root','pm-child','pm-child']]) === 4, 'Duplicate ID and secondary links');
    verifyFlow($matches(['category_id'=>['pm-other','pm-child']]) === 13, 'Multiple branches have no duplicates');
    $treeArgs = ['q'=>'foto', 'sort'=>'name_asc', 'filters'=>['category_id'=>['pm-child','pm-other'], 'status'=>'active']];
    verifyFlow($ids($treeArgs + ['page'=>2]) === ['pm-11','pm-13'], 'Filtered checkbox results span pages');
    verifyFlow($matches(['category_id'=>['pm-child'], 'stock'=>'low', 'source_id'=>'pm-s']) === 1, 'Multi-select combined with stock and source');
    foreach ([['pm-root', ''], ['pm-child', ['bad']], ['bad'=>'pm-child'], [str_repeat('x',65)], [3]] as $invalid) {
        try { $matches(['category_id'=>$invalid]); throw new RuntimeException('Invalid category list accepted'); }
        catch (InvalidArgumentException $expected) {}
    }
    foreach (['stock'=>['low'=>2,'available'=>12,'out'=>1,'unlimited'=>1], 'category_id'=>['pm-root'=>4,'pm-child'=>4],
        'featured'=>['yes'=>1,'no'=>12], 'smartbill'=>['linked'=>1,'unlinked'=>12], 'status'=>['active'=>7,'inactive'=>6]] as $filter=>$cases) {
        foreach ($cases as $value=>$expected) verifyFlow($matches([$filter=>$value]) === $expected, "Filter $filter/$value");
    }
    $none = $page(['filters'=>['status'=>'inactive'], 'q'=>'var-7788', 'page'=>50]);
    verifyFlow($none['total'] === 0 && $none['page'] === 1 && !$none['products'], 'No results with conflicting filters');
    $last = $page(['q'=>'foto', 'sort'=>'name_asc', 'page'=>99]);
    verifyFlow($last['total'] === 13 && $last['page'] === 3 && array_column($last['products'],'id') === ['pm-11','pm-12','pm-13'], 'Last page');
    verifyFlow($ids(['sort'=>'price_asc','q'=>'foto']) === ['pm-13','pm-12','pm-01','pm-02','pm-11'], 'Automatic promotion, sale, regular and supplier price');
    verifyFlow($ids(['sort'=>'price_desc'])[0] === 'pm-10', 'Effective price descending');
    verifyFlow($ids(['sort'=>'stock_asc'])[0] === 'pm-13' && $ids(['sort'=>'stock_desc'])[0] === 'pm-12', 'Stock order');
    foreach (['name_desc','created','updated'] as $sort) verifyFlow($ids(['sort'=>$sort])[0] === 'pm-13', "Sort $sort");
    foreach (['default','price_asc','price_desc','stock_asc','stock_desc','created','updated','name_asc','name_desc'] as $sort) {
        $args = ['sort'=>$sort,'filters'=>['status'=>'active'],'q'=>'incarcator'];
        $all = [...$ids($args), ...$ids($args + ['page'=>2])];
        verifyFlow(count(array_unique($all)) === 7 && $all === $ids(['page_size'=>100] + $args), "Stable pagination $sort");
    }
    foreach ([['sort'=>'unknown'], ['filters'=>['stock'=>'wrong']], ['filters'=>'bad'], ['filters'=>['source_id'=>[]]]] as $args) {
        try { $page($args); throw new RuntimeException('Invalid filter accepted'); } catch (InvalidArgumentException $expected) {}
    }
    echo "PASS: admin product filters, search, promotion prices and pagination.\n";
})($db);
