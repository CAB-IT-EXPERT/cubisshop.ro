<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once __DIR__ . '/../catalog-filters-api.php';

function checkFilterTest(bool $condition, string $message): void
{
    if (!$condition) throw new RuntimeException($message);
}

function expectInvalidFilter(array $settings): void
{
    try {
        CubisCatalogFilters::validate($settings);
        throw new RuntimeException('Invalid filter accepted');
    } catch (InvalidArgumentException $expected) {
        // Validation must reject the entire document, without silently truncating it.
    }
}

$base = array_map(fn($id) => ['id'=>$id, 'label'=>$id, 'enabled'=>true],
    ['category','brand','manufacturer','price','availability']);
$branch = ['id'=>'scooters','scope'=>'tree','show'=>true];
$criteria = ['minimum'=>2,'mode'=>'all','conditions'=>[['field'=>'stock','op'=>'equals','value'=>'yes']]];
$visibility = ['shop'=>false,'categories'=>false,'rules'=>[$branch,
    ['id'=>'parts','scope'=>'children','show'=>false],['id'=>'levers','scope'=>'page','show'=>true]],'criteria'=>$criteria];
$group = $base;
$group[0]['enabled'] = false;
$group[] = [
    'id'=>'custom-1', 'label'=>'Tip piesă', 'enabled'=>true, 'visibility'=>$visibility,
    'choices'=>[
        ['label'=>'Manete', 'mode'=>'all', 'conditions'=>[
            ['field'=>'name','op'=>'contains','value'=>'manet'],
            ['field'=>'price','op'=>'min','value'=>'50,00'],
        ]],
        ['label'=>'Altele', 'mode'=>'any', 'conditions'=>[
            ['field'=>'stock','op'=>'equals','value'=>'yes'],
            ['field'=>'rating','op'=>'above','value'=>'4.5'],
        ]],
    ],
];
$settings = ['global'=>$base, 'categories'=>['scooters'=>$group]];
$scoped = $settings;
foreach ([0, 1, 2] as $i) {
    $scoped['global'][$i]['valueScope'] = 'catalog';
    $scoped['categories']['scooters'][$i]['valueScope'] = 'category';
}
$validated = CubisCatalogFilters::validate($scoped);
checkFilterTest($validated['global'] === $scoped['global'], 'Preserve independent catalog options');
checkFilterTest(!isset($validated['categories']->scooters[0]['valueScope']), 'Default category scope must stay backward-compatible');
foreach (['category','catalog'] as $scope) {
    $rules = $settings;
    $rules['global'][] = ['id'=>'custom-attr-test','label'=>'Material','enabled'=>true,'attribute'=>'Material'];
    $rules['global'][] = ['id'=>'custom-all','label'=>'Alte atribute','enabled'=>true,'allAttributes'=>true];
    foreach ($rules['global'] as $i => $filter) $rules['global'][$i]['valueScope'] = $scope;
    $rules['categories']['scooters'][5]['valueScope'] = $scope;
    $result = CubisCatalogFilters::validate($rules);
    foreach (array_slice($result['global'], 3) as $filter) {
        checkFilterTest($filter['valueScope'] === $scope, 'Preserve scope on price, stock and attributes');
    }
    checkFilterTest($result['categories']->scooters[5]['valueScope'] === $scope, 'Preserve custom rule scope');
}
foreach ([[0,'wrong'],[1,null],[2,[]],[3,'all'],[4,true],[5,'']] as [$index,$scope]) {
    $badScope = $settings;
    $badScope['categories']['scooters'][$index]['valueScope'] = $scope;
    expectInvalidFilter($badScope);
}
$dir = sys_get_temp_dir() . '/cubis-filter-test-' . bin2hex(random_bytes(8));
try {
    $empty = CubisCatalogFilters::read($dir);
    checkFilterTest($empty['settings'] === null, 'First use must keep the original catalog filters');
    $auto = ['id'=>'custom-dynamic','label'=>'Din produse','enabled'=>true,'allAttributes'=>true,'excluded'=>['Greutate']];
    $single = ['id'=>'custom-voltage','label'=>'Voltaj','enabled'=>true,'attribute'=>'Tensiune de ieșire','separator'=>'whole'];
    $attribute = ['field'=>'attribute','op'=>'min','value'=>'54,6 V','attribute'=>'Tensiune de ieșire'];
    $dynamic = ['global'=>[...$base,$auto,$single], 'categories'=>['parts'=>$group]];
    $dynamic['global'][0]['visibility'] = $visibility;
    $dynamic['global'][0]['visibility']['criteria']['conditions'] = [
        ['field'=>'attribute','op'=>'exists','value'=>'','attribute'=>'Filet'],
        ['field'=>'attribute','op'=>'missing','value'=>'','attribute'=>'Pas'],
    ];
    $dynamic['categories']['parts'][5]['choices'][0]['conditions'][] = $attribute;
    checkFilterTest(!CubisCatalogFilters::needsAttributes($settings), 'No extra reads for ordinary filters');
    checkFilterTest(CubisCatalogFilters::needsAttributes(['global'=>[$auto],'categories'=>[]]), 'Automatic discovery must query the live products');
    checkFilterTest(CubisCatalogFilters::needsAttributes(['global'=>[],'categories'=>$dynamic['categories']]), 'Custom conditions must load attributes');
    $index = CubisCatalogFilters::attributeIndex([
        ['id'=>'a','specifications'=>[['name'=>'Montaj','value'=>' Magnetic ','secret'=>'never'],['label'=>'Gol','value'=>' ']]],
        ['id'=>'b','specifications_json'=>'[{"label":"Filet","value":"M6"}]'],
        ['id'=>'c','specifications_json'=>'not json'],
    ]);
    checkFilterTest((array)$index === ['a'=>[['label'=>'Montaj','value'=>'Magnetic']], 'b'=>[['label'=>'Filet','value'=>'M6']]], 'Product attribute index must only include public pairs');
    checkFilterTest(CubisCatalogFilters::attributeNames($dynamic,$index) === ['Filet','Pas','Tensiune de ieșire','Montaj'], 'Unexpected attribute suggestions');
    $many = array_map(static fn(int $i) => ['label'=>"Atribut $i", 'value'=>(string)($i-1)], range(1,60));
    $fullIndex = CubisCatalogFilters::attributeIndex([['id'=>'full','specifications_json'=>json_encode($many)]]);
    checkFilterTest($fullIndex->full === $many, 'The filter API must retain all 60 product specifications, including zero');
    foreach ([['attribute'=>' '], ['attribute'=>str_repeat('x',161)], ['separator'=>'bad'], ['choices'=>[]], ['allAttributes'=>false]] as $invalid) {
        $copy = $dynamic;
        $copy['global'][6] = array_replace($single,$invalid);
        expectInvalidFilter($copy);
    }
    foreach ([['excluded'=>[' ']],['excluded'=>'bad'],['allAttributes'=>1],['choices'=>[]]] as $invalid) {
        $copy = $dynamic;
        $copy['global'][5] = array_replace($auto,$invalid);
        expectInvalidFilter($copy);
    }
    foreach ([['attribute'=>''],['op'=>'unknown'],['value'=>'abc'],['value'=>'2 to 5 V']] as $invalid) {
        $copy = $dynamic;
        $copy['global'][0]['visibility']['criteria']['conditions'][] = array_replace($attribute,$invalid);
        expectInvalidFilter($copy);
    }
    $revision = CubisCatalogFilters::save(['settings'=>$dynamic,'version'=>$empty['version']], $dir);
    checkFilterTest(json_decode(json_encode(CubisCatalogFilters::read($dir)['settings']),true) === $dynamic, 'Dynamic sources and attribute conditions must round trip');
    $empty = $revision;
    $settings['global'][3]['visibility'] = $visibility;
    foreach ([
        ['shop'=>'0'], ['categories'=>1], ['rules'=>[]], ['rules'=>[$branch,$branch]],
        ['rules'=>[array_replace($branch,['scope'=>'any'])]], ['rules'=>[array_replace($branch,['id'=>'../bad'])]],
        ['rules'=>[array_replace($branch,['show'=>'yes'])]], ['criteria'=>null],
        ['criteria'=>array_replace($criteria,['minimum'=>0])], ['criteria'=>array_replace($criteria,['mode'=>'unknown'])],
        ['criteria'=>array_replace($criteria,['conditions'=>array_fill(0,13,$criteria['conditions'][0])])],
        ['criteria'=>array_replace($criteria,['conditions'=>[['field'=>'stock','op'=>'equals','value'=>'invalid']]])],
    ] as $invalid) {
        $copy = $settings;
        $copy['global'][3]['visibility'] = array_replace($visibility,$invalid);
        expectInvalidFilter($copy);
    }
    $body = ['version'=>$empty['version'], 'settings'=>$settings];
    $first = CubisCatalogFilters::save($body, $dir);
    checkFilterTest($first['version'] !== $empty['version'], 'Missing revision change');
    checkFilterTest(json_decode(json_encode(CubisCatalogFilters::read($dir)['settings']), true) === $settings, 'Round trip');
    try {
        CubisCatalogFilters::save(['version'=>$body['version'], 'settings'=>['global'=>$base,'categories'=>[]]], $dir);
        throw new RuntimeException('Stale save accepted');
    } catch (FilterRevisionConflict $expected) {
        checkFilterTest(CubisCatalogFilters::read($dir)['version'] === $first['version'], 'Lost data after conflict');
    }
    foreach ([
        ['field'=>'script','op'=>'contains','value'=>'anything'],
        ['field'=>'price','op'=>'contains','value'=>'2'],
        ['field'=>'rating','op'=>'max','value'=>'5.01'],
        ['field'=>'stock','op'=>'equals','value'=>'1'],
        ['field'=>'sku','op'=>'equals','value'=>' '],
        ['field'=>'sku','op'=>'equals','value'=>str_repeat('a',121)],
        ['field'=>'price','op'=>'above','value'=>'0,001'],
    ] as $invalid) {
        $copy = $settings;
        $copy['categories']['scooters'][5]['choices'][0]['conditions'][0] = $invalid;
        expectInvalidFilter($copy);
    }
    $copy = $settings;
    $copy['global'][] = $base[0];
    expectInvalidFilter($copy);
    $copy = $settings;
    $copy['categories']['scooters'][5]['choices'][1]['label'] = 'Manete';
    expectInvalidFilter($copy);
    $copy = $settings;
    $copy['categories']['scooters'][5]['choices'][1]['conditions'] = [];
    expectInvalidFilter($copy);
    $copy = $settings;
    $copy['categories']['scooters'][5]['id'] = 'custom-<>""';
    expectInvalidFilter($copy);
    $copy = $settings;
    array_pop($copy['global']);
    expectInvalidFilter($copy);
    $copy = $settings;
    $copy['global'][0]['icon'] = '../camera.svg';
    expectInvalidFilter($copy);
    $copy['global'][0]['icon'] = 'lucide:camera';
    $copy['global'][1]['icon'] = 'none';
    $copy['categories']['scooters'][5]['icon'] = 'unknown:not-in-library';
    try {
        CubisCatalogFilters::save(['version'=>$first['version'],'settings'=>$copy], $dir);
        throw new RuntimeException('Unknown icon accepted');
    } catch (InvalidArgumentException $expected) {
        checkFilterTest(!glob($dir.'/*.svg'), 'Aborted save left an unused icon');
        checkFilterTest(CubisCatalogFilters::read($dir)['version'] === $first['version'], 'Aborted save overwrote filters');
    }
    $copy['categories']['scooters'][5]['icon'] = 'lucide:camera';
    $icons = CubisCatalogFilters::save(['version'=>$first['version'],'settings'=>$copy], $dir);
    $editor = CubisCatalogFilters::forEditor($icons, $dir);
    checkFilterTest($editor['supportsValueScope'] === true, 'Editor knows it can save option scope');
    checkFilterTest(str_starts_with($editor['icons']->{'lucide:camera'}, 'data:image/svg+xml;base64,'), 'Missing editor icon');
    checkFilterTest($icons['settings']['global'][1]['icon'] === 'none', 'Explicitly hidden icon lost');
    unset($copy['global'][0]['icon']);
    $categoryOnly = CubisCatalogFilters::save(['version'=>$icons['version'],'settings'=>$copy], $dir);
    checkFilterTest(count(glob($dir.'/*.svg')) === 1, 'Icon still referenced by a category was deleted');
    $reset = CubisCatalogFilters::save(['version'=>$categoryOnly['version'], 'settings'=>['global'=>$base,'categories'=>[]]], $dir);
    checkFilterTest(!glob($dir.'/*.svg'), 'Reset did not remove the last icon');
    checkFilterTest(json_encode($reset['settings']['categories']) === '{}', 'Empty category map must stay an object');
    $scopeSave = CubisCatalogFilters::save(['version'=>$reset['version'], 'settings'=>$scoped], $dir);
    checkFilterTest(CubisCatalogFilters::read($dir)['settings']['global'] === $scoped['global'], 'Scope round trip failed');
    $restored = CubisCatalogFilters::save(['version'=>$scopeSave['version'], 'settings'=>$settings], $dir);
    checkFilterTest($restored['version'] === $first['version'], 'Restoring simplification changed the original revision');
    echo "Catalog filters: dynamic attributes, validation, draft, conflict, icons and reset passed.\n";
} finally {
    foreach (glob($dir . '/*.svg') as $file) unlink($file);
    foreach (['current.json','current.tmp','write.lock'] as $name) {
        if (is_file("$dir/$name")) unlink("$dir/$name");
    }
    if (is_dir($dir)) rmdir($dir);
}
