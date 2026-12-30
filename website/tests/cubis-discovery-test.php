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
function productSelectSql(): string {return publicCatalogProductSelectSql();}
function productRows(PDO $db, array $rows, array $config, bool $descriptions, bool $internal): array {
    if (!$descriptions || $internal) throw new Exception('Unexpected export scope');
    return $rows;
}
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
$db->exec('ALTER TABLE shop_categories ADD COLUMN description TEXT');
$db->exec('CREATE TABLE shop_products (id TEXT, slug TEXT, name TEXT, price NUMERIC, sale_price NUMERIC, stock_quantity INT, is_active INT, category_id TEXT)');
$db->exec("INSERT INTO shop_products VALUES ('p-1','camera','Cameră & accesorii',140,114.99,2,1,'d'), ('p-2','ascuns','Hidden',1,NULL,0,0,NULL)");
$map = fn() => simplexml_load_string(discoveryXml($db, [], false, 0));
$textMap = fn() => discoveryTextSitemap(discoveryXml($db, [], false, 0));
$pageMap = file_get_contents(dirname(__DIR__) . '/sitemap.xml');
verify(explode("\n", rtrim(discoveryTextSitemap($pageMap))) === array_map('strval', simplexml_load_string($pageMap)->xpath('//*[local-name()="loc"]')), 'Plain sitemap exactly follows the static XML pages');
verify(discoveryTextSitemap('<urlset><url><loc>https://cubisshop.ro/magazin?a=1&amp;b=2</loc></url></urlset>') === "https://cubisshop.ro/magazin?a=1&b=2\n", 'Text output contains decoded URLs');
verify(discoveryTextSitemap('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>https://cubisshop.ro/sitemap-produse-2.xml</loc></sitemap></sitemapindex>') === "https://cubisshop.ro/sitemap-produse-2.txt\n", 'Large catalogs link to text pages');
verify(discoveryTextSitemap('<urlset/>') === '', 'No phantom URLs in an empty sitemap');
verify($textMap() === "https://cubisshop.ro/magazin/produs/camera/\n", 'Text products exclude unpublished items');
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
verify(str_contains($textMap(), "/magazin/produs/nou/\n"), 'New product enters plain sitemap');
$db->exec("UPDATE shop_products SET is_active=0 WHERE id='p-1'");
verify($textMap() === "https://cubisshop.ro/magazin/produs/nou/\n", 'Archived product disappears from plain sitemap');
verify(count($map()->url) === 1 && count($feed()) === 1 && (string)$feed()[0]->title === 'Nou', 'automatically removes unpublished products');
$row = publicCatalogProductRow($db->query("SELECT * FROM shop_products WHERE id='p-1'")->fetch());
$html = discoveryHtml($row + [
    'sku'=>'TEST-1', 'description_html'=>'<p>Text &amp; detalii</p><script>leak()</script><p onclick="leak()">Text 2</p>',
    'brands'=>[['name'=>'Camera X5'],['name'=>'Camera X5']], 'product_model'=>'M-20',
    'specifications'=>[['label'=>'Culoare', 'value'=>'Albastru'],['label'=>'Compatibilitate', 'value'=>'Camera X5'],
        ['label'=>'Compatibilități', 'value'=>'Camera X6']],
    'questions'=>[['question'=>'Este compatibil?', 'answer'=>'Da.']],
], shopProductSeoCategories($db));
verify(str_contains($html, '<link rel="canonical" href="https://cubisshop.ro/magazin/produs/camera/">')
    && str_contains($html, 'data-product-detail>') && str_contains($html, '<h1 data-product-title>Cameră &amp; accesorii</h1>')
    && substr_count($html, '<h1') === 1 && str_contains($html, 'SKU: TEST-1') && str_contains($html, '114,99 RON')
    && str_contains($html, '2 bucăți disponibile') && str_contains($html, 'data-product-image src="https://')
    && str_contains($html, 'data-gt-breadcrumb-schema') && str_contains($html, 'href="/magazin?category=x5"'),
    'Single visible product, breadcrumbs, SKU, price, quantity and image before JS');
