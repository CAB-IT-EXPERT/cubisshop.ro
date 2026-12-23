<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
function heroAssert(bool $ok, string $message): void
{
    if (!$ok) throw new RuntimeException($message);
}
function heroReject(array $body): void
{
    $before = CubisHero::current();
    try { CubisHero::save($body); }
    catch (InvalidArgumentException | HeroConflict $e) {
        heroAssert(CubisHero::current() === $before, 'Rejected save changed published carousel');
        return;
    }
    throw new RuntimeException('Invalid hero accepted');
}

$dir = sys_get_temp_dir() . '/cubis-hero-' . bin2hex(random_bytes(6));
mkdir($dir);
try {
    copy(dirname(__DIR__) . '/hero.php', "$dir/hero.php");
    require "$dir/hero.php";
    $initial = CubisHero::current();
    $common = $initial['common'];
    $image = imagecreatetruecolor(1400, 530);
    ob_start();
    imagepng($image);
    $upload = 'data:image/png;base64,' . base64_encode((string)ob_get_clean());
    $photo = CubisHero::save(['upload'=>$upload] + $initial);
    heroAssert($initial === CubisHero::current(), 'Upload alone should not change live carousel');
    heroAssert(getimagesize("$dir/uploads/hero/{$photo['image']}.jpg")[2] === IMAGETYPE_JPEG, 'Photo not encoded');
    $custom = ['title'=>'Titlu nou', 'description'=>'', 'buttons'=>[['label'=>'Vezi', 'url'=>'https://cubisshop.ro/magazin?category=abc']]];
    $five = array_fill(0, 5, $photo + ['copy'=>null]);
    $five[1]['copy'] = $custom;
    $result = CubisHero::save(['slides'=>$five] + $initial);
    heroAssert(count($result['slides']) === 5 && $result['slides'][0]['copy'] === null && $result['slides'][1]['copy']['buttons'][0]['url'] === '/magazin?category=abc', 'Common and override');
    heroReject($initial);
    foreach ([0, -1, 1.55, '5', 3601] as $bad) heroReject(['interval'=>$bad] + $result);
    $result = CubisHero::save(['interval'=>3.4] + $result);
    heroAssert($result['interval'] === 3.4, 'Decimal seconds lost');
    heroReject(['autoplay'=>'yes'] + $result);
    $timed = CubisHero::save(['autoplay'=>true, 'interval'=>5] + $result);
    heroAssert($timed['autoplay'] && $timed['interval'] === 5, 'Timing lost');
    $result = CubisHero::save(['autoplay'=>false, 'interval'=>7] + $timed);
    heroAssert(!$result['autoplay'], 'Manual mode lost');
    $defaults = $initial['effects'];
    foreach ([null, [], 'fixed', ['scroll'=>'float'] + $defaults, ['enter'=>'fade'] + $defaults,
        ['duration'=>0] + $defaults, ['duration'=>31] + $defaults, ['intensity'=>0] + $defaults,
        ['intensity'=>101] + $defaults, ['intensity'=>'40'] + $defaults, ['duration'=>1.5] + $defaults] as $bad) {
        heroReject(['effects'=>$bad] + $result);
    }
    foreach ([['scroll'=>'parallax','intensity'=>100,'enter'=>'zoom-out','duration'=>30],
              ['scroll'=>'fixed','intensity'=>1,'enter'=>'zoom-in','duration'=>1]] as $effects) {
        $result = CubisHero::save(['effects'=>$effects] + $result);
        unset($result['effects']);
        $result = CubisHero::save($result);
        heroAssert($result['effects'] === $effects, 'Older editor lost effects');
    }
    $result = CubisHero::save(['effects'=>$defaults] + $result);
    $original = ['image'=>'original','copy'=>null,'mobileLayout'=>'overlay'];
    $layout = ['mobileLayout'=>'above'] + $five[1];
    foreach ([null, ['type'=>'untrusted','durationMs'=>500], ['type'=>'slide','durationMs'=>0],
        ['type'=>'fade','durationMs'=>111], ['type'=>'zoom','durationMs'=>3050]] as $bad) {
        heroReject(['transition'=>$bad] + $result);
    }
    heroReject(['slides'=>[$original,$original]]+$result);
    heroReject(['slides'=>[['mobileLayout'=>'bad']+$original]]+$result);
    $styled = ['title'=>'  A💙ă ', 'description'=>'Salut', 'styles'=>[
        'title'=>[['start'=>3,'end'=>5,'color'=>'#FF0011','size'=>125]],
        'description'=>[['start'=>0,'end'=>2,'size'=>90]]]]+$common;
    foreach ([['start'=>3,'end'=>4,'size'=>100],['start'=>2,'end'=>6,'color'=>'red'],['start'=>2,'end'=>9,'size'=>120],
        ['start'=>2,'end'=>6,'size'=>201]] as $invalidRange) {
        heroReject(['common'=>['styles'=>['title'=>[$invalidRange]]]+$styled]+$result);
    }
    foreach (['none','fade','slide','vertical','wipe','zoom'] as $type) {
        $transition = ['type'=>$type,'durationMs'=>1250];
        $result = CubisHero::save(['transition'=>$transition,'slides'=>[$original,$layout],'common'=>$styled]+$result);
        heroAssert($result['transition']===$transition && $result['slides'][0]===$original && $result['slides'][1]['mobileLayout']==='above','Layout lost');
        heroAssert($result['common']['styles']['title'][0]['start']===1 && $result['common']['styles']['title'][0]['end']===3,'Style offsets lost');
        $old = $result;
        unset($old['transition']);
        $result = CubisHero::save($old);
        heroAssert($result['transition']===$transition,'Old editor reset transition');
    }
    foreach (['https://example.org/catalog?q=1','mailto:office@example.org','tel:0764198917','tel:+40764198917','https://wa.me/40764198917'] as $url) {
        $result = CubisHero::save(['common'=>['buttons'=>[['label'=>'Contact','url'=>$url,'icon'=>'whatsapp-brand']]]+$common]+$result);
        heroAssert($result['common']['buttons'][0]['url']===$url,'Destination lost');
    }
    $result = CubisHero::save(['common'=>$common,'transition'=>$initial['transition'],'slides'=>$five]+$result);
    $start = ['label'=>'Sună','url'=>'tel:0764198917','icon'=>'phone','iconPosition'=>'start'];
    $end = ['label'=>'Vezi','url'=>'/magazin','icon'=>'arrow-right','iconPosition'=>'end'];
    $both = $result;
    $both['common']['buttons'] = [$start,$end];
    $both['slides'][1]['copy']['buttons'] = [$end,$start];
    $result = CubisHero::save($both);
    $read = CubisHero::current();
    heroAssert($read['common']['buttons'] === [$start,$end], 'Individual icon positions lost');
    heroAssert($read['slides'][1]['copy']['buttons'] === [$end,$start], 'Slide override lost');
    foreach (['left', 'top', '', null, 1, []] as $position) {
        $invalid = $result;
        $invalid['common']['buttons'][1]['iconPosition'] = $position;
        heroReject($invalid);
    }
    $result = CubisHero::save(['common'=>$common,'slides'=>$five]+$result);
    $icons = $result;
    $icons['common']['buttons'][0]['icon'] = 'shopping-cart';
    $icons['slides'][1]['copy']['buttons'][0]['icon'] = 'none';
    $result = CubisHero::save($icons);
    heroAssert(CubisHero::current()['common']['buttons'][0]['icon'] === 'shopping-cart', 'Icon missing');
    heroAssert($result['slides'][1]['copy']['buttons'][0]['icon'] === 'none', 'Icon override lost');
    foreach (['<svg>', '', null, ['x'], str_repeat('a', 49)] as $bad) {
        $invalid = $result;
        $invalid['common']['buttons'][0]['icon'] = $bad;
        heroReject($invalid);
    }
    heroReject(['slides'=>array_merge($five, [$photo])] + $result);
    heroReject(['slides'=>[['image'=>'../test']]] + $result);
    heroReject(['upload'=>'data:image/png;base64,' . base64_encode('not PNG')] + $result);
    foreach (['javascript:void(0)', '//example.test', '/\\example.test', 'https://user@example.com/', '', "/\n/evil",
        'mailto:evil','mailto:test@example.org%0d%0abcc:test@example.org','tel:1234','https://wa.me/x','data:text/html,test'] as $bad) {
        $invalid = $common;
        $invalid['buttons'][0]['url'] = $bad;
        heroReject(['common'=>$invalid] + $result);
    }
    heroReject(['common'=>['title'=>''] + $common] + $result);
    heroReject(['common'=>['buttons'=>array_fill(0,3,$common['buttons'][0])] + $common] + $result);
    $result['common']['title'] = 'Alt titlu';
    $changed = CubisHero::save($result);
    heroAssert($changed['slides'][1]['copy']['title'] === 'Titlu nou', 'Override lost');
    $final = CubisHero::save(['slides'=>[], 'common'=>$common] + $changed);
    heroAssert($final === $initial, 'Reset failed');
    echo "Hero API tests passed\n";
} finally {
    $items = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($items as $item) $item->isDir() ? rmdir($item->getPathname()) : unlink($item->getPathname());
    rmdir($dir);
}
