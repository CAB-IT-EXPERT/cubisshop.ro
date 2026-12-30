<?php
declare(strict_types=1);

// This module is used only by the authenticated CRM, never to authorize external requests.
// Keep the wrapping key outside both the SQL database and the public document tree.
function automationVaultKey(PDO $db, bool $initialize): string {
    $root = realpath($_SERVER['DOCUMENT_ROOT'] ?: dirname(__DIR__));
    $base = PHP_SAPI === 'cli' && getenv('CUBIS_TEST_DB_DIR')
        ? dirname((string)getenv('CUBIS_TEST_DB_DIR')) : dirname(__DIR__, 2);
    $dir = $base . DIRECTORY_SEPARATOR . '.cubis-automation-v1';
    if (!$root || !is_dir($base) || is_link($dir)
        || str_starts_with($dir . DIRECTORY_SEPARATOR, $root . DIRECTORY_SEPARATOR)
        || (!is_dir($dir) && (!$initialize || (!@mkdir($dir, 0700) && !is_dir($dir))))
        || realpath($dir) !== $dir) {
        throw new RuntimeException('Directorul privat al cheilor API nu este disponibil.');
    }
    $path = $dir . DIRECTORY_SEPARATOR . 'master.key';
    if (is_link($path)) throw new RuntimeException('Fișierul de criptare nu este valid.');
    $handle = @fopen($path, $initialize ? 'c+b' : 'rb');
    if (!$handle) throw new RuntimeException('Stocarea privată a cheilor API nu este disponibilă.');
    try {
        if (!flock($handle, $initialize ? LOCK_EX : LOCK_SH)) throw new RuntimeException('Blocare imposibilă pentru cheile API.');
        $master = stream_get_contents($handle, 33);
        if ($initialize && $master === '') {
            // Never replace a missing master while there are encrypted values to recover.
            if ($db->query('SELECT 1 FROM shop_automation_keys WHERE token_encrypted IS NOT NULL LIMIT 1')->fetchColumn()) {
                throw new RuntimeException('Restaurează copia de siguranță a fișierului de criptare.');
            }
            if (PHP_OS_FAMILY !== 'Windows' && !chmod($path, 0600)) throw new RuntimeException('Permisiuni invalide pentru cheile API.');
            $master = random_bytes(32);
            if (fwrite($handle, $master) !== 32 || !fflush($handle)) throw new RuntimeException('Scriere imposibilă pentru cheile API.');
        }
        if (!is_string($master) || strlen($master) !== 32) throw new RuntimeException('Fișierul de criptare nu este valid.');
        return $master;
    } finally {
        fclose($handle);
    }
}

function automationSealToken(PDO $db, string $owner, string $id, string $token): string {
    $nonce = random_bytes(12);
    $cipher = openssl_encrypt($token, 'aes-256-gcm', automationVaultKey($db, true), OPENSSL_RAW_DATA,
        $nonce, $tag, "cubis-api-v1|$owner|$id", 16);
    if ($cipher === false || strlen($tag) !== 16) throw new RuntimeException('Criptarea cheii a eșuat.');
    return "\x01" . $nonce . $tag . $cipher;
}

function automationUnsealToken(PDO $db, string $owner, array $row): string {
    $blob = (string)$row['token_encrypted'];
    if (strlen($blob) !== 99 || $blob[0] !== "\x01") throw new RuntimeException('Copia cheii este invalidă.');
    $token = openssl_decrypt(substr($blob, 29), 'aes-256-gcm', automationVaultKey($db, false), OPENSSL_RAW_DATA,
        substr($blob, 1, 12), substr($blob, 13, 16), "cubis-api-v1|$owner|{$row['id']}");
    if (!is_string($token) || !hash_equals($row['token_hash'], hash('sha256', $token))) {
        throw new RuntimeException('Verificarea copiei criptate a eșuat.');
    }
    return $token;
}
