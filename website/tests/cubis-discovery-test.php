<?php
declare(strict_types=1);
// No application credentials or writes to the shop DB. Single-request catalog stubs.
if (PHP_SAPI !== 'cli') exit;
define('CUBIS_DISCOVERY_LIBRARY_ONLY', true);
require_once dirname(__DIR__, 2) . '/shop-api/product-page-service.php';
require dirname(__DIR__) . '/cubis-discovery.php';
function catalogRepresentativeProductIds(PDO $db): array {
    return array_fill_keys($db->query('SELECT id FROM shop_products WHERE is_active = 1')->fetchAll(PDO::FETCH_COLUMN), true);
}
function publicCatalogProductSelectSql(): string {return 'SELECT p.* FROM shop_products p';}
function publicCatalogRows(PDO $db, array $rows, array $config): array {return $rows;}
function applyCatalogPromotionPrices(PDO $db, array $rows, $customer): array {return $rows;}
function publicCatalogProductRow(array $row): array {
    $row['images'] = [['url'=>'/shop-api/uploads/products/photo.png?a=1&b=2']];
    return $row;
}
function verify(bool $condition, string $test): void {
    if (!$condition) throw new Exception($test);
    echo "PASS $test\n";
}
$db = new PDO('sqlite::memory:', null, null, [PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
$db->exec('CREATE TABLE shop_shipping_methods (name TEXT, cost NUMERIC, free_above NUMERIC, eta_label TEXT, is_active INT, sort_order INT)');
$db->exec("INSERT INTO shop_shipping_methods VALUES ('Pickup',0,NULL,'',1,0),('FAN Courier',25,399.99,'1-2 zile lucratoare',1,1)");
$db->exec('CREATE TABLE shop_categories (id TEXT, parent_id TEXT, name TEXT, slug TEXT, is_active INT)');
$db->exec("INSERT INTO shop_categories VALUES ('a',NULL,'Foto & video','foto',1), ('b','a','Acțiune','actiune',1),
    ('c','b','Insta360','insta',1), ('d','c','Insta360 X5','x5',1), ('e',NULL,'Accesorii','acc',1),
    ('f',NULL,'Ascuns','hidden',0), ('g','f','Subcategorie','sub',1), ('h','h','Ciclu','loop',1)");
$db->exec('CREATE TABLE shop_products (id TEXT, slug TEXT, name TEXT, price NUMERIC, sale_price NUMERIC, stock_quantity INT, is_active INT, category_id TEXT)');
$db->exec("INSERT INTO shop_products VALUES ('p-1','camera','Cameră & accesorii',140,114.99,2,1,'d'), ('p-2','ascuns','Hidden',1,NULL,0,0,NULL)");
$map = fn() => simplexml_load_string(discoveryXml($db, [], false, 0));
$feed = fn() => simplexml_load_string(discoveryXml($db, [], true, 0))->channel->item;
verify(count($map()->url) === 1 && (string)$map()->url[0]->loc === 'https://cubisshop.ro/magazin/produs/camera/', 'canonical active product, exclude inactive');
verify(count($feed()) === 1 && (string)$feed()[0]->title === 'Cameră & accesorii', 'XML escaping and visibility');
$attrs = $feed()[0]->children('g', true);
verify((string)$attrs->product_type === 'Foto & video > Acțiune > Insta360 > Insta360 X5'
    && (string)$attrs->custom_label_0 === 'Foto & video' && (string)$attrs->custom_label_1 === 'Acțiune'
    && (string)$attrs->custom_label_2 === 'Insta360' && (string)$attrs->custom_label_3 === 'Insta360 X5'
    && !isset($attrs->custom_label_4), 'full primary path and individual Google Ads levels');
$cats = array_column(shopProductSeoCategories($db), null, 'id');
$classify = fn($id, $ids) => discoveryClassification(['category_id'=>$id,'category_ids'=>$ids], $cats);
$branches = $classify('d', ['a','b','d','e','a']);
verify($branches['product_types'] === ['Foto & video > Acțiune > Insta360 > Insta360 X5','Accesorii']
    && $branches === $classify('b',['d','b','a','e']) && $branches === $classify('d',['e','d']),
    'deduplicate ancestor assignments, recover missing levels and preserve primary branch');
verify($classify('e',['b','c','e'])['product_types'] === ['Accesorii','Foto & video > Acțiune > Insta360'],
    'short primary branch takes precedence over a longer unrelated one');
verify($classify('f',['g','h','missing']) === ['product_types'=>[],'category_labels'=>[]],
    'private, incomplete or cyclic categories are omitted');
$long = $cats;
for ($i=1; $i<=6; $i++) {
    $long['p'.$i] = ['name'=>str_repeat('î',150).' > '.$i,'parent_id'=>$i>1?'p'.($i-1):null];
}
$limited = discoveryClassification(['category_id'=>'p6'], $long);
verify(count($limited['category_labels'])===5 && mb_strlen($limited['category_labels'][0])===100
    && count(array_unique($limited['category_labels']))===5 && mb_strlen($limited['product_types'][0])===750
    && str_contains($limited['product_types'][0], '› 1 > '), 'Unicode limits and reserved hierarchy delimiters');
$db->exec("UPDATE shop_categories SET name='Camere sport', parent_id='e' WHERE id='b'");
$moved = $feed()[0]->children('g',true);
verify((string)$moved->product_type === 'Accesorii > Camere sport > Insta360 > Insta360 X5'
    && (string)$moved->custom_label_0 === 'Accesorii', 'parent rename and move without product edit');
verify((string)$attrs->price === '114.99 RON' && (string)$attrs->availability === 'in_stock', 'discounted price and availability');
verify((string)$attrs->shipping->price === '25.00 RON' && (string)$attrs->free_shipping_threshold->price_threshold === '399.99 RON', 'dynamic courier and threshold, not pickup');
verify(discoveryImageUrl('/shop-api/uploads/products/ab-1234.png') === 'https://cubisshop.ro/imagini-produse/ab-1234.png', 'public product images');
$db->exec("INSERT INTO shop_products VALUES ('p-3','nou','Nou',55,NULL,0,1,NULL)");
verify(!isset($feed()[1]->children('g',true)->product_type), 'uncategorized product stays in feed');
verify(count($map()->url) === 2 && count($feed()) === 2 && (string)$feed()[1]->children('g', true)->availability === 'out_of_stock', 'new product picked up, including out of stock');
$db->exec("UPDATE shop_products SET is_active=0 WHERE id='p-1'");
verify(count($map()->url) === 1 && count($feed()) === 1 && (string)$feed()[0]->title === 'Nou', 'automatically removes unpublished products');
$row = publicCatalogProductRow($db->query("SELECT * FROM shop_products WHERE id='p-1'")->fetch());
$html = discoveryHtml($row + [
    'sku'=>'TEST-1', 'description_html'=>'<p>Text &amp; detalii</p><script>leak()</script><p onclick="leak()">Text 2</p>',
    'specifications'=>[['label'=>'Culoare', 'value'=>'Albastru']],
    'questions'=>[['question'=>'Este compatibil?', 'answer'=>'Da.']],
], shopProductSeoCategories($db));
verify(str_contains($html, '<link rel="canonical" href="https://cubisshop.ro/magazin/produs/camera/">')
    && str_contains($html, 'data-product-detail>') && str_contains($html, '<h1 data-product-title>Cameră &amp; accesorii</h1>')
    && substr_count($html, '<h1') === 1 && str_contains($html, 'SKU: TEST-1') && str_contains($html, '114,99 RON')
    && str_contains($html, '2 bucăți disponibile') && str_contains($html, 'data-product-image src="https://')
    && str_contains($html, 'data-gt-breadcrumb-schema') && str_contains($html, 'href="/magazin?category=x5"'),
    'Single visible product, breadcrumbs, SKU, price, quantity and image before JS');
verify(str_contains($html, 'Text &amp; detalii') && str_contains($html, '<p>Text 2</p>') && !str_contains($html,'leak()')
    && str_contains($html, '<dd>Albastru</dd>') && str_contains($html, 'Este compatibil?'), 'Safe description, specs and questions');
preg_match('~<script id="cubis-product-schema" type="application/ld\+json">(.*?)</script>~s', $html, $matches);
$schema = json_decode($matches[1],true,512,JSON_THROW_ON_ERROR);
verify($schema['offers']['price']==='114.99' && $schema['image'][0] === 'https://cubisshop.ro/shop-api/uploads/products/photo.png?a=1&b=2', 'Product schema matches offer and image');
verify(cubisOfferRecord($row + ['brands'=>[['name'=>'Compatibilitate']]],null) === null
    && cubisCatalogRecord($row)['manufacturer'] === '', 'Missing manufacturers never replaced with compatibilities');
$branded = $row + ['manufacturer_name'=>'Marca reală','sku'=>'CS-123','supplier_product_code'=>'PRIVATE'];
$export = cubisOfferRecord($branded, null);
verify($export['seller_name'] === 'Cubis Shop' && $export['brand'] === 'Marca reală'
    && $export['price'] === '140.00 RON' && $export['sale_price'] === '114.99 RON'
    && $export['target_countries'] === ['RO'] && !isset($export['mpn'])
    && !str_contains(json_encode([$export, cubisCatalogRecord($branded)]),'PRIVATE'), 'Public fields, regular and sale prices and real identity');
$variant = cubisOfferRecord($branded, ['id'=>'v1', 'sku'=>'CS-V1','price'=>120,'stock_quantity'=>0,'attribute'=>'Culoare','value'=>'Alb']);
verify($variant['item_id']==='v1' && $variant['group_id']==='p-1' && str_contains($variant['url'],'optiune=v1')
    && $variant['availability']==='out_of_stock' && $variant['price']==='120.00 RON', 'Variant URLs, prices and stock');

$db->exec('ALTER TABLE shop_products ADD COLUMN view_count INT DEFAULT 0');
$db->exec('ALTER TABLE shop_products ADD COLUMN created_at TEXT');
$db->exec('CREATE TABLE shop_product_categories (product_id TEXT, category_id TEXT)');
$list = fn(array $params=[]) => cubisRenderListing($db, [], false, $params);
$home = fn() => cubisRenderListing($db, [], true, []);
verify(str_contains($list(), '/magazin/produs/nou/') && str_contains($home(), 'Stoc epuizat')
    && !str_contains($home(), '/magazin/produs/camera/'), 'Only published products, even when sold out');
$db->exec("INSERT INTO shop_products (id,slug,name,price,stock_quantity,is_active,category_id) VALUES ('p-4','nou-4','Cameră nouă',65,1,1,'d')");
$db->exec("INSERT INTO shop_product_categories VALUES ('p-4','a'), ('p-4','d')");
$categoryMap = cubisCategorySitemap($db);
verify(count(simplexml_load_string($categoryMap)->url) === 5 && str_contains($categoryMap, '?category=x5')
    && !str_contains($categoryMap, '?category=hidden'), 'Category sitemap includes active ancestors and secondary assignments');
verify(str_contains($home(), 'href="/magazin?category=acc"') && str_contains($home(), '/magazin/produs/nou-4/')
    && str_contains($list(['category'=>'acc']), 'href="/magazin?category=actiune"')
    && str_contains($list(['category'=>'foto']), '1 bucată disponibilă')
    && substr_count($list(['category'=>'d']), 'cs-native-card') === 1, 'New product in primary, parent and secondary categories without rebuild');
$db->exec("UPDATE shop_products SET price=77.91,stock_quantity=0 WHERE id='p-4'");
verify(str_contains($list(['category'=>'x5']), '77,91 RON') && str_contains($list(['category'=>'acc']), 'Stoc epuizat')
    && str_contains($home(), '77,91 RON'), 'Price and stock edits take effect on next request');
$db->exec("UPDATE shop_products SET is_active=0 WHERE id='p-4'");
verify(!str_contains(cubisCategorySitemap($db), '?category=x5'), 'Drop last archived product category from the sitemap');
verify(!str_contains($home(), '/magazin/produs/nou-4/') && !str_contains($list(), '77,91 RON')
    && str_contains($list(['category'=>'acc']), 'noindex, follow'), 'Archive removes item and empty category is not indexed');
for ($i=1; $i<=26; $i++) {
    $db->exec("INSERT INTO shop_products (id,slug,name,price,stock_quantity,is_active,category_id) VALUES ('p-i$i','item-$i','Produs $i',53,1,1,'d')");
}
$page2 = $list(['category'=>'x5','page'=>2]);
verify(str_contains($list(['category'=>'x5']), 'href="/magazin?category=x5&amp;page=2"')
    && str_contains($page2, 'rel="canonical" href="https://cubisshop.ro/magazin?category=x5&amp;page=2"')
    && substr_count($page2, 'cs-native-card') === 1 && str_contains($page2, 'Pagina anterioară'), 'Crawlable paginated categories');
foreach ([['category'=>'absent'],['category'=>'hidden'],['page'=>3]] as $invalid) {
    try { $list($invalid); throw new Exception('Expected 404'); }
    catch (InvalidArgumentException $expected) { verify(true, 'Unknown or inactive category or missing page => 404'); }
}
