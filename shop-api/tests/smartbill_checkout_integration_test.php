<?php
declare(strict_types=1);
// Run on a disposable, loopback-only MariaDB instance. Never use application credentials.
if (PHP_SAPI !== 'cli' || !getenv('CUBIS_TEST_DB_DIR') || !getenv('CUBIS_TEST_PASSWORD') || (int)getenv('CUBIS_TEST_PORT') < 1024) {
    exit("SKIP: use run_smartbill_checkout.ps1 with a disposable MariaDB instance.\n");
}
foreach (['stream_socket_client', 'fsockopen', 'curl_exec', 'mail'] as $networkFunction) {
    if (function_exists($networkFunction)) throw new RuntimeException('External transports must be disabled.');
}
define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once dirname(__DIR__) . '/api.php';

function verifyFlow(bool $ok, string $reason): void {
    if (!$ok) throw new RuntimeException($reason);
}
$db = new PDO('mysql:host=127.0.0.1;port=' . (int)getenv('CUBIS_TEST_PORT') . ';charset=utf8mb4', 'root', getenv('CUBIS_TEST_PASSWORD'), [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
]);
$actual = realpath($db->query('SELECT @@datadir')->fetchColumn());
verifyFlow($actual !== false && $actual === realpath(getenv('CUBIS_TEST_DB_DIR')), 'Wrong database server');
if (($argv[1] ?? '') === '--order-number-worker') {
    $db->exec('USE `cabitro_cubisshop.ro`');
    $db->exec('SET SESSION innodb_lock_wait_timeout = 5');
    $db->beginTransaction();
    echo "READY\n";
    flush();
    $workerNumber = nextShopOrderNumber($db);
    $db->commit();
    echo $workerNumber;
    exit;
}
$db->exec('CREATE DATABASE `cabitro_cubisshop.ro` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
$db->exec('USE `cabitro_cubisshop.ro`');
ensureShopSchema($db);
$db->beginTransaction();
try {
    require __DIR__ . '/product_manager_list_cases.php';
} finally {
    $db->rollBack();
}
$db->beginTransaction();
verifyFlow(nextShopOrderNumber($db) === 'CS-1000', 'First order number');
$db->rollBack();

$tag = strtoupper(bin2hex(random_bytes(3)));
$series = 'QA' . $tag;
$plain = 'S-' . $tag;
$parent = 'P-' . $tag;
$own = 'V-' . $tag;
$units = [$plain => 'BUC', $parent => 'buc', $own => 'SET'];
$stock = ['Central' => array_fill_keys(array_keys($units), 50), 'Vest' => array_fill_keys(array_keys($units), 90)];
$posts = [];
$stockDelta = 0;
$missingAfter = false;
$rejectInvoice = false;
$loseReply = false;
$config = [
    'smartbill_v1_email'=>'test@example.invalid', 'smartbill_v1_token'=>'fixture', 'smartbill_v3_token'=>'fixture',
    'smartbill_cif'=>'RO12345678', 'smartbill_issuing_enabled'=>true, 'smartbill_read_enabled'=>true,
    'smartbill_email_enabled'=>false, 'smartbill_inventory_authority'=>true,
    'automations_enabled'=>true, 'stripe_secret_key'=>'sk_test_local',
];
$db->prepare("UPDATE shop_smartbill_settings SET issuing_enabled=1,invoice_series=?,archive_pdf_enabled=0 WHERE id=1")->execute([$series]);
$transport = function ($method, $url, $headers, $body) use (&$transport, &$stock, &$posts, &$stockDelta, &$missingAfter, &$rejectInvoice, &$loseReply, $series, $units) {
    CubisSmartBillService::setTransport($transport); // No rate limit delay for the in-memory service.
    parse_str(parse_url($url, PHP_URL_QUERY) ?? '', $query);
    $path = parse_url($url, PHP_URL_PATH);
    if ($method === 'GET' && str_ends_with($path, '/warehouses')) {
        $data = ['data'=>[['id'=>'W1','name'=>'Central'],['id'=>'W2','name'=>'Vest']]];
    } elseif ($method === 'GET' && str_ends_with($path, '/series')) {
        $data = ['list'=>[['name'=>$series,'type'=>'f','nextNumber'=>count($posts)+1]]];
    } elseif ($method === 'GET' && str_ends_with($path, '/products')) {
        $sku = $query['code'];
        $data = ['data'=>isset($units[$sku]) ? [[
            'id'=>'id-'.$sku,'code'=>$sku,'name'=>'Catalog '.$sku,'measuringUnitName'=>$units[$sku],
        ]] : []];
    } elseif ($method === 'GET' && str_ends_with($path, '/stocks')) {
        $warehouse = $query['warehouseName'];
        $codes = isset($query['productCode']) ? [$query['productCode']] : array_keys($stock[$warehouse]);
        $products = array_map(fn($sku)=>['productCode'=>$sku,'quantity'=>$stock[$warehouse][$sku] ?? 0], $codes);
        $data = ['list'=>($missingAfter && $missingAfter === count($posts)) ? [] : [['warehouse'=>['warehouseName'=>$warehouse],
            'products'=>$products]]];
    } elseif ($method === 'POST' && str_ends_with($path, '/invoice/v2')) {
        $posts[] = $body;
        if ($rejectInvoice) return ['status'=>200,'body'=>'{"errorText":"Refuz QA","documentId":-1}'];
        foreach ($body['products'] as $line) {
            if (empty($line['isService']) && empty($line['isDiscount']) && $body['useStock']) {
                $stock[$line['warehouseName']][$line['code']] -= $line['quantity'] + $stockDelta;
            }
        }
        if ($loseReply) {
            $loseReply = false;
            throw new RuntimeException('Timeout after acceptance');
        }
        $data = ['series'=>$series,'number'=>(string)count($posts),'documentId'=>$series.'-'.count($posts),'errorText'=>''];
    } else {
        throw new LogicException("Unexpected request $method $path");
    }
    return ['status'=>200,'body'=>json_encode($data, JSON_THROW_ON_ERROR)];
};
CubisSmartBillService::setTransport($transport);
CubisSmartBillService::autoSyncReferences($db, $config, true);
$db->exec("INSERT INTO shop_company_settings (id,legal_name,cui,is_default,vat_payer,vat_rate) VALUES (1,'QA Local','RO12345678',1,1,21) ON DUPLICATE KEY UPDATE legal_name='QA Local',cui='RO12345678',vat_payer=1,vat_rate=21");
$db->exec('INSERT INTO shop_payment_settings (id,card_enabled) VALUES (1,1) ON DUPLICATE KEY UPDATE card_enabled=1');
$db->exec('INSERT INTO shop_invoice_automation_settings (id,card_issue_enabled,cod_issue_enabled) VALUES (1,1,1) ON DUPLICATE KEY UPDATE card_issue_enabled=1,cod_issue_enabled=1');
$shippingId = uuidV4();
$db->prepare("INSERT INTO shop_shipping_methods (id,name,cost,free_above,is_active) VALUES (?,'Curier',19.99,300,1)")->execute([$shippingId]);
$insert = $db->prepare("INSERT INTO shop_products (id,name,slug,sku,price,sale_price,is_active,stock_mode,stock_quantity,
    smartbill_sku,smartbill_product_id,smartbill_link_status,smartbill_warehouse_id,smartbill_warehouse_name)
    VALUES (?,?,?,?,?,?,1,'tracked',50,?,?,'linked','W1','Central')");
$normalId = uuidV4();
$productId = uuidV4();
$insert->execute([$normalId, 'Cablu', $plain, $plain, 19.99, null, $plain, 'id-'.$plain]);
$insert->execute([$productId, 'Set', $parent, $parent, 129.99, 99.95, $parent, 'id-'.$parent]);
$variant = static fn($name, $sku, $price) => ['attribute'=>'Pachet','value'=>$name,'sku'=>$sku,'price'=>$price];
$variants = prepareProductVariants($db, $config, [
    'variant_warehouse_id'=>'W1', 'variants'=>[
        $variant('Standard', null, null), $variant('Plus', null, 149.99),
        $variant('Duo', $own, null), $variant('Trio', $own, 219.49),
    ],
], ['images'=>[]]);
saveProductVariants($db, $productId, $variants);
[$base, $plus, $duo, $trio] = array_column($variants, 'id');
$secondId = uuidV4();
$insert->execute([$secondId, 'Alt set', 'alt-'.$tag, 'ALT-'.$tag, 49.90, null, 'ALT-'.$tag, 'id-ALT-'.$tag]);
$other = prepareProductVariants($db, $config, [
    'variant_warehouse_id'=>'W2', 'variants'=>[$variant('Vest', $own, '29,50')],
], ['images'=>[]]);
saveProductVariants($db, $secondId, $other);
$west = $other[0]['id'];
$cart = static fn($id, $quantity=1) => [
    'product_id'=>$id === null ? $normalId : ($id === $west ? $secondId : $productId), 'variant_id'=>$id, 'quantity'=>$quantity,
    'sku'=>'FORGED', 'price'=>0.01, 'unit_price'=>0.01, 'discount_total'=>1000,
];
$order = static fn($items, $coupon='', $method='cash_on_delivery') => createPublicOrder($db, [
    'accept_terms'=>true,'customer_name'=>'Test Local','customer_phone'=>'0700000000',
    'customer_email'=>'qa@example.invalid','city'=>'Test','county'=>'Test','address'=>'Test 1',
    'payment_method'=>$method,'shipping_method_id'=>$shippingId,'items'=>$items,'coupon_code'=>$coupon,
], $config);
$issue = static fn($row) => CubisSmartBillService::issueInvoice($db, $config, $row['id'], ['id'=>uuidV4(),'name'=>'QA']);
$coupon = static function (string $type, float $value, ?string $product=null) use ($db): string {
    $code = 'QA'.strtoupper(bin2hex(random_bytes(5)));
    $db->prepare('INSERT INTO shop_coupons (id,code,title,discount_type,discount_value,scope,product_id,auto_apply) VALUES (?,?,?,?,?,?,?,0)')
        ->execute([uuidV4(), $code, 'Test', $type, $value, $product ? 'product' : 'global', $product]);
    return $code;
};
$pay = static fn($row) => stripeApplyCheckoutSession($db, [
    'id'=>'cs_test_'.str_replace('-','',$row['id']), 'payment_status'=>'paid', 'amount_total'=>(int)round($row['total']*100),
    'currency'=>'ron', 'metadata'=>['cubisshop_project'=>'cubisshop','cubisshop_order_id'=>$row['id']],
], $config);
$auto = static fn($row) => GtrotsInvoiceAutomation::processOrder($db, $row['id'], $config);

// Expected prices and totals are specified independently of the shop's calculation.
$expected = [
    ''=>['Cablu', $plain, 1999, 'Central'],
    $base=>['Set · Pachet: Standard', $parent, 9995, 'Central'],
    $plus=>['Set · Pachet: Plus', $parent, 14999, 'Central'],
    $duo=>['Set · Pachet: Duo', $own, 9995, 'Central'],
    $trio=>['Set · Pachet: Trio', $own, 21949, 'Central'],
    $west=>['Alt set · Pachet: Vest', $own, 2950, 'Vest'],
];
$cents = static fn($value) => (int)round(100 * $value);
$checkOrder = static function (string $title, array $items, int $total, int $delivery, array $discounts = [],
    string $code = '', bool $card = false, int $vat = 21) use (
    $db, $config, $order, $issue, $auto, $pay, $expected, $units, $cents, &$posts, &$stock
) {
    $start = count($posts);
    $row = $order($items, $code, $card ? 'card' : 'cash_on_delivery');
    static $nextOrderNumber = 1000;
    verifyFlow($row['order_number'] === 'CS-' . $nextOrderNumber++, "$title: order number");
    $consent = $db->prepare('SELECT terms_accepted_at, terms_version, return_policy_version FROM shop_orders WHERE id = ?');
    $consent->execute([$row['id']]);
    $savedConsent = $consent->fetch();
    verifyFlow(!empty($savedConsent['terms_accepted_at']) && $savedConsent['terms_version'] === CUBIS_TERMS_VERSION
        && $savedConsent['return_policy_version'] === CUBIS_RETURN_POLICY_VERSION, "$title: consent and document revisions");
    verifyFlow($cents($row['total']) === $total && $cents($row['shipping_cost']) === $delivery, "$title: checkout total");
    verifyFlow(count($row['items']) === count($items), "$title: order line count");
    $byId = array_column($row['items'], null, 'variant_id');
    $expectedStock = $stock;
    $byName = [];
    foreach ($items as $item) {
        $key = (string)$item['variant_id'];
        [$name, $sku, $price, $wh] = $expected[$key];
        $saved = $byId[$key];
        $qty = $item['quantity'];
        verifyFlow($saved['product_sku'] === $sku && $saved['product_name'] === $name
            && $cents($saved['unit_price']) === $price && (int)$saved['quantity'] === $qty, "$title: saved choice");
        $byName[$name] = [$sku, $price, $wh, $qty];
        $expectedStock[$wh][$sku] -= $qty;
    }
    $preview = CubisSmartBillService::previewInvoice($db, $config, $row['id']);
    verifyFlow($preview['ready'] && !in_array('', $preview['warehouse_names'], true), "$title: preview");
    if ($card) {
        verifyFlow(!$auto($row)['processed'] && count($posts)===$start, "$title: unpaid card");
        $run = $pay($row)['invoice_automation'];
        $repeat = $pay($row)['invoice_automation'];
    } else {
        $run = $auto($row);
        $repeat = $auto($row);
    }
    verifyFlow($run['processed'] && $run['status'] === 'completed' && $repeat['duplicate'], "$title: invoice automation");
    verifyFlow($issue($row)['existing'] && count($posts)===$start+1, "$title: exactly one invoice");
    $payload = $posts[$start];
    verifyFlow($payload['useStock'] === true && $payload['currency']==='RON' && $payload['precision']===2, "$title: invoice flags");
    verifyFlow($preview['payload']['products'] === $payload['products'], "$title: preview differs from invoice");
    verifyFlow($card ? $cents($payload['payment']['value'])===$total && $payload['payment']['type']==='Card online'
        : !isset($payload['payment']), "$title: payment amount");
    $gross = $shipping = 0;
    $actualDiscounts = [];
    $seen = [];
    foreach ($payload['products'] as $i => $line) {
        verifyFlow($line['isTaxIncluded'] && $line['taxPercentage']==$vat, "$title: tax");
        if ($line['isDiscount']) {
            $count = $line['numberOfItems'];
            verifyFlow($line['discountType']===1 && $line['discountValue']<0 && $count>0 && $i>=$count && !$shipping, "$title: discount placement");
            $actualDiscounts[$count===1 ? $payload['products'][$i-1]['name'] : '*'] = -$cents($line['discountValue']);
            $gross += $cents($line['discountValue']);
            continue;
        }
        $gross += $cents($line['price']) * (int)$line['quantity'];
        if ($line['isService']) {
            verifyFlow($line['code']==='TRANSPORT' && !isset($line['warehouseName']), "$title: delivery");
            $shipping += $cents($line['price']);
            continue;
        }
        $name = $line['name'];
        [$sku, $price, $wh, $qty] = $byName[$name];
        verifyFlow($line['code']===$sku && $line['warehouseName']===$wh && $line['measuringUnitName']===$units[$sku]
            && $line['useSBProductName'] && !$line['saveToDb'] && $line['quantity']==$qty
            && $cents($line['price'])===$price, "$title: SmartBill product line");
        $seen[$name] = true;
    }
    ksort($discounts);
    ksort($actualDiscounts);
    verifyFlow(count($seen)===count($items) && $actualDiscounts===$discounts && $gross===$total && $shipping===$delivery, "$title: invoice total");
    verifyFlow($expectedStock == $stock, "$title: stock movement");
    $stmt = $db->prepare('SELECT total, payload_json FROM shop_invoices WHERE order_id=?');
    $stmt->execute([$row['id']]);
    $saved = $stmt->fetchAll();
    verifyFlow(count($saved)===1 && $cents($saved[0]['total'])===$total, "$title: local invoice total");
    $doc = json_decode($saved[0]['payload_json'], true, 512, JSON_THROW_ON_ERROR);
    $audit = $doc['_smartbill']['stock_verification'];
    verifyFlow($audit['verified'] && count($doc['_smartbill']['lineage'])===count($items), "$title: verification");
    foreach ($audit['lines'] as $a) {
        verifyFlow($a['before_quantity']-$a['requested_quantity']==$a['after_quantity']
            && $a['after_quantity']==$stock[$a['warehouse_name']][$a['sku']], "$title: stock audit");
        foreach (['shop_products','shop_product_variants'] as $table) {
            $get = $db->prepare("SELECT stock_quantity FROM $table WHERE smartbill_sku=? AND smartbill_warehouse_name=?");
            $get->execute([$a['sku'], $a['warehouse_name']]);
            $levels = array_unique($get->fetchAll(PDO::FETCH_COLUMN));
            if ($levels) verifyFlow(count($levels)===1 && $levels[0]==$a['after_quantity'], "$title: local stock");
        }
    }
    foreach ($doc['items'] as $item) {
        if (isset($item['order_item_id'])) {
            verifyFlow($item['sku']===$byName[$item['name']][0] && $item['unit']===$units[$item['sku']], "$title: local invoice line");
        }
    }
    echo "PASS $title ".number_format($gross/100, 2, '.', '')." RON\n";
};

$checkOrder('Normal', [$cart(null)], 3998, 1999);
$checkOrder('Inherited SKU + sale price', [$cart($base)], 11994, 1999);
$checkOrder('Inherited SKU + custom price', [$cart($plus)], 16998, 1999);
$checkOrder('Own SKU + sale price', [$cart($duo)], 11994, 1999);
$checkOrder('Own SKU + custom price', [$cart($trio)], 23948, 1999);
$checkOrder('Mixed, shared SKUs, free shipping', [$cart(null),$cart($base),$cart($plus),$cart($duo),$cart($trio)], 58937, 0);
$checkOrder('Same SKU, separate warehouses', [$cart($west,3),$cart($duo,2)], 30839, 1999);
$setThreshold = $db->prepare('UPDATE shop_shipping_methods SET free_above = ? WHERE id = ?');
$setThreshold->execute(['150.00', $shippingId]);
$checkOrder('One ban below free shipping', [$cart($plus)], 16998, 1999);
$setThreshold->execute(['149.99', $shippingId]);
$checkOrder('Exact free shipping threshold', [$cart($plus)], 14999, 0);
$checkOrder('Exact threshold before coupon', [$cart($plus)], 13999, 0, ['Set · Pachet: Plus'=>1000], $coupon('fixed',10));
$setThreshold->execute(['149.98', $shippingId]);
$checkOrder('One ban above free shipping', [$cart($plus)], 14999, 0);
$setThreshold->execute([300, $shippingId]);
$checkOrder('Card, global coupon', [$cart($plus),$cart($trio)], 35948, 0, ['*'=>1000], $coupon('fixed',10), true);
$checkOrder('Fractional unit discount', [$cart(null,3)], 6797, 1999, ['Cablu'=>1199], $coupon('percent',20,$normalId));
$checkOrder('Free choice, paid shipping', [$cart($trio)], 1999, 1999, ['Set · Pachet: Trio'=>21949], $coupon('percent',100,$productId));
$checkOrder('Fixed discount on two options', [$cart($base,2),$cart($trio),$cart(null)], 42438, 0,
    ['Set · Pachet: Standard'=>1000, 'Set · Pachet: Trio'=>500], $coupon('fixed',5,$productId));
$db->exec('UPDATE shop_company_settings SET vat_payer=0');
$checkOrder('Non-VAT, card, mixed', [$cart(null),$cart($plus)], 18997, 1999, [], '', true, 0);
$db->exec('UPDATE shop_company_settings SET vat_payer=1');

$lookup = CubisSmartBillService::lookupSku($db, $config, $own, 'W1');
verifyFlow($lookup['stock']['quantity']==$stock['Central'][$own], 'Resaving an option would restore old stock');
echo "PASS Fresh SKU lookup after invoice\n";
$stock['Central'][$own] = 24;
$stock['Vest'][$own] = 36;
$sync = CubisSmartBillService::syncLinkedProductStocks($db, $config, true);
verifyFlow($sync['status']==='success' && $sync['warehouses']===2, 'Warehouse sync failed');
$balances = $db->prepare('SELECT id,stock_quantity FROM shop_product_variants WHERE smartbill_sku=?');
$balances->execute([$own]);
$balance = $balances->fetchAll(PDO::FETCH_KEY_PAIR);
verifyFlow($balance[$duo]===24 && $balance[$trio]===24 && $balance[$west]===36, 'Shared stock sync');
echo "PASS Warehouse sync after external movement\n";

$reject = static function (string $title, callable $action, string $contains) use (&$posts, $db) {
    $count = count($posts);
    $before = $db->query('SELECT COUNT(*) FROM shop_orders')->fetchColumn();
    try {
        $action();
    } catch (InvalidArgumentException|RuntimeException $error) {
        if (!str_contains($error->getMessage(), $contains)) throw $error;
        verifyFlow(count($posts)===$count && !$db->inTransaction(), "$title: unexpected side effects");
        verifyFlow($db->query('SELECT COUNT(*) FROM shop_orders')->fetchColumn()===$before, "$title: partial order");
        echo "PASS $title\n";
        return;
    }
    throw new RuntimeException("$title should have failed");
};
$reject('Unverified SKU', fn()=>prepareProductVariants($db, $config, [
    'variant_warehouse_id'=>'W1','variants'=>[$variant('Test', 'MISSING', 90)],
], ['images'=>[]]), 'SmartBill nu a confirmat');
$reject('Missing selection', fn()=>$order([['product_id'=>$productId]]), 'opțiune validă');
$reject('Foreign option', fn()=>$order([['product_id'=>$productId, 'variant_id'=>$west]]), 'opțiune validă');
$reject('Option on ordinary product', fn()=>$order([['product_id'=>$normalId,'variant_id'=>$base]]), 'opțiune validă');
$reject('Shared parent stock too low', fn()=>$order([$cart($plus,26),$cart($base,26)]), 'Stoc insuficient');
$reject('Shared option stock too low', fn()=>$order([$cart($duo,26),$cart($trio,26)]), 'Stoc insuficient');
$reject('Invalid promotion', fn()=>$order([$cart($base)], 'INVALID'), 'reducere');
$before = $stock;
$row = $order([$cart($duo,2),$cart($trio,2)]);
$stock['Central'][$own] = 3;
$reject('Insufficient at invoicing, aggregated', fn()=>$issue($row), 'Stoc SmartBill insuficient');
$stock = $before;
$db->exec("UPDATE shop_company_settings SET legal_name=''");
$reject('Incomplete issuer', fn()=>$issue($row), 'denumirea juridică');
$db->exec("UPDATE shop_company_settings SET legal_name='QA Local'");
$bad = $order([$cart($base)]);
$db->prepare('UPDATE shop_orders SET total=total+0.01 WHERE id=?')->execute([$bad['id']]);
$reject('Totals differ by one ban', fn()=>$issue($bad), 'Totalul facturii');
$db->prepare("UPDATE shop_products SET smartbill_sku='CHANGED' WHERE id=?")->execute([$productId]);
$reject('Remapped product', fn()=>$issue($bad), 'nu mai corespunde');
$db->prepare("UPDATE shop_products SET smartbill_sku=? WHERE id=?")->execute([$parent,$productId]);

// An already-placed order retains the old explicit SKU, unit, quantity and price.
$db->prepare('UPDATE shop_product_variants SET price=5,smartbill_sku=?,smartbill_product_id=? WHERE id=?')
    ->execute([$plain, 'id-'.$plain, $trio]);
$issued = $issue($row);
$lines = array_column(end($posts)['products'], null, 'name');
verifyFlow($lines['Set · Pachet: Trio']['code']===$own && $lines['Set · Pachet: Trio']['price']===219.49
    && $lines['Set · Pachet: Trio']['measuringUnitName']==='SET'
    && $stock['Central'][$own]==$before['Central'][$own]-4, 'Saved association was not retained');
echo "PASS Post-checkout option edit\n";

foreach ([1=>'Excess deduction', -1=>'Missing deduction', 0=>'Missing stock response'] as $delta=>$title) {
    $row = $order([$cart(null)]);
    $stockDelta = $delta;
    $missingAfter = $delta === 0 ? count($posts)+1 : false;
    $issued = $issue($row);
    $verification = $issued['smartbill']['stock_verification'];
    verifyFlow(!$verification['verified'] && !$verification['lines'][0]['verified'], "$title: manual review required");
    if (!$delta) {
        verifyFlow($verification['lines'][0]['after_quantity']===null, 'Unknown stock treated as zero');
        $level = $db->prepare('SELECT stock_quantity FROM shop_products WHERE id=?');
        $level->execute([$normalId]);
        verifyFlow((float)$level->fetchColumn()===$verification['lines'][0]['before_quantity'], 'Missing read-back cleared stock');
    }
    $missingAfter = false;
    $stockDelta = 0;
    echo "PASS $title\n";
}

$row = $order([$cart($duo)]);
$rejectInvoice = true;
$before = $stock;
$failure = $auto($row);
$rejectInvoice = false;
verifyFlow($failure['status']==='failed' && $stock===$before, 'Rejected invoice changed stock');
$retry = $auto($row);
verifyFlow($retry['status']==='completed' && $stock['Central'][$own]==$before['Central'][$own]-1, 'Invoice retry');
echo "PASS Explicit refusal then retry\n";

$row = $order([$cart($duo)]);
$loseReply = true;
$before = $stock;
$requests = count($posts);
$failed = $auto($row);
$again = $auto($row);
verifyFlow($failed['status']==='failed' && $again['status']==='failed' && count($posts)===$requests+1
    && $stock['Central'][$own]==$before['Central'][$own]-1, 'Timeout led to a duplicate invoice or deduction');
echo "PASS Lost response after acceptance, no duplicate invoice\n";

// Exercise the migration on a mix of old numbers and imported numeric references.
$db->prepare('UPDATE shop_orders SET order_number = ? WHERE id = ?')->execute(['CS-20261013-488CA417', $row['id']]);
$db->prepare('UPDATE shop_orders SET order_number = ? WHERE id = ?')->execute(['CS-9999', $bad['id']]);
ensureShopOrderSequence($db);
$db->beginTransaction();
verifyFlow(nextShopOrderNumber($db) === 'CS-10000', 'Ignore legacy numbers and continue after CS-9999');
$db->commit();
ensureShopOrderSequence($db);
$db->beginTransaction();
verifyFlow(nextShopOrderNumber($db) === 'CS-10001', 'A repeated migration must not rewind the order counter');
$db->rollBack();
echo "PASS Sequential order numbers, rollback, migration, legacy references and five digits\n";

// Exercise contention across two independent database connections.
$db->beginTransaction();
verifyFlow(nextShopOrderNumber($db) === 'CS-10001', 'Expected the rolled-back number to be reusable');
$worker = proc_open([PHP_BINARY, '-d', 'disable_functions=stream_socket_client,fsockopen,curl_exec,mail', __FILE__, '--order-number-worker'], [
    0 => ['pipe','r'], 1 => ['pipe','w'], 2 => ['pipe','w'],
], $pipes);
verifyFlow(is_resource($worker), 'Cannot launch parallel checkout');
fclose($pipes[0]);
$ready = trim((string)fgets($pipes[1]));
usleep(120000);
$blocked = proc_get_status($worker)['running'];
$db->commit();
$workerNumber = stream_get_contents($pipes[1]);
$workerError = stream_get_contents($pipes[2]);
fclose($pipes[1]);
fclose($pipes[2]);
$workerExit = proc_close($worker);
verifyFlow($ready === 'READY' && $blocked && $workerExit === 0 && $workerNumber === 'CS-10002', 'Concurrent numbering failed: ' . $workerError);
echo "PASS Concurrent transactions receive different, consecutive order numbers\n";

foreach (['google_pay' => 'google', 'apple_pay' => 'apple'] as $wallet => $testPrefix) {
    require __DIR__ . '/stripe_wallet_cases.php';
}
require __DIR__ . '/shipping_payment_cases.php';
require __DIR__ . '/automation_fixture.php';
