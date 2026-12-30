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
checkIcon($public['icon_motion_trigger'] === 'both' && $public['icon_motion_target'] === 'both', 'Opțiuni implicite pentru iconițele existente');
foreach (['auto','hover','both'] as $trigger) {
    foreach (['navbar','mega','both'] as $target) {
        $options = ['icon_motion_trigger'=>$trigger, 'icon_motion_target'=>$target];
        foreach ([[$options, $sample], [[], $sample + $options]] as [$body, $original]) {
            writeCategoryImages($body, $original, static function ($thumbnail, $menu, $icon) use ($sample, $options) {
                checkIcon(array_slice($icon,4) === array_values($options), 'Salvare și păstrare la editare din aplicații mai vechi');
                $row = categoryRow($sample + $options, ['public_base_url'=>'https://example.test/']);
                checkIcon(array_intersect_key($row, $options) === $options, 'Opțiuni publice pentru animație');
            });
        }
    }
}
writeCategoryImages(['icon_remove'=>true], $sample + ['icon_motion_trigger'=>'auto','icon_motion_target'=>'navbar'],
    static function ($thumbnail, $menu, $icon) {
        checkIcon($icon === [null,null,'none','black','both','both'], 'Eliminarea iconiței resetează preferințele');
    });
foreach ([['icon_motion_trigger'=>'random'], ['icon_motion_target'=>'all'], ['icon_motion_target'=>['navbar']]] as $body) {
    try {
        writeCategoryImages($body, $sample, static function () {});
        throw new RuntimeException('Nu trebuie permisă o setare de animație necunoscută');
    } catch (InvalidArgumentException $expected) {}
}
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
        checkIcon($icon === [$sample['icon_key'],$sample['icon_path'],'pulse',$color,'both','both'], 'Păstrăm culoarea pentru clienți vechi');
    });
}
writeCategoryImages(['icon_color'=>'blue'], $sample, static function ($thumbnail,$menu,$icon) use ($sample) {
    checkIcon($icon === [$sample['icon_key'],$sample['icon_path'],'pulse','blue','both','both'], 'Schimbarea culorii păstrează imaginea și animația');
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
$menuDb = new PDO('sqlite::memory:');
$menuDb->exec('CREATE TABLE shop_mega_menu_settings (id INTEGER PRIMARY KEY, desktop_px INTEGER, compact_px INTEGER, revision INTEGER)');
$menuDb->exec('INSERT INTO shop_mega_menu_settings VALUES (1, 14, 12, 0)');
$menu = megaMenuSettings($menuDb);
checkIcon($menu === ['desktop_px'=>14, 'compact_px'=>12, 'revision'=>0], 'Valori inițiale pentru meniu');
foreach ([['desktop_px'=>9], ['compact_px'=>23], ['desktop_px'=>12.5], ['revision'=>-1], ['revision'=>'0']] as $invalid) {
    try {
        saveMegaMenuSettings($menuDb, $invalid + $menu);
        throw new RuntimeException('Setări de meniu invalide acceptate');
    } catch (InvalidArgumentException $expected) {}
}
$saved = saveMegaMenuSettings($menuDb, ['desktop_px'=>18, 'compact_px'=>15, 'revision'=>0]);
checkIcon($saved === ['desktop_px'=>18, 'compact_px'=>15, 'revision'=>1], 'Salvare Mega Menu');
checkIcon(saveMegaMenuSettings($menuDb, $menu) === null && megaMenuSettings($menuDb) === $saved, 'Editările simultane nu se suprascriu');
echo "category-icons: OK\n";