$modelLink = '<a href="/magazin?category=x5" aria-label="Insta360 X5">X5</a>';
verify(str_contains($html, $modelLink) && str_contains($html, '"name":"Insta360 X5","item"'),
    'Short visible model and full breadcrumb schema on the product before JS');
verify(str_contains($html, 'data-product-brand></span>') && !str_contains($html, 'data-product-facts')
    && str_contains($html, '<h2>Specificații și compatibilitate</h2>')
    && str_contains($html, '<dt>Compatibilitate</dt><dd>Camera X5, Camera X6</dd>')
    && !str_contains($html, 'Compatibilități'), 'Singular compatibility label before JS');
verify(str_contains($html, 'Text &amp; detalii') && str_contains($html, '<p>Text 2</p>') && !str_contains($html,'leak()')
    && str_contains($html, '<dd>Albastru</dd>') && str_contains($html, 'Este compatibil?'), 'Safe description, specs and questions');
preg_match('~<script id="cubis-product-schema" type="application/ld\+json">(.*?)</script>~s', $html, $matches);
$schema = json_decode($matches[1],true,512,JSON_THROW_ON_ERROR);
verify($schema['offers']['inventoryLevel']['value'] === 2
    && str_contains($html, '<meta property="product:price:amount" content="114.99">')
    && str_contains($html, '<meta property="product:retailer_item_id" content="TEST-1">')
    && str_contains($html, '<meta property="og:title" content="Cameră &amp; accesorii | Cubis Shop">'),
    'Offer quantity and sharing metadata use the public product and sale price');
verify(!str_contains(discoveryHtml($row + ['stock_mode'=>'unlimited']), 'inventoryLevel'), 'Untracked inventory stays private');
verify(str_contains($html, '<meta name="description" content="114,99 lei · În stoc · SKU TEST-1. Cameră &amp; accesorii">')
    && str_contains($html, 'href="https://cubisshop.ro/magazin/produs/camera/fisa.txt"')
    && $schema['offers']['seller']['@id'] === CUBIS_SITE . '/#store', 'Readable offer summary, text link and store identifier');
$details = $row + ['sku'=>'CS-123','supplier_product_code'=>'INTERNAL','stock_mode'=>'unlimited',
    'description_html'=>'<p>Cadru mobil</p><script>leak()</script><p>Lumină LED</p>',
    'questions'=>[['question'=>'Ce capacitate?', 'answer'=>'Două piese'], ['question'=>'Secret','answer'=>'']],
    'brands'=>[['name'=>'X5']], 'specifications'=>[['label'=>'Material','value'=>'Plastic']]];
$plain = cubisProductText($details, shopProductSeoCategories($db));
verify(str_contains($plain, '114,99 RON · În stoc · SKU CS-123') && str_contains($plain, 'Compatibil cu X5')
    && str_contains($plain, 'Material Plastic') && str_contains($plain, "Ce capacitate?\nDouă piese")
    && str_contains($plain, 'Cadru mobil Lumină LED') && !preg_match('/INTERNAL|leak|Secret|buc\./', $plain)
    && cubisCatalogRecord($details)['text_url'] === discoveryUrl($details) . 'fisa.txt',
    'Public plain text includes descriptions and answered questions without hidden quantities or internal fields');
$noStock = array_replace($details, ['stock_mode'=>'tracked','stock_quantity'=>0,'sale_price'=>96.23]);
verify(str_contains(cubisProductText($noStock, []), '96,23 RON · Stoc epuizat · SKU CS-123')
    && str_contains(discoveryHtml($noStock), '96,23 lei · Stoc epuizat · SKU CS-123'), 'Offer changes propagate to snippets and text');
$edge = array_replace($details, ['meta_description'=>'Aparate "Foto" & accesorii', 'sku'=>'AB"123', 'name'=>'Produs <b>X</b>']);
verify(str_contains(discoveryHtml($edge), 'AB&quot;123. Aparate &quot;Foto&quot; &amp; accesorii'), 'Escape public offer text for HTML');
verify(array_column($schema['additionalProperty'],'value') === ['Camera X5','Camera X6','Albastru']
    && array_column($schema['additionalProperty'],'name') === ['Compatibilitate','Compatibilitate','Culoare'] && $schema['model']==='M-20'
    && !isset($schema['brand']), 'Structured data distinguishes compatibility, model and manufacturer');
