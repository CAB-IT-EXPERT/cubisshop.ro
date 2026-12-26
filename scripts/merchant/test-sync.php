<?php
declare(strict_types=1);

namespace Cubis\Merchant;

require_once __DIR__ . '/merchant-api.php';

function check(bool $ok, string $test): void {
    if (!$ok) throw new \LogicException($test);
    echo "PASS $test\n";
}
$id = 'p-1002';
$row = ['id'=>$id, 'url'=>'https://cubisshop.ro/magazin/produs/camera/',
    'image'=>'https://cubisshop.ro/imagini-produse/camera.jpg',
    'name'=>'Cameră', 'description'=>'Cameră pentru sport', 'brand'=>'Cubis', 'category'=>'Sport',
    'available'=>true, 'price'=>'199.99', 'currency'=>'RON',
    'delivery'=>['service'=>'FAN Courier','cost'=>'25.00','threshold'=>'399.99','min'=>1,'max'=>2]];
$now = 1800000000;
$journal = $calls = $checkpoints = [];
$failure = null;
$api = static function(string $verb, string $path, ?array $payload=null) use (&$calls, &$failure): array {
    if ($verb==='GET' && $path==='/datasources/v1/'.SOURCE) {
        return ['input'=>'API','name'=>SOURCE,'primaryProductDataSource'=>[]];
    }
    $calls[] = [$verb,$path,$payload];
    if ($failure) throw $failure;
    if ($verb==='POST') return ['offerId'=>$payload['offerId'] ?? null];
    return [];
};
$persist = static function(array $j) use (&$checkpoints): void { $checkpoints[]=$j; };
$tick = static function (array $offers) use (&$journal, &$now, $api, $persist) {
    return sync(changes($offers,$journal,$now),$journal,$api,$persist,$now);
};
$target = static function() use (&$row,$id) {return [$id=>input($row)];};
$actual = $tick($target());
[$verb,$path,$data] = $calls[0];
$attr = $data['productAttributes'];
check($actual['upserts']===1 && $path==='/products/v1/'.ACCOUNT.'/productInputs:insert?dataSource='.SOURCE
    && $verb==='POST' && $data['contentLanguage']==='ro' && $data['feedLabel']==='RO' && $data['offerId']===$id,'create in the correct primary API source');
check($attr['price']===['amountMicros'=>'199990000','currencyCode'=>'RON'] &&
    $attr['shipping'][0]['price']['amountMicros']==='25000000' &&
    $attr['freeShippingThreshold'][0]['priceThreshold']['amountMicros']==='399990000','RON, delivery and free threshold');
check($tick($target())['pending']===0 && count($calls)===1,'no repeat of unchanged products');
$row['name']='Cameră nouă';
$row['price']='129.50';
check($tick($target())['upserts']===1 && $calls[1][2]['productAttributes']['title']===$row['name']
    && $calls[1][2]['productAttributes']['price']['amountMicros']==='129500000','edit product without changing offer ID');
$row['available']=false;
check($tick($target())['upserts']===1 && $calls[2][2]['productAttributes']['availability']==='OUT_OF_STOCK','zero stock remains listed');
check($tick([])['removals']===1 && $calls[3]===['DELETE','/products/v1/'.ACCOUNT.'/productInputs/ro~RO~'.$id.'?dataSource='.SOURCE,null], 'archive removes only our managed item');
check($tick([])['pending']===0 && $tick($target())['upserts']===1,'no repeat erase, restoring republishes');
$failure=new Failure('UNAVAILABLE',503);
check($tick([])['pending']===1 && isset($journal[$id]['pending']),'failed delete remains pending');
$attempt=count($calls);
check($tick([])['pending']===1 && $attempt===count($calls),'do not keep retrying while waiting');
$now+=60;
$failure=new Failure('NOT_FOUND',404);
check($tick([])['removals']===1 && !$journal,'already-deleted item treated as success');
$failure=new Failure('connection_error',0);
check($tick($target())['pending']===1,'ambiguous insertion is recorded');
$failure=null;
check($tick([])['removals']===1,'deletion after ambiguous insertion reconciles');
$tick($target());
$now+=REFRESH+1;
check($tick($target())['upserts']===1,'renew long-lived products before expiration');
$wrong = static fn()=>['name'=>SOURCE, 'input'=>'FILE','primaryProductDataSource'=>[]];
try {
    sync(changes([],$journal,$now),$journal,$wrong,$persist,$now);
    throw new \LogicException('unexpected source');
} catch (Failure $e) {
    check($e->getMessage()==='wrong_source' && !empty($journal[$id]['sent']), 'incorrect data source cannot receive updates');
}
check($tick([])['removals']===1 && empty($journal),'permanent delete reconciles');

$processed = input($row) + ['dataSource'=>SOURCE, 'productStatus'=>[
    'destinationStatuses'=>[['reportingContext'=>'FREE_LISTINGS','pendingCountries'=>['RO']]]]];
$reader = static function(string $verb,string $path) use (&$processed,$api) {
    if ($verb!=='GET') throw new \LogicException('unexpected write during audit');
    if (str_starts_with($path,'/datasources/')) return $api($verb,$path);
    if ($path==='/products/v1/'.ACCOUNT.'/products?pageSize=1000') return ['nextPageToken'=>'p+2'];
    if (!str_ends_with($path,'&pageToken=p%2B2')) throw new \LogicException('pagination');
    return ['products'=>[$processed]];
};
$review=audit($reader,$target());
check($review['matched']===1 && $review['free_listings']['pending']===1,'paginated read-back, distinguish matching data and pending review');
$processed['dataSource']=ACCOUNT.'/dataSources/other';
check(audit($reader,$target())['other_source']===1,'detect an XML source still in control');
$processed['dataSource']=SOURCE;
$processed['productAttributes']['price']['amountMicros']='120000000';
$processed['productAttributes']['availability']='IN_STOCK';
$review=audit($reader,$target());
check($review['matched']===0 && $review['differences']===['availability'=>1,'amountMicros'=>1], 'report differences between store and Google');
check(audit($reader,[])['unexpected']===1,'read-back cannot remove a remote-only offer');

$row['category_labels'] = ['Foto & video','Camere','Insta360','X5'];
$row['product_types'] = ['Foto & video > Camere > Insta360 > X5','Sport'];
check($tick($target())['upserts']===1 && $tick($target())['upserts']===0, 'send hierarchy once');
$processed = input($row) + ['dataSource'=>SOURCE];
$attr = $processed['productAttributes'];
check($attr['productTypes']===$row['product_types'] && $attr['customLabel0']==='Foto & video'
    && $attr['customLabel3']==='X5' && !isset($attr['customLabel4']), 'primary Ads levels and alternative product types');
$review = audit($reader,$target());
check($review['matched']===1 && $review['by_root']===['Foto & video'=>1] && $review['by_depth']===[4=>1]
    && $review['with_product_type']===1, 'read processed Google groups');
$row['category_labels'] = ['Camere','Insta360','X5'];
$row['product_types'] = ['Camere > Insta360 > X5'];
check($tick($target())['upserts']===1 && $tick($target())['upserts']===0, 'move or rename parent refreshes child without changing product id');
$review = audit($reader,$target());
check($review['matched']===0 && isset($review['differences']['productTypes'], $review['differences']['customLabel3']),
    'detect an obsolete product type and removed levels in read-back');
$row['product_types'] = $row['category_labels'] = [];
$cleared = input($row)['productAttributes'];
check(!isset($cleared['productTypes']) && !isset($cleared['customLabel0']) && $tick($target())['upserts']===1,
    'remove stale category grouping while keeping the offer');
