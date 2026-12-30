<?php
declare(strict_types=1);

require_once __DIR__ . '/automation-data.php';

function automationCatalog(): array {
    static $catalog = null;
    if ($catalog !== null) return $catalog;
    $catalog = [];
    foreach (require __DIR__ . '/automation-catalog.php' as $group => $entries) {
        foreach ($entries as $id => [$method, $label, $sensitive]) {
            $catalog[$id] = compact('id', 'group', 'label', 'method', 'sensitive');
            if (isset(CUBIS_AUTOMATION_DATA[$id])) {
                $catalog[$id]['fields'] = explode(' ', CUBIS_AUTOMATION_DATA[$id][1]);
            }
        }
    }
    return $catalog;
}

function automationAvailable(array $config): array {
    $catalog = automationCatalog();
    if (empty($config['spv_enabled'])) {
        foreach ($catalog as $id=>$item) {
            if ($item['group'] === 'ANAF și SPV' && $id !== 'getSpvConnection') unset($catalog[$id]);
        }
    }
    if (!empty($config['smartbill_inventory_authority'])) {
        unset($catalog['adjustStock'], $catalog['createFifoOpeningBalance']);
    }
    return $catalog;
}

function automationValidateGrants(array $body, array $config): array {
    $catalog = automationAvailable($config);
    $grants = $body['grants'] ?? null;
    if (!is_array($grants) || !$grants || count($grants)>count($catalog)) {
        throw new InvalidArgumentException('Alege cel puțin o operație.');
    }
    $sensitive = false;
    foreach ($grants as $grant) {
        if (!is_string($grant) || !isset($catalog[$grant])) throw new InvalidArgumentException('Permisiune necunoscută.');
        $sensitive = $sensitive || $catalog[$grant]['sensitive'];
    }
    if ($sensitive && ($body['confirmed'] ?? null) !== true) throw new InvalidArgumentException('Confirmă drepturile sensibile selectate.');
    if (array_intersect(['publishProducts','manageProductImages'], $grants) && !array_intersect(['createProduct','updateProduct'], $grants)) {
        throw new InvalidArgumentException('Pentru fotografii sau publicare selectează și crearea sau editarea produselor.');
    }
    if (array_intersect(['orderPayments','orderReturns'], $grants) && !in_array('updateOrder', $grants, true)) {
        throw new InvalidArgumentException('Alege și modificarea comenzii.');
    }
    if (in_array('manageManagers',$grants,true) && !array_intersect(['createUser','updateUser','deleteUser'],$grants)) {
        throw new InvalidArgumentException('Alege și operațiile permise pentru conturile de utilizator.');
    }
    if (in_array('showProductCosts',$grants,true) && !array_intersect(['getProduct','getProductStats','listProducts','productManagerBootstrap','listProductOptions','createProduct','updateProduct'],$grants)) {
        throw new InvalidArgumentException('Alege și o operație pentru produse.');
    }
    return array_values(array_unique($grants));
}

function automationEvent(PDO $db, string $key, string $operation, int $status): int {
    $db->prepare('INSERT INTO shop_automation_events (key_id, operation, status, created_at) VALUES (?,?,?,UTC_TIMESTAMP())')
        ->execute([$key, $operation, $status]);
    return (int)$db->lastInsertId();
}

