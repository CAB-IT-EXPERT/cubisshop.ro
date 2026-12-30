<?php
declare(strict_types=1);

if (!defined('CUBIS_MCP_URL')) { http_response_code(404); exit; }

// OAuth state lives outside the document root. Neither CRM keys nor bearer tokens
// are written verbatim. Each resource request still goes through automationAuthorize.
function mcpJson(array $body, int $status=200): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($body,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function mcpFail(string $message='invalid_request', int $status=400): never {
    mcpJson(['error'=>$message],$status);
}
function mcpRoute(string $key): string {
    return CUBIS_MCP_URL.'?route='.$key;
}
function mcpB64(string $bytes): string {
    return rtrim(strtr(base64_encode($bytes),'+/','-_'),'=');
}
function mcpString(array $input,string $field): string {
    return is_string($input[$field]??null) ? $input[$field] : '';
}
function mcpFolder(): string {
    static $path=null;
    if ($path!==null) return $path;
    $dir=dirname(__DIR__,2).'/.cubis-mcp-v1';
    if (!is_dir($dir) && !@mkdir($dir,0700) && !is_dir($dir)) throw new RuntimeException('MCP storage unavailable');
    $real=realpath($dir);
    $root=realpath($_SERVER['DOCUMENT_ROOT'] ?: dirname(__DIR__));
    if (!$real || !$root || str_starts_with($real.DIRECTORY_SEPARATOR,$root.DIRECTORY_SEPARATOR)) throw new RuntimeException('MCP storage location');
    $path=$real;
    if (random_int(1,60)===1) {
        foreach (new DirectoryIterator($real) as $entry) {
            if (!$entry->isFile() || !preg_match('/^[a-f0-9]{64}\.json$/D',$entry->getFilename())) continue;
            $file=$entry->getPathname();
            $meta=json_decode((string)@file_get_contents($file),true);
            if (isset($meta['until']) && $meta['until']<time()-60) @unlink($file);
        }
    }
    return $path;
}
function mcpFile(string $type,string $token): string {
    return mcpFolder().'/'.hash('sha256',$type.':'.$token).'.json';
}
function mcpIssue(string $type,array $data,int $ttl): string {
    $id='cm_'.$type.'_'.mcpB64(random_bytes(32));
    $file=mcpFile($type,$id);
    $bytes=json_encode(['until'=>time()+$ttl]+$data,JSON_THROW_ON_ERROR);
    if (file_put_contents($file,$bytes,LOCK_EX)!==strlen($bytes)) throw new RuntimeException('MCP storage');
    return $id;
}
function mcpState(string $type,string $id,bool $consume=false): ?array {
    if (!preg_match('/^cm_'.$type.'_[A-Za-z0-9_-]{43}$/D',$id)) return null;
    $path=mcpFile($type,$id);
    $f=@fopen($path,$consume?'r+':'r');
    if (!$f) return null;
    try {
        if (!flock($f,$consume?LOCK_EX:LOCK_SH)) return null;
        $item=json_decode((string)stream_get_contents($f),true);
        if ($consume && !ftruncate($f,0)) return null;
    } finally { fclose($f); }
    if ($consume) @unlink($path);
    return ($item['until']??0)>time() ? $item : null;
}
function mcpThrottle(): void {
    $file=mcpFile('limits',$_SERVER['REMOTE_ADDR']??'unknown');
    $handle=fopen($file,'c+');
    if (!$handle || !flock($handle,LOCK_EX)) mcpFail('temporarily_unavailable',503);
    $data=json_decode((string)stream_get_contents($handle),true);
    if (($data['until']??0)<=time()) $data=['until'=>time()+60,'count'=>0];
    $data['count']++;
    rewind($handle); ftruncate($handle,0); fwrite($handle,json_encode($data)); fclose($handle);
    if ($data['count']>45) mcpFail('temporarily_unavailable',429);
}
function mcpProvider(string $uri): string {
    if ($uri==='https://claude.ai/api/mcp/auth_callback') return 'Claude';
    if ($uri==='https://chatgpt.com/connector_platform_oauth_redirect' ||
        preg_match('~^https://chatgpt\.com/connector/oauth/[a-zA-Z0-9_-]+$~D',$uri)) return 'ChatGPT';
    if (preg_match('~^https://oauth-redirect(?:-sandbox|-test)?\.googleusercontent\.com/[ra]/[a-zA-Z0-9_.-]+$~D',$uri)) return 'Google';
    if (preg_match('~^http://(?:localhost|127\.0\.0\.1):([0-9]{4,5})/oauth/callback$~D',$uri,$m) &&
        (int)$m[1]>=1024 && (int)$m[1]<=65535) return 'Aplicație locală pe acest calculator';
    return '';
}
function mcpMetadata(string $route): never {
    header('Access-Control-Allow-Origin: *');
    if ($route==='resource') mcpJson(['resource'=>CUBIS_MCP_URL,'resource_name'=>'Cubis Shop',
        'authorization_servers'=>[CUBIS_MCP_ORIGIN],'scopes_supported'=>['cubis'],'bearer_methods_supported'=>['header']]);
    mcpJson(['issuer'=>CUBIS_MCP_ORIGIN,'authorization_endpoint'=>mcpRoute('authorize'),
        'token_endpoint'=>mcpRoute('token'),'registration_endpoint'=>mcpRoute('register'),
        'revocation_endpoint'=>mcpRoute('revoke'),'token_endpoint_auth_methods_supported'=>['none','client_secret_post','client_secret_basic'],
        'scopes_supported'=>['cubis'],'grant_types_supported'=>['authorization_code','refresh_token'],
        'response_types_supported'=>['code'],'authorization_response_iss_parameter_supported'=>true,
        'code_challenge_methods_supported'=>['S256']]);
}
function mcpRegister(): never {
    mcpThrottle();
    $body=json_decode((string)file_get_contents('php://input',false,null,0,32768),true);
    $urls=$body['redirect_uris']??null;
    if (!is_array($urls) || !array_is_list($urls) || !$urls || count($urls)>8) mcpFail('invalid_redirect_uri');
    foreach ($urls as $uri) {
        if (!is_string($uri) || strlen($uri)>512 || !mcpProvider($uri) || mcpProvider($uri)!==mcpProvider($urls[0])) mcpFail('invalid_redirect_uri');
    }
    $method=$body['token_endpoint_auth_method']??'none';
    if (!in_array($method,['none','client_secret_post','client_secret_basic'],true)) mcpFail('invalid_client_metadata');
    $secret=$method==='none' ? '' : mcpB64(random_bytes(32));
    $spec=['redirect_uris'=>$urls,'token_endpoint_auth_method'=>$method,'response_types'=>['code'],'grant_types'=>['authorization_code','refresh_token']];
    $id=mcpIssue('client',$spec+['secret'=>hash('sha256',$secret)],365*86400);
    if ($secret!=='') $spec+=['client_secret'=>$secret,'client_secret_expires_at'=>time()+365*86400];
    mcpJson(['client_id'=>$id,'client_id_issued_at'=>time()]+$spec,201);
}
function mcpValidResource(array $input): void {
    if (isset($input['resource']) && $input['resource']!==CUBIS_MCP_URL) mcpFail('invalid_target');
    if (isset($input['scope']) && !in_array($input['scope'],['','cubis'],true)) mcpFail('invalid_scope');
}
function mcpConsent(string $method): never {
    mcpThrottle();
    $id=mcpString($_GET,'client_id');
    $client=mcpState('client',$id);
    $uri=mcpString($_GET,'redirect_uri');
    $challenge=mcpString($_GET,'code_challenge');
    $state=mcpString($_GET,'state');
    mcpValidResource($_GET);
    if (!$client || !in_array($uri,$client['redirect_uris'],true) || !mcpProvider($uri)
        || mcpString($_GET,'response_type')!=='code' || strlen($state)>2048
        || mcpString($_GET,'code_challenge_method')!=='S256' || !preg_match('/^[A-Za-z0-9_-]{43}$/D',$challenge)) mcpFail();
    $cookie='cubis_oauth_'.substr(hash('sha256',$id.$challenge.$state),0,20);
    $settings=['expires'=>time()+600,'path'=>'/shop-api/mcp.php','secure'=>CUBIS_MCP_ORIGIN==='https://cubisshop.ro','httponly'=>true,'samesite'=>'Lax'];
    if ($method==='POST') {
        $csrf=mcpString($_COOKIE,$cookie);
        if (!$csrf || !hash_equals($csrf,mcpString($_POST,'csrf'))) mcpFail('invalid_request',403);
        setcookie($cookie,'',['expires'=>1]+$settings);
        $args=['iss'=>CUBIS_MCP_ORIGIN];
        if ($state!=='') $args['state']=$state;
        if (mcpString($_POST,'decision')==='approve') {
            $key=trim(mcpString($_POST,'key'));
            if (!preg_match('/^cubis_[0-9a-f]{64}$/D',$key)) mcpFail('Cheie incorectă. Revino și reia conectarea.',401);
            define('CUBIS_MCP_KEY_HASH',hash('sha256',$key));
            define('CUBIS_SHOP_LIBRARY_ONLY',true);
            require_once __DIR__.'/api.php';
            $config=shopConfig();
            automationAuthorize(shopDb($config),'describe',$config);
            $args['code']=mcpIssue('code',['client'=>$id,'uri'=>$uri,'challenge'=>$challenge,'hash'=>CUBIS_MCP_KEY_HASH],180);
        } else $args['error']='access_denied';
        header('Location: '.$uri.'?'.http_build_query($args,'','&',PHP_QUERY_RFC3986),true,303); exit;
    }
    $nonce=mcpB64(random_bytes(24));
    setcookie($cookie,$nonce,$settings);
    $provider=mcpProvider($uri);
    header('Content-Type: text/html; charset=utf-8');
    header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
    header('X-Frame-Options: DENY');
    ?>
<!doctype html><html lang="ro"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Conectare la Cubis Shop</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:linear-gradient(130deg,#f3faff,#e4f0ff);font:16px/1.5 system-ui;color:#203e61}
main{width:min(485px,94vw);padding:clamp(20px,5vw,36px);background:white;border:1px solid #d5e7ff;box-shadow:0 12px 50px #06316110;border-radius:22px}
header{color:#0364dc;font-weight:650}h1{font-size:26px;line-height:1.2;letter-spacing:-.7px;color:#0b2850}p{font-size:15px}label{font-weight:600;font-size:14px}
input,button{padding:13px;font:inherit;border:1px solid #bdcff1;border-radius:11px}input{width:100%;margin:6px 0 17px}
button{color:#0648a0;background:#fff;cursor:pointer;font-weight:600}button:first-child{color:#fff;background:#075dd5;border-color:#075dd5;flex:1}
footer{display:flex;gap:8px}small{display:block;color:#546c8a;margin-top:20px}</style>
<main><header>Cubis Shop &nbsp; / &nbsp; API și chei</header><h1>Conectează <?=htmlspecialchars($provider)?> la magazin</h1>
<p>Aplicația va putea folosi toate permisiunile cheii pe care o alegi. Verifică drepturile în CRM înainte să continui.</p>
<form method="post"><input type="hidden" name="csrf" value="<?=$nonce?>">
<label for="key">Cheie privată Cubis</label><input id="key" name="key" type="password" placeholder="cubis_…" autocomplete="off" required maxlength="70" pattern="cubis_[a-f0-9]{64}">
<footer><button name="decision" value="approve">Conectează</button><button name="decision" value="cancel" formnovalidate>Renunță</button></footer></form>
<small>Cheia rămâne la Cubis. Aplicația primește un token de acces. Poți opri accesul din API și chei, prin suspendarea sau revocarea cheii.</small></main></html>
<?php
    exit;
}
function mcpExchange(bool $revoke): never {
    $body=$_POST;
    $id=mcpString($body,'client_id');
    $secret=mcpString($body,'client_secret');
    $basic=isset($_SERVER['PHP_AUTH_USER']);
    if ($basic) {
        $id=urldecode($_SERVER['PHP_AUTH_USER']);
        $secret=urldecode($_SERVER['PHP_AUTH_PW']??'');
    } elseif (preg_match('/^Basic (.+)$/i',$_SERVER['HTTP_AUTHORIZATION']??$_SERVER['REDIRECT_HTTP_AUTHORIZATION']??'',$m)) {
        [$id,$secret]=array_map('urldecode',array_pad(explode(':',(string)base64_decode($m[1],true),2),2,''));
        $basic=true;
    }
    $client=mcpState('client',$id);
    if (!$client || !hash_equals($client['secret'],hash('sha256',$secret))
        || ($client['token_endpoint_auth_method']==='client_secret_basic')!==$basic) mcpFail('invalid_client',401);
    if ($revoke) {
        foreach (['refresh','access'] as $type) {
            $token=mcpString($body,'token');
            $item=mcpState($type,$token);
            if ($item && $item['client']===$id) {
                mcpState($type,$token,true);
                mcpState('grant',$item['grant'],true);
            }
        }
        mcpJson([]);
    }
    mcpValidResource($body);
    $kind=match(mcpString($body,'grant_type')) {'authorization_code'=>'code','refresh_token'=>'refresh',default=>''};
    if (!$kind) mcpFail('unsupported_grant_type');
    $key=mcpString($body,$kind==='code'?'code':'refresh_token');
    $item=mcpState($kind,$key);
    if (!$item || $id!==$item['client']) mcpFail('invalid_grant');
    if ($kind==='code') {
        $verifier=mcpString($body,'code_verifier');
        if (mcpString($body,'redirect_uri')!==$item['uri'] || !preg_match('/^[a-zA-Z0-9._~-]{43,128}$/D',$verifier)
            || !hash_equals($item['challenge'],mcpB64(hash('sha256',$verifier,true)))) mcpFail('invalid_grant');
    } elseif (!mcpState('grant',$item['grant'])) mcpFail('invalid_grant');
    if (!mcpState($kind,$key,true)) mcpFail('invalid_grant');
    $grant=$kind==='code'?mcpIssue('grant',['hash'=>$item['hash']],30*86400):$item['grant'];
    $binding=['client'=>$id,'grant'=>$grant];
    mcpJson(['access_token'=>mcpIssue('access',$binding,3600),'token_type'=>'Bearer','scope'=>'cubis','expires_in'=>3600,
        'refresh_token'=>mcpIssue('refresh',$binding,30*86400)]);
}
