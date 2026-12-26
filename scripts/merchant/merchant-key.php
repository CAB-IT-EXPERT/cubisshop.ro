<?php
declare(strict_types=1);

namespace Cubis\Merchant;

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
umask(0077);
ini_set('display_errors', '0');
ini_set('zend.exception_ignore_args','1');

// Run once in the private worker directory, never in the web root. Only the
// certificate goes to IAM. An existing credential is never overwritten.
function provision(): void {
    if (basename(__DIR__) !== '.cubisshop-merchant' ||
        (PHP_OS_FAMILY !== 'Windows' && (fileperms(__DIR__) & 0077) !== 0)) {
        throw new \RuntimeException('private_directory_required');
    }
    $lock = fopen(__DIR__.'/provision.lock','c');
    if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) return;
    $keyPath = __DIR__.'/service-account.json';
    $certPath = __DIR__.'/public-certificate.pem';
    if (file_exists($keyPath) || file_exists($certPath)) throw new \RuntimeException('already_provisioned');
    $cnf = tempnam(__DIR__, 'openssl-');
    try {
        $config = "[req]\ndistinguished_name=dn\n[dn]\nCN=unused\n[extensions]\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\n";
        if (file_put_contents($cnf,$config) !== strlen($config)) throw new \RuntimeException('config');
        $options = ['config'=>$cnf, 'private_key_bits'=>2048, 'private_key_type'=>OPENSSL_KEYTYPE_RSA,
            'digest_alg'=>'sha256', 'x509_extensions'=>'extensions'];
        $key = openssl_pkey_new($options);
        if (!$key) throw new \RuntimeException('key');
        $csr = openssl_csr_new(['commonName'=>'unused'], $key, $options);
        if (!$csr) throw new \RuntimeException('request');
        $cert = openssl_csr_sign($csr,null,$key,365,$options,random_int(1,2147483647));
        if (!$cert || !openssl_x509_check_private_key($cert,$key) ||
            !openssl_x509_export($cert,$public) || !openssl_pkey_export($key,$private,null,$options)) {
            throw new \RuntimeException('certificate');
        }
        $info = openssl_x509_parse($cert);
        if (($info['version'] ?? 0) !== 2 || $info['subject'] !== ['CN'=>'unused'] ||
            !str_starts_with($public,'-----BEGIN CERTIFICATE-----')) throw new \RuntimeException('invalid_certificate');
        $credentials = json_encode([
            'type'=>'service_account',
            'client_email'=>'catalog-sync@cubis-shop-merchant.iam.gserviceaccount.com',
            'private_key'=>$private, 'certificate'=>$public,
        ], JSON_THROW_ON_ERROR);
        foreach ([$keyPath=>$credentials, $certPath=>$public] as $path=>$data) {
            $tmp = tempnam(__DIR__,'setup-');
            if (!$tmp || file_put_contents($tmp,$data,LOCK_EX) !== strlen($data) || !rename($tmp,$path)) {
                if ($tmp && is_file($tmp)) unlink($tmp);
                throw new \RuntimeException('write');
            }
        }
        echo 'certificate_ready expires=',gmdate('Y-m-d', $info['validTo_time_t']),"\n";
    } finally {
        if (is_file($cnf)) unlink($cnf);
    }
}

if (($argv[1] ?? '') !== '--init') exit(2);
try {
    provision();
} catch (\Throwable $e) {
    fwrite(STDERR,$e instanceof \RuntimeException ? $e->getMessage()."\n" : "setup_failed\n");
    exit(1);
}