verify(cubisCompatibleModels(['brands'=>[['name'=>'Kukirin G2']], 'specifications'=>[
    ['label'=>'Compatibilitate','value'=>'KuKirin G2'],['label'=>'Compatibilitate','value'=>'G2 2025']]])
    === ['KuKirin G2','G2 2025'], 'Combine compatible models from associations and specifications without duplicates');
verify($schema['offers']['price']==='114.99' && $schema['image'][0] === 'https://cubisshop.ro/shop-api/uploads/products/photo.png?a=1&b=2', 'Product schema matches offer and image');
verify(cubisOfferRecord($row + ['brands'=>[['name'=>'Compatibilitate']]],null) === null
    && cubisCatalogRecord($row)['manufacturer'] === '', 'Missing manufacturers never replaced with compatibilities');
$branded = $row + ['manufacturer_name'=>'Marca reală','sku'=>'CS-123','supplier_product_code'=>'PRIVATE'];
$brandedHtml = discoveryHtml($branded + ['brands'=>[['name'=>'Model 1']]], shopProductSeoCategories($db));
verify(str_contains($brandedHtml, 'data-product-sku>SKU: CS-123</span> <span data-product-brand><a href="/magazin?manufacturer=Marca%20real%C4%83">Producător: Marca reală</a></span>')
    && !str_contains($brandedHtml, 'data-product-brand>Compatibilitate:'), 'Manufacturer follows SKU even with compatible models');
verify(str_contains(discoveryHtml($branded + ['manufacturer_id'=>'m-17'], shopProductSeoCategories($db)),
    'href="/magazin?manufacturer=m-17">Producător: Marca reală</a>'), 'Manufacturer link prefers the assigned identifier');
$entry = cubisCatalogTextEntry($branded + [
    'brands'=>[['name'=>'Model 1'],['name'=>'Model 2']], 'specifications'=>[['label'=>'Culoare','value'=>'Albastru']],
    'description_html'=>'<ul><li>Seria A</li><li>Seria B</li></ul><script>secret()</script>',
]);
verify(str_contains($entry, '114,99 RON · În stoc (2 buc.) · SKU CS-123 · Producător Marca reală')
    && str_contains($entry,'Compatibil cu Model 1, Model 2') && str_contains($entry,'Culoare Albastru')
    && str_contains($entry,'Seria A Seria B') && !str_contains($entry,'PRIVATE') && !str_contains($entry,'secret()'),
    'Product recommendations use public compatibility, separated text, price and inventory only');
verify(str_contains(cubisCatalogText($db, [], 1),"Stoc epuizat") && !str_contains(cubisCatalogText($db, [], 1),'/camera/'),
    'Unbranded products remain readable and archived products are absent');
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
function testEntities(string $html): array {
    preg_match('~<script type="application/ld\+json" data-cubis-entities>(.*?)</script>~s', $html, $matches);
    return json_decode($matches[1],true,512,JSON_THROW_ON_ERROR)['@graph'];
}
[$store,$website] = testEntities($home());
verify($store['@type']==='OnlineStore' && $store['@id']===$website['publisher']['@id']
    && $store['logo']===CubisBranding::logoUrl() && $website['url']===CUBIS_SITE.'/', 'Website uses the public shop identity and dynamic logo');
verify(str_contains($list(), '/magazin/produs/nou/') && str_contains($home(), 'Stoc epuizat')
    && !str_contains($home(), '/magazin/produs/camera/'), 'Only published products, even when sold out');
verify(str_contains($list(), 'data-category-count>1 produs</span>'), 'The shop total appears beside its title before JS');
$db->exec("INSERT INTO shop_products (id,slug,name,price,stock_quantity,is_active,category_id) VALUES ('p-4','nou-4','Cameră nouă',65,1,1,'d')");
$db->exec("INSERT INTO shop_product_categories VALUES ('p-4','a'), ('p-4','d')");
$categoryMap = cubisCategorySitemap($db);
verify(str_contains($list(['category'=>'x5']), $modelLink), 'Category and product show the same short model before JS');
$db->exec("UPDATE shop_categories SET name='ACCESORII FOTO / VIDEO', description='Camere & accesorii <test>' WHERE id='e'");
$intro = $list(['category'=>'acc']);
verify(str_contains($intro, 'class="is-category">Accesorii <span>foto / video</span></h1>')
    && str_contains($intro, 'data-category-count>1 produs</span>')
    && str_contains($intro, 'data-category-description>Camere &amp; accesorii &lt;test&gt;</p>')
    && str_contains($intro, 'aria-current="page">Toate (1)</a>')
    && str_contains($intro, '<a href="/magazin?category=actiune">Camere sport</a>')
    && !str_contains($intro, 'href="/magazin?category=x5"'), 'Category title, escaped CRM description, unique count and direct children');
