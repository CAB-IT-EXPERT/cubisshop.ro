<?php
declare(strict_types=1);

define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once __DIR__ . '/../about-api.php';

function aboutCheck(bool $valid, string $reason): void {
    if (!$valid) throw new RuntimeException($reason);
}

$dir = sys_get_temp_dir() . '/cubis-about-' . bin2hex(random_bytes(6));
try {
    $initial = CubisAbout::read($dir);
    aboutCheck($initial['page'] === null && CubisAbout::visible($dir) === ['page'=>null], 'Initial state');
    $image = ['src'=>'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'position'=>'left', 'alt'=>'Cameră', 'caption'=>'Imagine', 'width'=>75, 'ratio'=>'16:9','zoom'=>165,'x'=>30,'y'=>75];
    $block = [
        'title'=>[['text'=>'Ș','size'=>54,'color'=>'#2079ef','bold'=>true,'italic'=>true,'underline'=>true,'mark'=>'#ffefdd'],['text'=>'tiri']],
        'body'=>[['text'=>'Despre noi','link'=>'/contact','font'=>'serif']], 'button'=>[['text'=>'Magazin']],
        'href'=>'/magazin', 'icon'=>'camera', 'hidden'=>false,'image'=>$image,'align'=>'center','line'=>160,'background'=>'#ffffff',
    ];
    $hidden = array_replace($block, ['hidden'=>true,'title'=>[['text'=>'Schiță internă']],'image'=>null]);
    $page = ['blocks'=>[$block,$hidden], 'merchantTitle'=>[['text'=>'Datele firmei']], 'showMerchant'=>false];
    $input = ['version'=>$initial['version'],'page'=>$page];
    $saved = CubisAbout::save($input,$dir);
    aboutCheck($saved === CubisAbout::read($dir) && $initial['version'] !== $saved['version'], 'Persisted version');
    $visible = CubisAbout::visible($dir)['page'];
    aboutCheck(count($visible['blocks']) === 1 && count($saved['page']['blocks']) === 2, 'Hidden section leaked');
    aboutCheck(!$visible['showMerchant'] && !isset($visible['merchantTitle']), 'Merchant toggle');
    $first = $visible['blocks'][0];
    $file = $dir . '/' . $first['image']['src'];
    aboutCheck(is_file($file) && $first['image']['zoom'] === 165 && $first['image']['width'] === 75, 'Image settings');
    aboutCheck($first['title'] == $block['title'] && $first['body'] == $block['body'], 'Formatting changed');
    try {
        CubisAbout::save($input,$dir);
        throw new RuntimeException('Stale save accepted');
    } catch (CubisAboutConflict $expected) {}
    foreach (['size','link','bold','src','zoom','width','position','color','empty','show','huge','image','badLink'] as $fault) {
        $request = $saved;
        $row = &$request['page']['blocks'][0];
        switch ($fault) {
            case 'size': $row['title'][0]['size']=130; break;
            case 'link': $row['body'][0]['link']='javascript:alert(1)'; break;
            case 'badLink': $row['buttons'][0]['href']='//example.org'; break;
            case 'bold': $row['title'][0]['bold']=1; break;
            case 'src': $row['image']['src']='../outside.jpg'; break;
            case 'zoom': $row['image']['zoom']=350; break;
            case 'width': $row['image']['width']=0; break;
            case 'position': $row['image']['position']='anything'; break;
            case 'color': $row['title'][0]['color']='url(test)'; break;
            case 'empty': $row['title']=[]; break;
            case 'show': $request['page']['showMerchant']='true'; break;
            case 'huge': $row['body'][0]['text']=str_repeat('z',8001); break;
            case 'image': $row['image']['src']='data:image/png;base64,Zm9v'; break;
        }
        unset($row);
        try {
            CubisAbout::save($request,$dir);
            throw new RuntimeException("Invalid field accepted: $fault");
        } catch (InvalidArgumentException $expected) {}
    }
    aboutCheck(CubisAbout::read($dir) === $saved && is_file($file),'Rejected input changed data');
    aboutCheck($first['buttons'][0]['href'] === '/magazin','Legacy button migration');
    $advanced = $saved;
    $document = &$advanced['page'];
    $document['showMerchant'] = true;
    $document['merchantIndex'] = 2;
    $run = ['text'=>'Șurub', 'font'=>'humanist', 'tracking'=>6, 'weight'=>600, 'casing'=>'capitalize',
        'mobile'=>['font'=>'system','size'=>12,'weight'=>400,'italic'=>false],
        'desktop'=>['font'=>'classic','size'=>34,'color'=>'#0056af']];
    $document['blocks'][0]['body'] = [];
    $document['blocks'][0]['mobile'] = ['align'=>'center','line'=>160,'padding'=>12,'radius'=>16];
    $document['blocks'][0]['desktop'] = ['align'=>'right','padding'=>52,'radius'=>40,'background'=>'#ffffff'];
    $document['blocks'][0]['name'] = 'detalii';
    $document['blocks'][0]['table'] = ['caption'=>'Comparație','color'=>'#e8f4ff','stripes'=>true,'borders'=>true,
        'header'=>true,'rows'=>[[[$run],[]],[[],[['text'=>'Scrie-ne','link'=>'/contact']]]]];
    $document['blocks'][0]['list'] = ['kind'=>'check','items'=>[['text'=>[$run],'indent'=>1]]];
    $document['blocks'][0]['buttons'][] = array_replace($first['buttons'][0], [
        'action'=>'whatsapp','href'=>'','icon'=>'chat','newTab'=>true,'before'=>true,'variant'=>'outline']);
    $document['blocks'][] = ['title'=>[],'body'=>[],'buttons'=>[],'icon'=>'','align'=>'left','hidden'=>false,'line'=>155,
        'divider'=>['kind'=>'solid','color'=>'#375575','size'=>4,'width'=>85,'gap'=>20]];
    $document['css'] = ['all'=>'.bloc-detalii .titlu, .buton:hover { color: #07f; }','desktop'=>'.tabel {border-radius: 12px;}',
        'mobile'=>'/* test */ .subtitlu {font-size:clamp(15px, 2vw, 18px); background:linear-gradient(45deg, #acf, white)}'];
    $document['presets'] = [['name'=>'Introducere','style'=>['font'=>'serif','tracking'=>6,'weight'=>600]]];
    unset($document);
    $advanced = CubisAbout::save($advanced,$dir);
    $public = CubisAbout::visible($dir)['page'];
    aboutCheck(CubisAbout::read($dir)['page']['merchantIndex'] === 2 && $public['merchantIndex'] === 1,
        'Position must account for hidden blocks before the merchant section');
    foreach ([0, 4, '1', null, 1.5] as $position) {
        $invalid = $advanced;
        $invalid['page']['merchantIndex'] = $position;
        try {
            CubisAbout::save($invalid, $dir);
            throw new RuntimeException('Invalid merchant position accepted');
        } catch (InvalidArgumentException $expected) {}
    }
    aboutCheck(!isset($public['presets']) && count($public['blocks']) === 2,'Private styles or hidden sections exposed');
    aboutCheck($public['blocks'][0]['table']['rows'][0][0][0] == $run && $public['blocks'][0]['list']['items'][0]['text'][0] == $run,'Cell or list item lost formatting');
    aboutCheck($advanced === CubisAbout::read($dir) && $advanced === CubisAbout::save($advanced,$dir),'Document changed on reopen');
    foreach (['.cs-newsletter {color:red}', 'body {color:red}', '.titlu, footer {margin:0}', '.titlu {position:fixed}',
        '.buton{background:url(https://example.org/a)}','.titlu{color:red}</style>', '@import "evil";',
        '.titlu{color:red; background-image:u\72l(x)}','.titlu{font-family:var(--test)}','.titlu { color: blue'] as $css) {
        $invalid = $advanced;
        $invalid['page']['css']['mobile'] = $css;
        try {
            CubisAbout::save($invalid,$dir);
            throw new RuntimeException('Invalid CSS saved');
        } catch (InvalidArgumentException $expected) {}
    }
    foreach (['cell','extraCell','indent','list','weight','font','case','spacing','padding','radius','button','count','icon','divider','preset'] as $fault) {
        $invalid = $advanced;
        $b = &$invalid['page']['blocks'][0];
        switch ($fault) {
            case 'cell': $b['table']['rows'][0][0][0]['link']='javascript:void(0)'; break;
            case 'extraCell': $b['table']['rows'][1][]=[]; break;
            case 'indent': $b['list']['items'][0]['indent']=5; break;
            case 'list': $b['list']['kind']='unlisted'; break;
            case 'weight': $b['body']=[]; $b['title'][0]['mobile']['weight']=799; break;
            case 'font': $b['title'][0]['font']='unlisted'; break;
            case 'case': $b['title'][0]['casing']='invalid'; break;
            case 'spacing': $b['title'][0]['tracking']=-21; break;
            case 'padding': $b['desktop']['padding']=99; break;
            case 'radius': $b['radius']=-1; break;
            case 'button': $b['buttons'][0]['action']='unlisted'; break;
            case 'count': $b['buttons']=array_fill(0,9,$b['buttons'][0]); break;
            case 'icon': $b['buttons'][1]['icon']='unlisted'; break;
            case 'divider': $invalid['page']['blocks'][2]['divider']['size']=0; break;
            case 'preset': $invalid['page']['presets'][0]['name']=''; break;
        }
        unset($b);
        try {
            CubisAbout::save($invalid,$dir);
            throw new RuntimeException("Invalid document accepted: $fault");
        } catch (InvalidArgumentException $expected) {}
    }
    aboutCheck(CubisAbout::read($dir) === $advanced, 'Invalid documents changed saved data');
    $saved['version'] = $advanced['version'];
    $saved = CubisAbout::save($saved,$dir);
    $saved['page']['showMerchant'] = true;
    $saved['page']['blocks'][1]['hidden'] = false;
    $saved['page']['blocks'][1]['image'] = $first['image'];
    $saved['page']['blocks'][0]['image'] = null;
    $saved = CubisAbout::save($saved,$dir);
    aboutCheck(CubisAbout::visible($dir)['page'] === $saved['page'] && is_file($file),'Duplicate lost picture');
    $saved['page']['blocks'][1]['image'] = null;
    $saved = CubisAbout::save($saved,$dir);
    aboutCheck(!is_file($file),'Unused image retained');
    $saved['page']['merchantTitleAfter'] = true;
    $saved['page']['blocks'][0]['title'] = [];
    $saved['page']['blocks'][0]['noTitle'] = true;
    $saved['page']['blocks'][0]['buttons'][0]['hidden'] = true;
    $saved['page']['blocks'][1]['extraText'] = [
        ['kind'=>'title','runs'=>[['text'=>'Alt titlu','bold'=>true]]],
        ['kind'=>'body','runs'=>[['text'=>'Schiță personală']]],
    ];
    $saved['page']['blocks'][1]['order'] = ['body','text0','title','icon','text1','buttons'];
    $saved['page']['blocks'][1]['hiddenParts'] = ['text1','title'];
    $saved = CubisAbout::save($saved,$dir);
    $public = CubisAbout::visible($dir)['page'];
    aboutCheck($public['merchantTitleAfter'] && !$public['blocks'][0]['title'] && !$public['blocks'][0]['buttons'],'Hidden button or removed heading');
    aboutCheck($public['blocks'][1]['order'] === $saved['page']['blocks'][1]['order'] && $public['blocks'][1]['extraText'][0]['runs'][0]['bold'], 'Part order or formatting lost');
    aboutCheck(!$public['blocks'][1]['title'] && !$public['blocks'][1]['extraText'][1]['runs'] && CubisAbout::read($dir) === $saved,'Hidden element leakage');
    foreach (['badKind','badLink','unknown','repeated','wrongSlot','invalidHidden'] as $fault) {
        $invalid = $saved;
        $row = &$invalid['page']['blocks'][1];
        switch ($fault) {
            case 'badKind': $row['extraText'][0]['kind']='html'; break;
            case 'badLink': $row['extraText'][0]['runs'][0]['link']='javascript:void(0)'; break;
            case 'unknown': $row['order'][]='merchant'; break;
            case 'repeated': $row['order'][]='title'; break;
            case 'wrongSlot': $row['order'][]='text9'; break;
            case 'invalidHidden': $row['hiddenParts'][]='order'; break;
        }
        unset($row);
        try {
            CubisAbout::save($invalid,$dir);
            throw new RuntimeException("Invalid element accepted: $fault");
        } catch (InvalidArgumentException $expected) {}
    }
    echo "About: formatted text, media, visibility, stale writes and input validation OK\n";
} finally {
    if (is_dir($dir)) {
        foreach (array_diff(scandir($dir), ['.', '..']) as $file) unlink($dir . '/' . $file);
        rmdir($dir);
    }
}
