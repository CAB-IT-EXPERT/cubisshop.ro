<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
require_once __DIR__ . '/../privacy-requests.php';
function uuidV4() { return bin2hex(random_bytes(16)); }
function customerRequestIpHash() { return hash('sha256','test'); }
function gtSmtpSend($config,$email,$subject,$html,$attachments=[]) {
    $GLOBALS['attachments'] = $attachments;
    $GLOBALS['recipient'] = $email;
    if (!empty($config['fail'])) throw new RuntimeException('Mock SMTP failure');
    $GLOBALS['mail'] = $html;
}
function checkPrivacy($ok) { if (!$ok) throw new RuntimeException('Privacy assertion failed'); }
function rejected($fn) {
    try { $fn(); } catch (InvalidArgumentException $e) { return; }
    throw new RuntimeException('Expected rejection');
}
$port = (int)getenv('CUBIS_TEST_DB_PORT');
if (!$port) exit("Set CUBIS_TEST_DB_PORT to a temporary MariaDB instance.\n");
$db = new PDO("mysql:host=127.0.0.1;port=$port;charset=utf8mb4",'root','',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$name = 'privacy_test_' . bin2hex(random_bytes(6));
$db->exec("CREATE DATABASE $name");
try {
    $db->exec("USE $name");
    privacySchema($db);
    $input = ['email'=>'test@example.org','kind'=>'erase'];
    $start = privacyStart($db, [], $input);
    checkPrivacy(str_contains($mail, '15 minute') && str_contains($mail, PRIVACY_TYPES['erase']));
    checkPrivacy(str_contains($mail, 'De confirmat') && !str_contains($mail, 'Finalizată'));
    preg_match('/[0-9]{8}/',$mail,$matches);
    checkPrivacy(!privacyInbox($db));
    rejected(fn()=>privacyConfirm($db,$start+['code'=>'00000000']));
    $confirm = $start+['code'=>$matches[0]];
    privacyConfirm($db,$confirm);
    rejected(fn()=>privacyConfirm($db,$confirm));
    checkPrivacy(privacyInbox($db)[0]['status']==='new');
    $finish = $start+['status'=>'resolved','reply'=>'<test>'];
    rejected(fn()=>privacyUpdate($db,[],$finish,'admin'));
    privacyUpdate($db,[],$start+['status'=>'working'],'admin');
    rejected(fn()=>privacyUpdate($db,['fail'=>true],$finish,'admin'));
    checkPrivacy(privacyInbox($db)[0]['status']==='working');
    privacyUpdate($db,[],$finish,'admin');
    checkPrivacy(privacyInbox($db)[0]['status']==='resolved' && str_contains($mail,'&lt;test&gt;'));
    checkPrivacy(str_contains($mail, 'Răspuns la') && !str_contains($mail, 'FIȘIER ATAȘAT'));
    rejected(fn()=>privacyUpdate($db,[],$finish,'admin'));
    // Exercise the same table definitions used by the shop, inside this disposable DB.
    $source = file_get_contents(__DIR__ . '/../api.php') . file_get_contents(__DIR__ . '/../newsletter.php');
    foreach (['shop_customers','shop_customer_addresses','shop_customer_sessions','shop_customer_password_resets',
        'shop_customer_coupons','shop_coupon_customer_usage','shop_orders','shop_order_items','shop_product_reviews',
        'shop_newsletter_subscribers','shop_newsletter_deliveries'] as $table) {
        if (!preg_match('/CREATE TABLE IF NOT EXISTS ' . $table . ' \\(.*?\\) ENGINE=InnoDB[^"]*/s', $source, $ddl))
            throw new RuntimeException("Schema missing: $table");
        $db->exec($ddl[0]);
    }
    $db->exec("INSERT INTO shop_customers(id,email,full_name,phone,password_hash) VALUES
        ('a','client@example.org','Client Demo','01234','secret-value'),('b','other@example.org','Unrelated','5555','other-secret')");
    $db->exec("INSERT INTO shop_customer_addresses(id,customer_id,recipient_name,phone,address,city,county) VALUES
        ('address','a','Demo','01234','Test','Cluj','Cluj')");
    $db->exec("INSERT INTO shop_newsletter_subscribers(id,email,email_normalized,status,unsubscribe_token,full_name)
        VALUES ('sub','client@example.org','client@example.org','subscribed','secret-newsletter','Demo')");
    $db->exec("INSERT INTO shop_orders(id,order_number,payment_method,customer_id,customer_name,customer_email,customer_phone,address,city,shipping_method_name,subtotal,total,admin_notes)
        VALUES ('o1','TEST1','cash','a','Demo','client@example.org','01234','Test','Cluj','Curier',90,90,'secret-note'),
        ('o2','TEST2','cash','b','Other','client@example.org','5555','Other','Cluj','Curier',40,40,'secret-note')");
    $db->exec("INSERT INTO shop_order_items(id,order_id,product_name,quantity,unit_price,line_total) VALUES('item','o1','Camera',1,90,90)");
    $db->exec("INSERT INTO shop_customer_sessions(id,customer_id,token_hash,expires_at) VALUES('session','a','secret-session',NOW())");
    $db->exec("INSERT INTO shop_customer_password_resets(id,customer_id,email,token_hash,request_ip_hash,expires_at)
        VALUES ('reset','a','client@example.org','secret-code','secret-ip',NOW())");
    foreach (['access','portable','correct','marketing','restrict','erase'] as $kind) {
        $base = ['id'=>$kind];
        $db->prepare("INSERT INTO shop_privacy_requests(id,email,kind,details,verified_at,status) VALUES (?,'client@example.org',?,'',NOW(),'new')")
            ->execute([$kind,$kind]);
        $preview = $base+['status'=>'preview'];
        rejected(fn()=>privacyUpdate($db,[],$preview,'admin'));
        privacyUpdate($db,[],$base+['status'=>'working'],'admin');
        $plan = privacyUpdate($db,[],$preview,'admin');
        checkPrivacy($plan['available']);
        $apply = ['id'=>$kind,'kind'=>$kind,'status'=>'execute','revision'=>$plan['revision'],'confirmed'=>true,'email'=>'wrong@example.org'];
        rejected(fn()=>privacyUpdate($db,[],['confirmed'=>false]+$apply,'admin'));
        rejected(fn()=>privacyUpdate($db,[],['kind'=>'invalid']+$apply,'admin'));
        rejected(fn()=>privacyUpdate($db,[],['revision'=>'stale']+$apply,'admin'));
        if ($kind === 'correct') {
            rejected(fn()=>privacyUpdate($db,[],['changes'=>['email'=>'wrong@example.org']]+$apply,'admin'));
            $apply['changes'] = ['full_name'=>'Nume corectat','city'=>'Brașov'];
        }
        rejected(fn()=>privacyUpdate($db,['fail'=>true],$apply,'admin'));
        checkPrivacy($db->query("SELECT status FROM shop_privacy_requests WHERE id='$kind'")->fetchColumn()==='working');
        checkPrivacy((int)$db->query("SELECT COUNT(*) FROM shop_customers")->fetchColumn()===2);
        $result = privacyUpdate($db,[],$apply,'admin');
        checkPrivacy($result['success'] && $recipient==='client@example.org');
        checkPrivacy(str_contains($mail, 'Finalizată') && str_contains($mail, htmlspecialchars($result['reply'])));
        checkPrivacy(str_contains($mail, 'FIȘIER ATAȘAT') === (bool)$attachments);
        if ($attachments) checkPrivacy(str_contains($mail, $attachments[0]['file_name']) && !str_contains($mail, 'Camera'));
        rejected(fn()=>privacyUpdate($db,[],$apply,'admin'));
        if (in_array($kind,['access','portable'],true)) {
            checkPrivacy(count($attachments)===1 && $attachments[0]['content']===$plan['file']);
            checkPrivacy(str_contains($plan['file'],'Camera') && !str_contains($plan['file'],'secret-') && !str_contains($plan['file'],'TEST2'));
            checkPrivacy(isset(json_decode($plan['file'], true)['solicitari']) === ($kind === 'access'));
        } else checkPrivacy(!$attachments);
        if ($kind==='correct') checkPrivacy($db->query("SELECT city FROM shop_customers WHERE id='a'")->fetchColumn()==='Brașov');
        if ($kind==='marketing') checkPrivacy($db->query("SELECT status FROM shop_newsletter_subscribers")->fetchColumn()==='unsubscribed');
        if ($kind==='restrict') checkPrivacy((int)$db->query("SELECT is_active FROM shop_customers WHERE id='a'")->fetchColumn()===0);
    }
    checkPrivacy($db->query("SELECT id FROM shop_customers")->fetchAll(PDO::FETCH_COLUMN)===['b']);
    foreach (['shop_customer_addresses','shop_customer_sessions','shop_customer_password_resets'] as $table)
        checkPrivacy((int)$db->query("SELECT COUNT(*) FROM $table")->fetchColumn()===0);
    checkPrivacy((int)$db->query('SELECT COUNT(*) FROM shop_orders')->fetchColumn()===2);
    checkPrivacy($db->query('SELECT full_name FROM shop_newsletter_subscribers')->fetchColumn()==='');
    echo "Privacy workflow OK\n";
} finally { $db->exec("DROP DATABASE $name"); }