// Only an interactive CRM administrator can create or change their own keys.
function automationManageKeys(PDO $db, array $user, array $body, array $config=[]): array {
    if (defined('CUBIS_AUTOMATION_REQUEST') || ($user['role'] ?? '') !== 'admin') jsonResponse(['error'=>'Acces administrator necesar.'], 403);
    $owner = $user['id'];
    $intent = $body['intent'] ?? 'list';
    if ($intent === 'list') {
        $catalog = automationAvailable($config);
        $stmt = $db->prepare("SELECT id, name, token_hint, grants_json, revision, enabled, expires_at, last_used_at, created_at, revoked_at,
            token_encrypted IS NOT NULL AS has_copy,
            IF(expires_at IS NOT NULL AND expires_at <= UTC_TIMESTAMP(),1,0) expired
            FROM shop_automation_keys WHERE owner_id=? ORDER BY revoked_at IS NULL DESC, created_at DESC, id");
        $stmt->execute([$owner]);
        $keys = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($keys as &$key) {
            $grants = json_decode($key['grants_json'], true, 512, JSON_THROW_ON_ERROR);
            $key['grants'] = array_values(array_intersect($grants, array_keys($catalog)));
            $key['has_copy'] = (bool)$key['has_copy'];
            $key['revision'] = (int)$key['revision'];
            $key['enabled'] = (bool)$key['enabled'];
            $key['expired'] = (bool)$key['expired'];
            unset($key['grants_json']);
        }
        return ['keys'=>$keys, 'catalog'=>array_values($catalog)];
    }
    $id = (string)($body['id'] ?? '');
    if ($intent === 'history') {
        $stmt = $db->prepare('SELECT e.operation, e.status, e.created_at FROM shop_automation_events e
            JOIN shop_automation_keys k ON k.id=e.key_id WHERE e.key_id=? AND k.owner_id=? ORDER BY e.id DESC LIMIT 50');
        $stmt->execute([$id, $owner]);
        return ['events'=>$stmt->fetchAll(PDO::FETCH_ASSOC)];
    }
    if ($intent === 'copySecret' || $intent === 'saveSecret') {
        require_once __DIR__ . '/automation-vault.php';
        return automationPrivateCopy($db, $owner, $id, $intent, $body);
    }
    if (!in_array($intent, ['create','edit','pause','resume','revoke','rotate'], true)) {
        throw new InvalidArgumentException('Acțiune necunoscută pentru cheie.');
    }
    $values = [];
    $result = ['ok'=>true];
    $set = [];
    if ($intent === 'create' || $intent === 'edit') {
        $name = trim((string)($body['name'] ?? ''));
        if ($name === '' || mb_strlen($name)>90 || preg_match('/[\x00-\x1f]/', $name)) throw new InvalidArgumentException('Alege un nume de cel mult 90 de caractere.');
        $grants = automationValidateGrants($body, $config);
        $set[] = 'name=?';
        $values[] = $name;
        $set[] = 'grants_json=?';
        $values[] = json_encode($grants, JSON_THROW_ON_ERROR);
        $days = $body['days'] ?? ($intent === 'create' ? 90 : null);
        if ($days !== null) {
            if (!in_array($days, [0,1,7,30,90,365], true)) throw new InvalidArgumentException('Durată invalidă.');
            $set[] = $days === 0 ? 'expires_at=NULL' : "expires_at=DATE_ADD(UTC_TIMESTAMP(), INTERVAL $days DAY)";
        }
    }
    if ($intent === 'create' || $intent === 'rotate') {
        require_once __DIR__ . '/automation-vault.php';
        if ($intent === 'create') $id = uuidV4();
        $token = 'cubis_' . bin2hex(random_bytes(32));
        $set[] = 'token_hash=?';
        $values[] = hash('sha256', $token);
        $set[] = 'token_encrypted=?';
        $values[] = automationSealToken($db, $owner, $id, $token);
        $set[] = 'token_hint=?';
        $values[] = substr($token, 0, 12);
        $result['secret'] = $token;
        $result['has_copy'] = true;
    }
    if ($intent === 'revoke') $set[] = 'enabled=0, token_hash=NULL, token_encrypted=NULL, revoked_at=UTC_TIMESTAMP()';
    if ($intent === 'pause' || $intent === 'resume') $set[] = $intent === 'pause' ? 'enabled=0' : 'enabled=1';
    $db->beginTransaction();
    try {
        if ($intent === 'create') {
            $stmt = $db->prepare('INSERT INTO shop_automation_keys SET ' . implode(',', $set) . ', id=?, owner_id=?, created_at=UTC_TIMESTAMP()');
            $stmt->execute([...$values, $id, $owner]);
        } else {
            $stmt = $db->prepare('UPDATE shop_automation_keys SET ' . implode(',', $set) . ', revision=revision+1
                WHERE id=? AND owner_id=? AND revision=? AND revoked_at IS NULL');
            $stmt->execute([...$values, $id, $owner, (int)($body['revision'] ?? 0)]);
            if ($stmt->rowCount() !== 1) {
                $db->rollBack();
                jsonResponse(['error'=>'Cheia a fost schimbată sau revocată. Reîncarcă lista.'],409);
            }
        }
        automationEvent($db, $id, 'key.' . $intent, 200);
        $db->commit();
        return $result + ['id'=>$id];
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        throw $e;
    }
}

// Never include the private copy in list/history, or in a response to an automation.
function automationPrivateCopy(PDO $db, string $owner, string $id, string $intent, array $body): array {
    $db->beginTransaction();
    try {
        $stmt = $db->prepare('SELECT id, token_hash, token_encrypted FROM shop_automation_keys
            WHERE id=? AND owner_id=? AND revision=? AND enabled=1 AND revoked_at IS NULL
            AND (expires_at IS NULL OR expires_at>UTC_TIMESTAMP()) FOR UPDATE');
        $stmt->execute([$id, $owner, (int)($body['revision'] ?? 0)]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            $db->rollBack();
            jsonResponse(['error'=>'Cheia nu mai este activă sau a fost modificată. Reîncarcă lista.'],409);
        }
        if ($intent === 'saveSecret') {
            $token = is_string($body['secret'] ?? null) ? trim($body['secret']) : '';
            if ($row['token_encrypted'] !== null || !preg_match('/^cubis_[a-f0-9]{64}$/D', $token)
                || !hash_equals($row['token_hash'], hash('sha256', $token))) {
                throw new InvalidArgumentException('Cheia nu corespunde sau are deja o copie salvată. Verifică cheia și lista.');
            }
            $encrypted = automationSealToken($db, $owner, $row['id'], $token);
            $db->prepare('UPDATE shop_automation_keys SET token_encrypted=?, revision=revision+1 WHERE id=? AND owner_id=?')
                ->execute([$encrypted, $row['id'], $owner]);
            $result = ['ok'=>true];
        } else {
            if ($row['token_encrypted'] === null) throw new InvalidArgumentException('Această cheie nu are încă o copie salvată.');
            $result = ['secret'=>automationUnsealToken($db, $owner, $row)];
        }
        automationEvent($db, $row['id'], 'key.' . $intent, 200);
        $db->commit();
        return $result;
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        throw $e;
    }
}

function automationAuthorize(PDO $db, string $operation, array $config): array {
    $header = requestHeader('Authorization') ?: trim((string)($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? ''));
    if ($header === '' && function_exists('getallheaders')) {
        $headers = array_change_key_case(getallheaders() ?: [], CASE_LOWER);
        $header = trim((string)($headers['authorization'] ?? ''));
    }
    if (defined('CUBIS_MCP_KEY_HASH')) {
        // A server-side OAuth grant resolves to the same key fingerprint as REST.
        $hash = CUBIS_MCP_KEY_HASH;
    } elseif (preg_match('/^Bearer (cubis_[0-9a-f]{64})$/iD', $header, $match)) {
        $hash = hash('sha256', $match[1]);
    } else {
        jsonResponse(['error'=>'Folosește cheia în antetul Authorization, prin Bearer.'],401);
    }
    $stmt = $db->prepare("SELECT k.id AS key_id, k.grants_json, k.revision, u.id, u.username, u.display_name, u.role, u.platform_access, u.is_active
        FROM shop_automation_keys k INNER JOIN app_users u ON u.id=k.owner_id
        WHERE k.token_hash=? AND k.enabled=1 AND k.revoked_at IS NULL AND (k.expires_at IS NULL OR k.expires_at>UTC_TIMESTAMP())
        AND u.is_active=1 AND u.role='admin' LIMIT 1");
    $stmt->execute([$hash]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$user) jsonResponse(['error'=>'Cheie indisponibilă sau expirată.'],401);
    $key = $user['key_id'];
    $bucket = intdiv(time(), 60);
    $counter = $db->prepare("UPDATE shop_automation_keys SET
        minute_calls=IF(minute_bucket=?, minute_calls+1, 1), minute_bucket=?, last_used_at=UTC_TIMESTAMP()
        WHERE id=? AND revision=? AND (minute_bucket IS NULL OR minute_bucket<>? OR minute_calls<60)");
    $counter->execute([$bucket, $bucket, $key, $user['revision'], $bucket]);
    if ($counter->rowCount() !== 1) {
        header('Retry-After: ' . (60-time()%60));
        jsonResponse(['error'=>'Limita de 60 de cereri pe minut a fost atinsă sau cheia s-a schimbat.'],429);
    }
    $catalog = automationAvailable($config);
    $known = isset($catalog[$operation]) && $catalog[$operation]['method'] !== 'scope';
    $grants = json_decode($user['grants_json'], true, 512, JSON_THROW_ON_ERROR);
    $access = array_intersect_key($catalog, array_flip($grants));
    unset($user['grants_json'], $user['revision'], $user['key_id']);
    $allowed = $operation === 'describe' || ($known && isset($access[$operation]));
    $event = automationEvent($db, $key, $known || $operation === 'describe' ? $operation : 'unknown', $allowed ? 0 : 403);
    if (!$allowed) jsonResponse(['error'=>'Această cheie nu permite operația.'],403);
    register_shutdown_function(static function() use ($db, $event): void {
        try {
            if ($db->inTransaction()) $db->rollBack();
            $db->prepare('UPDATE shop_automation_events SET status=? WHERE id=?')->execute([http_response_code() ?: 200, $event]);
            if ($event % 500 === 0) $db->exec('DELETE FROM shop_automation_events WHERE created_at < UTC_TIMESTAMP() - INTERVAL 90 DAY LIMIT 1000');
        } catch (Throwable $error) { error_log('[Cubis] Jurnal API indisponibil.'); }
    });
    return [$user, $access];
}
