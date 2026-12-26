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
$db->exec('CREATE TABLE shop_products (id TEXT, slug TEXT, name TEXT, price NUMERIC, sale_price NUMERIC, stock_quantity INT, is_active INT)');
$db->exec("INSERT INTO shop_products VALUES ('p-1','camera','Cameră & accesorii',140,114.99,2,1), ('p-2','ascuns','Hidden',1,NULL,0,0)");
$map = fn() => simplexml_load_string(discoveryXml($db, [], false, 0));
$feed = fn() => simplexml_load_string(discoveryXml($db, [], true, 0))->channel->item;
verify(count($map()->url) === 1 && (string)$map()->url[0]->loc === 'https://cubisshop.ro/magazin/produs/camera/', 'canonical active product, exclude inactive');
verify(count($feed()) === 1 && (string)$feed()[0]->title === 'Cameră & accesorii', 'XML escaping and visibility');
$attrs = $feed()[0]->children('g', true);
verify((string)$attrs->price === '114.99 RON' && (string)$attrs->availability === 'in_stock', 'discounted price and availability');
verify((string)$attrs->shipping->price === '25.00 RON' && (string)$attrs->free_shipping_threshold->price_threshold === '399.99 RON', 'dynamic courier and threshold, not pickup');
verify(discoveryImageUrl('/shop-api/uploads/products/ab-1234.png') === 'https://cubisshop.ro/imagini-produse/ab-1234.png', 'public product images');
$db->exec("INSERT INTO shop_products VALUES ('p-3','nou','Nou',55,NULL,0,1)");
verify(count($map()->url) === 2 && count($feed()) === 2 && (string)$feed()[1]->children('g', true)->availability === 'out_of_stock', 'new product picked up, including out of stock');
$db->exec("UPDATE shop_products SET is_active=0 WHERE id='p-1'");
verify(count($map()->url) === 1 && count($feed()) === 1 && (string)$feed()[0]->title === 'Nou', 'automatically removes unpublished products');
$row = publicCatalogProductRow($db->query("SELECT * FROM shop_products WHERE id='p-1'")->fetch());
$html = discoveryHtml($row);
verify(str_contains($html, '<link rel="canonical" href="https://cubisshop.ro/magazin/produs/camera/">') && str_contains($html, '<noscript data-static-product><article>'), 'HTML visible without JS');
preg_match('~<script id="cubis-product-schema" type="application/ld\+json">(.*?)</script>~s', $html, $matches);
$schema = json_decode($matches[1],true,512,JSON_THROW_ON_ERROR);
verify($schema['offers']['price']==='114.99' && $schema['image'][0] === 'https://cubisshop.ro/shop-api/uploads/products/photo.png?a=1&b=2', 'Product schema matches offer and image');
