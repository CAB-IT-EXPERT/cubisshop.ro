<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once dirname(__DIR__) . '/api.php';

function checkIcon(bool $ok, string $message): void {
    if (!$ok) throw new RuntimeException($message);
}
$all = categoryIconPage('', '', 1);
checkIcon($all['total'] === 24536 && $all['pages'] === 1023 && count($all['items']) === 24, 'Paginare catalog');
foreach ($all['items'] as $item) {
    preg_match_all('/\b(?:stroke|fill|color)="([^"]+)"/', $item['svg'], $colors);
    checkIcon(in_array('currentColor', $colors[1], true) && !array_diff($colors[1], ['currentColor', 'none']), 'Iconiță monocromă ' . $item['key']);
}
checkIcon(count(categoryIconPage('', '', $all['pages'])['items']) === 8, 'Ultima pagină');
checkIcon(categoryIconPage('', 'general', 1)['total'] === 7361, 'Pondere generală');
checkIcon(categoryIconPage('CEASURI DE MÂNĂ', '', 1) === categoryIconPage('ceasuri de mana', '', 1), 'Diacritice');
foreach (['ceasuri de mână'=>'watch','accesorii camere foto video'=>'photo','accesorii console jocuri'=>'games',
          'accesorii pc laptop'=>'pc','baterii'=>'power','trotinete'=>'scooter'] as $name=>$group) {
    $items = categoryIconPage($name, $group, 1)['items'];
    checkIcon(count($items) > 1, $name);
    foreach ($items as $item) checkIcon(str_starts_with($item['svg'], '<svg ') && str_ends_with($item['svg'],'</svg>'), $item['key']);
}
$sample = ['icon_key'=>'lucide:camera','icon_path'=>'uploads/categories/icons/sample.svg','icon_motion'=>'pulse',
    'thumbnail_path'=>'uploads/categories/a.png','menu_image_path'=>'uploads/categories/b.png','is_active'=>1];
checkIcon(nextCategoryIcon([], $sample) === ['lucide:camera',$sample['icon_path'],'pulse'], 'Client vechi');
checkIcon(nextCategoryIcon(['icon_remove'=>true], $sample) === [null,null,'none'], 'Eliminare');
checkIcon(nextCategoryIcon(['icon_motion'=>'float'], $sample) === ['lucide:camera',$sample['icon_path'],'float'], 'Schimbare animație');
$public = categoryRow($sample, ['public_base_url'=>'https://example.test/shop-api/']);
checkIcon($public['icon_color'] === 'black', 'Implicit negru');
checkIcon($public['home_image_source'] === 'icon', 'Implicit iconiță când există');
checkIcon($public['menu_icon_source'] === null, 'Categoriile existente nu au o alegere explicită');
$textOnly = $sample + ['menu_icon_source'=>'none'];
checkIcon(categoryRow($textOnly, ['public_base_url'=>'https://example.test/'])['menu_icon_source'] === 'none', 'Afișare doar cu text');
writeCategoryImages(['menu_icon_source'=>'none'], $sample, static function ($thumbnail,$menu,$icon,$home,$source) use ($sample) {
    checkIcon($source === 'none' && $home === 'icon' && $menu === $sample['menu_image_path'] && $icon[1] === $sample['icon_path'], 'Ascunderea în meniu nu șterge imaginile');
});
writeCategoryImages([], $textOnly, static function ($thumbnail,$menu,$icon,$home,$source) {
    checkIcon($source === 'none', 'Clienții vechi păstrează opțiunea fără iconiță');
});
$withMenu = $sample + ['menu_icon_source'=>'thumbnail'];
checkIcon(categoryRow($withMenu, ['public_base_url'=>'https://example.test/'])['menu_icon_source'] === 'thumbnail', 'Alegerea apare în catalog');
writeCategoryImages(['home_image_source'=>'icon'], $withMenu, static function ($thumbnail,$menu,$icon,$home,$source) use ($sample) {
    checkIcon($source === 'thumbnail' && $home === 'icon' && $menu === $sample['menu_image_path'], 'Clientul vechi păstrează alegerea pentru meniu');
});
writeCategoryImages(['menu_icon_source'=>'icon','home_image_source'=>'thumbnail'], $withMenu, static function ($thumbnail,$menu,$icon,$home,$source) {
    checkIcon($source === 'icon' && $home === 'thumbnail', 'Alegere separată pentru meniu');
});
try {
    writeCategoryImages(['menu_icon_source'=>'menu_image'], $sample, static function () {});
    throw new RuntimeException('Nu trebuie permisă poza mare lângă denumire');
} catch (InvalidArgumentException $expected) {}
writeCategoryImages([], $sample + ['home_image_source'=>'thumbnail'], static function ($thumbnail,$menu,$icon,$source) {
    checkIcon($source === 'thumbnail', 'Un client mai vechi nu modifică preferința');
});
writeCategoryImages(['home_image_source'=>'thumbnail'], $sample, static function ($thumbnail,$menu,$icon,$source) use ($sample) {
    checkIcon($source === 'thumbnail' && $menu === $sample['menu_image_path'] && $icon[1] === $sample['icon_path'], 'Preferință independentă');
});
try {
    writeCategoryImages(['home_image_source'=>'menu_image'], $sample, static function () {});
    throw new RuntimeException('Nu trebuie permisă imaginea din Mega Menu pe card');
} catch (InvalidArgumentException $expected) {}
foreach (['black','blue'] as $color) {
    $saved = $sample + ['icon_color'=>$color];
    checkIcon(categoryRow($saved, ['public_base_url'=>'https://example.test/'])['icon_color'] === $color, 'Culoare publică');
    writeCategoryImages([], $saved, static function ($thumbnail,$menu,$icon) use ($color,$sample) {
        checkIcon($icon === [$sample['icon_key'],$sample['icon_path'],'pulse',$color], 'Păstrăm culoarea pentru clienți vechi');
    });
}
writeCategoryImages(['icon_color'=>'blue'], $sample, static function ($thumbnail,$menu,$icon) use ($sample) {
    checkIcon($icon === [$sample['icon_key'],$sample['icon_path'],'pulse','blue'], 'Schimbarea culorii păstrează imaginea și animația');
});
try {
    writeCategoryImages(['icon_color'=>'red'], $sample, static function () {});
    throw new RuntimeException('Culoare neacceptată salvată');
} catch (InvalidArgumentException $expected) {}
checkIcon(!isset($public['icon_path']) && $public['icon_url'] === 'https://example.test/shop-api/'.$sample['icon_path'], 'Cale iconiță');
foreach ([['icon_key'=>'../fake'],['icon_motion'=>'random'],['icon_base64'=>base64_encode('<svg/>')],
          ['icon_remove'=>true,'icon_key'=>'lucide:camera'],['icon_base64'=>str_repeat('A',700000)]] as $body) {
    try {
        nextCategoryIcon($body, $sample);
        throw new RuntimeException('Iconiță invalidă acceptată');
    } catch (InvalidArgumentException $expected) {}
}
$png = file_get_contents(dirname(__DIR__,2).'/website/assets/cubis-favicon.png');
checkIcon(categoryIconUpload(base64_encode($png)) === ['png',$png], 'Transparența PNG trebuie păstrată');
echo "category-icons: OK\n";
