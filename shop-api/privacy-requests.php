<?php
declare(strict_types=1);

const PRIVACY_TYPES = [
    'erase' => 'Ștergerea datelor și a contului',
    'access' => 'Acces și copie a datelor',
    'correct' => 'Rectificarea datelor',
    'marketing' => 'Retragerea acordului de marketing',
    'portable' => 'Portabilitatea datelor',
    'restrict' => 'Restricționare sau opoziție',
];

function privacySchema(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS shop_privacy_requests (
        id CHAR(36) PRIMARY KEY, email VARCHAR(254) NOT NULL, kind VARCHAR(20) NOT NULL,
        details VARCHAR(1000) NOT NULL, status VARCHAR(16) NOT NULL DEFAULT 'pending',
        code_hash VARCHAR(255), ip_hash CHAR(64), attempts TINYINT NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, verified_at DATETIME,
        handled_by VARCHAR(64), resolved_at DATETIME, reply TEXT,
        INDEX (email, created_at), INDEX (ip_hash, created_at), INDEX (status, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

function privacyStart(PDO $db, array $config, array $body): array {
    $email = strtolower(trim((string)($body['email'] ?? '')));
    $kind = (string)($body['kind'] ?? '');
    $details = trim((string)($body['details'] ?? ''));
    if (!isset(PRIVACY_TYPES[$kind]) || strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL)
        || mb_strlen($details) > 1000) throw new InvalidArgumentException('Verifică adresa și datele solicitării.');
    $db->exec("DELETE FROM shop_privacy_requests WHERE status='pending' AND created_at < NOW() - INTERVAL 1 DAY");
    $ip = customerRequestIpHash();
    $limit = $db->prepare("SELECT COUNT(*) FROM shop_privacy_requests WHERE created_at > NOW() - INTERVAL 30 MINUTE AND (email=? OR ip_hash=?)");
    $limit->execute([$email, $ip]);
    if ($limit->fetchColumn() >= 5) throw new InvalidArgumentException('Prea multe solicitări. Reîncearcă peste 30 de minute.');
    $id = uuidV4();
    $code = (string)random_int(10000000, 99999999);
    $db->prepare("INSERT INTO shop_privacy_requests (id,email,kind,details,code_hash,ip_hash) VALUES (?,?,?,?,?,?)")
        ->execute([$id, $email, $kind, $details, password_hash($code, PASSWORD_DEFAULT), $ip]);
    $type = PRIVACY_TYPES[$kind];
    try {
        gtSmtpSend($config, $email, 'Cubis Shop | Confirmă solicitarea GDPR',
            "<p>Solicitare GDPR – $type</p><p>Introdu codul <strong>$code</strong> pe site în următoarele 15 minute.</p><p>Dacă nu ai inițiat solicitarea, ignoră mesajul. Nu comunica acest cod altor persoane.</p>");
    } catch (Throwable $e) {
        throw new InvalidArgumentException('Codul nu a putut fi trimis. Reîncearcă sau folosește adresa din secțiunea Contact.');
    }
    return ['id' => $id];
}

function privacyConfirm(PDO $db, array $body): array {
    $id = (string)($body['id'] ?? '');
    $code = (string)($body['code'] ?? '');
    $eligible = "id=? AND status='pending' AND attempts<5 AND created_at > NOW() - INTERVAL 15 MINUTE";
    $stmt = $db->prepare("SELECT code_hash FROM shop_privacy_requests WHERE $eligible");
    $stmt->execute([$id]);
    $hash = $stmt->fetchColumn();
    if ($hash && password_verify($code, $hash)) {
        $confirm = $db->prepare("UPDATE shop_privacy_requests SET status='new', verified_at=NOW(), code_hash=NULL, ip_hash=NULL WHERE $eligible");
        $confirm->execute([$id]);
        if ($confirm->rowCount()) return ['success' => true];
    } elseif ($hash) {
        $db->prepare("UPDATE shop_privacy_requests SET attempts=attempts+1 WHERE $eligible")->execute([$id]);
    }
    throw new InvalidArgumentException('Cod incorect, folosit sau expirat. Verifică mesajul sau cere un cod nou.');
}

function privacyInbox(PDO $db): array {
    $rows = $db->query("SELECT id,email,kind,details,status,created_at,verified_at,resolved_at,reply FROM shop_privacy_requests
        WHERE verified_at IS NOT NULL ORDER BY status='resolved', created_at DESC")->fetchAll(PDO::FETCH_ASSOC);
    foreach ($rows as &$row) $row['label'] = PRIVACY_TYPES[$row['kind']];
    return $rows;
}

// The recipient and scope always come from a verified request, never from the admin form.
function privacyRows(PDO $db, string $sql, array $params): array {
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetchAll(PDO::FETCH_ASSOC);
}

function privacyExport(PDO $db, string $email, ?array $profile, ?array $subscription, bool $portable): string {
    $customerId = $profile['id'] ?? null;
    $addresses = $customerId ? privacyRows($db, "SELECT label, recipient_name, phone, address, city, county, postal_code, is_default
        FROM shop_customer_addresses WHERE customer_id=? ORDER BY id", [$customerId]) : [];
    if ($profile) {
        unset($profile['id']);
        if ($portable) unset($profile['is_active'], $profile['created_at']);
    }
    if ($subscription) unset($subscription['id']);
    // Never use a matching name or phone to link data. Skip orders tied to a different account.
    $orders = privacyRows($db, "SELECT id,order_number,created_at,status,payment_method,payment_status,total,currency
        FROM shop_orders WHERE customer_email=? AND BINARY LOWER(customer_email)=? AND (customer_id IS NULL OR customer_id=?)
        ORDER BY created_at,id", [$email,$email,$customerId]);
    $items = $reviews = [];
    foreach (array_chunk(array_column($orders, 'id'), 200) as $ids) {
        $marks = implode(',', array_fill(0, count($ids), '?'));
        foreach (privacyRows($db, "SELECT order_id,product_name,product_sku,quantity,unit_price,line_total
            FROM shop_order_items WHERE order_id IN ($marks) ORDER BY id", $ids) as $line) {
            $id = $line['order_id'];
            unset($line['order_id']);
            $items[$id][] = $line;
        }
        foreach (privacyRows($db, "SELECT order_id,rating,message,created_at FROM shop_product_reviews
            WHERE order_id IN ($marks) AND verified_purchase=1 ORDER BY id", $ids) as $review) {
            $id = $review['order_id'];
            unset($review['order_id']);
            $reviews[$id][] = $review;
        }
    }
    foreach ($orders as &$order) {
        $order['produse'] = $items[$order['id']] ?? [];
        $order['recenzii'] = $reviews[$order['id']] ?? [];
        unset($order['id']);
        if ($portable) unset($order['status'], $order['payment_status']);
    }
    unset($order);
    $data = ['email'=>$email, 'profil'=>$profile, 'adrese'=>$addresses, 'comenzi'=>$orders, 'newsletter'=>$subscription];
    if (!$portable) {
        $data['solicitari'] = privacyRows($db, "SELECT kind,details,created_at,verified_at,resolved_at,reply
            FROM shop_privacy_requests WHERE email=? AND BINARY email=? AND verified_at IS NOT NULL ORDER BY created_at,id", [$email,$email]);
    }
    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    if (strlen($json) > 4000000) throw new InvalidArgumentException('Fișierul este prea mare pentru e-mail. Folosește o metodă de transfer securizată.');
    return $json;
}

function privacyPlan(PDO $db, array $row, bool $lock): array {
    $email = $row['email'];
    $suffix = $lock ? ' FOR UPDATE' : '';
    $profile = privacyRows($db, "SELECT id,email,full_name,phone,customer_type,address,city,county,postal_code,
        company_name,company_cui,company_registration_number,company_address,is_active,created_at
        FROM shop_customers WHERE email=? AND BINARY LOWER(email)=?$suffix", [$email,$email])[0] ?? null;
    $sub = privacyRows($db, "SELECT id,status,full_name,phone,consent_at,unsubscribed_at,created_at
        FROM shop_newsletter_subscribers WHERE email_normalized=? AND BINARY email_normalized=?$suffix", [$email,$email])[0] ?? null;
    $kind = $row['kind'];
    $file = null;
    $fields = [];
    $available = true;
    $receipt = '';
    switch ($kind) {
        case 'access':
        case 'portable':
            $portable = $kind === 'portable';
            $file = privacyExport($db, $email, $profile, $sub, $portable);
            $title = $portable ? 'Trimite exportul JSON' : 'Trimite copia datelor';
            $scope = 'Verifică fișierul JSON înainte de trimitere. Va fi atașat doar la mesajul către adresa confirmată.';
            $receipt = $portable ? 'Am atașat exportul datelor în format JSON.' : 'Am atașat copia datelor din magazin în format JSON.';
            break;
        case 'correct':
            $title = 'Actualizează profilul';
            $scope = 'Modifică doar câmpurile cerute. Adresa de autentificare, comenzile și facturile rămân neschimbate.';
            $available = (bool)$profile;
            $editable = ['full_name'=>['Nume complet',180], 'phone'=>['Telefon',50], 'address'=>['Adresă',255],
                'city'=>['Localitate',120], 'county'=>['Județ',120], 'postal_code'=>['Cod poștal',30]];
            if (($profile['customer_type'] ?? '') === 'company') {
                $editable += ['company_name'=>['Firmă',180], 'company_address'=>['Sediu',255],
                    'company_cui'=>['CUI',60], 'company_registration_number'=>['Registrul comerțului',80]];
            }
            if ($profile) foreach ($editable as $key => [$label,$max]) {
                $fields[] = ['key'=>$key, 'label'=>$label, 'value'=>$profile[$key] ?? '', 'max'=>$max];
            }
            $receipt = 'Am actualizat datele solicitate în profilul contului.';
            break;
        case 'marketing':
            $title = 'Dezabonează de la newsletter';
            $scope = 'Oprește mesajele de marketing. E-mailurile despre comenzi rămân active.';
            $receipt = 'Adresa ta nu mai este abonată la newsletterul Cubis Shop.';
            $available = ($sub['status'] ?? '') === 'subscribed';
            break;
        case 'restrict':
            $title = 'Restricționează contul';
            $scope = 'Blochează autentificarea, închide sesiunile și oprește newsletterul. Păstrează datele contului și comenzile.';
            $receipt = 'Am restricționat accesul la cont și am oprit mesajele de marketing. Datele contului sunt păstrate.';
            $available = (bool)$profile;
            break;
        case 'erase':
            $title = 'Șterge datele contului';
            $scope = 'Elimină definitiv profilul, adresele salvate, sesiunile și asocierile de cupoane. Oprește newsletterul și elimină numele și telefonul din lista de abonați. Rămân comenzile, documentele fiscale, corespondența GDPR și adresa de dezabonare.';
            $receipt = 'Am eliminat datele de profil disponibile și am oprit marketingul. Comenzile, documentele fiscale, evidența cererii și adresa de dezabonare sunt păstrate.';
            $available = (bool)($profile || $sub);
            break;
        default: throw new InvalidArgumentException('Tip de cerere necunoscut.');
    }
    if (!$available) $scope = $kind === 'marketing' ? 'Nu există un abonament activ.' : 'Nu există un profil eligibil pentru această operațiune.';
    if (($profile && $profile['created_at'] > $row['verified_at']) || ($sub && $sub['created_at'] > $row['verified_at'])) {
        $available = false;
        $scope = 'Există date create după verificarea cererii. Cere o nouă verificare înainte de a continua.';
        $file = null;
        $fields = [];
    }
    $revision = hash('sha256', serialize([$row['id'],$kind,$email,$profile,$sub,$file]));
    return [compact('title','scope','receipt','available','fields','file','revision'), $profile['id'] ?? null, $sub['id'] ?? null];
}

function privacyApply(PDO $db, array $row, array $body, array $plan, ?string $customer, ?string $subscriber): array {
    if (!$plan['available'] || ($body['confirmed'] ?? null) !== true || ($body['kind'] ?? '') !== $row['kind'] ||
        !hash_equals($plan['revision'], (string)($body['revision'] ?? ''))) {
        throw new InvalidArgumentException('Verifică din nou datele și confirmă operațiunea.');
    }
    $kind = $row['kind'];
    if ($plan['file'] !== null) {
        return [['file_name'=> $kind === 'access' ? 'cubis-date-personale.json' : 'cubis-portabilitate.json',
            'content'=>$plan['file'], 'mime_type'=>'application/json']];
    }
    if ($kind === 'correct') {
        $changes = $body['changes'] ?? [];
        if (!is_array($changes) || !$changes || array_diff(array_keys($changes), array_column($plan['fields'],'key')))
            throw new InvalidArgumentException('Verifică modificările profilului.');
        $sets = $values = [];
        foreach ($plan['fields'] as $field) {
            $key = $field['key'];
            if (!array_key_exists($key, $changes)) continue;
            $value = is_string($changes[$key]) ? trim($changes[$key]) : '';
            if ($value === '' || mb_strlen($value) > $field['max'] || ($key === 'full_name' && mb_strlen($value) < 2)
                || ($key === 'phone' && !preg_match('/[0-9]/', $value))) throw new InvalidArgumentException('Verifică valoarea pentru ' . $field['label'] . '.');
            if ($value === $field['value']) continue;
            $sets[] = "$key=?";
            $values[] = $value;
        }
        if (!$sets) throw new InvalidArgumentException('Modifică cel puțin un câmp.');
        $values[] = $customer;
        $db->prepare('UPDATE shop_customers SET ' . implode(',', $sets) . ' WHERE id=?')->execute($values);
        return [];
    }
    if ($subscriber) {
        $db->prepare("UPDATE shop_newsletter_subscribers SET status='unsubscribed',unsubscribed_at=COALESCE(unsubscribed_at,NOW()),last_error=NULL WHERE id=?")
            ->execute([$subscriber]);
        if ($kind === 'erase') {
            $db->prepare("UPDATE shop_newsletter_subscribers SET full_name='',phone='',last_consent_order_id=NULL WHERE id=?")->execute([$subscriber]);
            $db->prepare('DELETE FROM shop_newsletter_deliveries WHERE subscriber_id=?')->execute([$subscriber]);
        }
    }
    if ($customer && in_array($kind, ['restrict','erase'], true)) {
        $db->prepare('DELETE FROM shop_customer_sessions WHERE customer_id=?')->execute([$customer]);
        $db->prepare('DELETE FROM shop_customer_password_resets WHERE customer_id=?')->execute([$customer]);
        if ($kind === 'restrict') {
            $db->prepare('UPDATE shop_customers SET is_active=0 WHERE id=?')->execute([$customer]);
        } else {
            foreach (['shop_customer_addresses','shop_customer_coupons','shop_coupon_customer_usage'] as $table)
                $db->prepare("DELETE FROM $table WHERE customer_id=?")->execute([$customer]);
            $db->prepare('DELETE FROM shop_customers WHERE id=?')->execute([$customer]);
        }
    }
    return [];
}

function privacyUpdate(PDO $db, array $config, array $body, string $actor): array {
    $id = (string)($body['id'] ?? '');
    $reply = trim((string)($body['reply'] ?? ''));
    if (($body['status'] ?? '') === 'working') {
        $stmt = $db->prepare("UPDATE shop_privacy_requests SET status='working',handled_by=? WHERE id=? AND status='new' AND verified_at IS NOT NULL");
        $stmt->execute([$actor,$id]);
        if (!$stmt->rowCount()) throw new InvalidArgumentException('Actualizează lista de solicitări.');
        return ['success' => true];
    }
    $command = $body['status'] ?? '';
    if (!in_array($command, ['preview','execute','resolved'],true) || ($command === 'resolved' && $reply === '') || mb_strlen($reply) > 2000)
        throw new InvalidArgumentException('Scrie un răspuns de maximum 2000 de caractere.');
    $db->beginTransaction();
    try {
        $stmt = $db->prepare("SELECT id,email,kind,verified_at FROM shop_privacy_requests WHERE id=? AND status='working' AND verified_at IS NOT NULL FOR UPDATE");
        $stmt->execute([$id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) throw new InvalidArgumentException('Solicitarea nu mai este în lucru. Actualizează lista.');
        $attachments = [];
        if ($command !== 'resolved') {
            [$plan,$customer,$subscriber] = privacyPlan($db, $row, $command === 'execute');
            if ($command === 'preview') {
                $db->commit();
                return $plan;
            }
            $attachments = privacyApply($db, $row, $body, $plan, $customer, $subscriber);
            $reply = trim($plan['receipt'] . "\n\n" . $reply);
        }
        $db->prepare("UPDATE shop_privacy_requests SET status='resolved',resolved_at=NOW(),handled_by=?,reply=? WHERE id=?")
            ->execute([$actor,$reply,$id]);
        $message = nl2br(htmlspecialchars($reply, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'));
        try {
            gtSmtpSend($config, $row['email'], 'Cubis Shop | Răspuns la solicitarea GDPR',
                '<h2>' . PRIVACY_TYPES[$row['kind']] . '</h2><p>' . $message . '</p><p>Echipa Cubis Shop</p>', $attachments);
        } catch (Throwable $e) {
            throw new InvalidArgumentException('E-mailul nu a putut fi trimis. Cererea rămâne în lucru.');
        }
        $db->commit();
        return ['success' => true, 'reply' => $reply];
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        throw $e;
    }
}