verify(str_contains($list(['category'=>'x5']), 'data-category-links></nav>'), 'Leaf category omits shortcuts');
verify(str_contains(discoveryTextSitemap($categoryMap), "?category=x5\n") && !str_contains(discoveryTextSitemap($categoryMap), '?category=hidden'), 'Visible categories in plain sitemap');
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
verify(!str_contains(discoveryTextSitemap(cubisCategorySitemap($db)), '?category=x5'), 'Empty category disappears from plain sitemap');
verify(!str_contains($home(), '/magazin/produs/nou-4/') && !str_contains($list(), '77,91 RON')
    && str_contains($list(['category'=>'acc']), 'noindex, follow'), 'Archive removes item and empty category is not indexed');
for ($i=1; $i<=26; $i++) {
    $db->exec("INSERT INTO shop_products (id,slug,name,price,stock_quantity,is_active,category_id) VALUES ('p-i$i','item-$i','Produs $i',53,1,1,'d')");
}
$page2 = $list(['category'=>'x5','page'=>2]);
$part = testEntities($page2)[0];
verify($part['@type']==='CollectionPage' && $part['mainEntity']['numberOfItems']===1
    && $part['url']===CUBIS_SITE . '/magazin?category=x5&page=2'
    && str_contains($page2, 'Insta360 X5 la Cubis Shop. 26 produse în catalog. Pagina 2 din 2.')
    && str_contains($page2, 'data-gt-breadcrumb-schema')
    && str_contains($page2, 'href="' . $part['mainEntity']['itemListElement'][0]['url'] . '"'),
    'Page-specific category metadata, public list and breadcrumbs track paginated HTML');
verify(!str_contains($list(['q'=>'private search']), 'data-cubis-entities')
    && !str_contains($list(['q'=>'private search']), 'private search')
    && str_contains($list(['q'=>'private search']), 'noindex, follow'), 'Filtered pages never advertise unrelated items or user input');
verify(str_contains($list(['category'=>'x5']), 'href="/magazin?category=x5&amp;page=2"')
    && str_contains($page2, 'rel="canonical" href="https://cubisshop.ro/magazin?category=x5&amp;page=2"')
    && str_contains($page2, 'data-category-count>26 produse</span>')
    && str_contains($page2, 'data-results-range>26–26 din 26 produse</strong>')
    && substr_count($page2, 'cs-native-card') === 1 && str_contains($page2, 'Pagina anterioară'), 'Crawlable paginated categories');
foreach ([['category'=>'absent'],['category'=>'hidden'],['page'=>3]] as $invalid) {
    try { $list($invalid); throw new Exception('Expected 404'); }
    catch (InvalidArgumentException $expected) { verify(true, 'Unknown or inactive category or missing page => 404'); }
}
for ($i=27; $i<=55; $i++) {
    $db->exec("INSERT INTO shop_products (id,slug,name,price,stock_quantity,is_active,category_id) VALUES ('p-i$i','item-$i','Produs $i',53,1,1,'d')");
}
$plain1 = cubisCatalogText($db, [], 1);
$plain2 = cubisCatalogText($db, [], 2);
verify(str_contains($plain1, '/catalog-produse-2.txt') && !str_contains($plain2, 'Pagina următoare')
    && substr_count($plain1, '/magazin/produs/') === 50 && substr_count($plain2, '/magazin/produs/') === 6,
    'Text catalog pages cover all active products');
try { cubisCatalogText($db, [], 3); throw new Exception('Expected 404'); }
catch (InvalidArgumentException $expected) { verify(true, 'Out of range text page => 404'); }
