<?php
declare(strict_types=1);

namespace Cubis\Merchant;

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

const ACCOUNT = 'accounts/5945015747';
const SOURCE = ACCOUNT . '/dataSources/10807604048';
const CONTACT = 'shopcubis@gmail.com';
const API = 'https://merchantapi.googleapis.com';
const OAUTH = 'https://oauth2.googleapis.com/token';
const REFRESH = 20 * 86400;

final class Failure extends \RuntimeException {}

// Convert the same two-decimal RON values used on the product page without float truncation.
function money(string $amount): array {
    if (!preg_match('/^\d{1,12}\.\d{2}$/D', $amount)) throw new Failure('invalid_amount');
    return ['amountMicros' => (string)((int)str_replace('.', '', $amount) * 10000), 'currencyCode' => 'RON'];
}

function input(array $item): array {
    if (!preg_match('/^[a-zA-Z0-9_-]{1,50}$/D', $item['id']) || $item['currency'] !== 'RON'
        || !str_starts_with($item['url'], 'https://cubisshop.ro/magazin/produs/') || $item['name'] === ''
        || !preg_match('~^https?://~i', $item['image'])) throw new Failure('invalid_catalog_item');
    $attrs = [
        'title' => mb_substr($item['name'], 0, 150),
        'description' => mb_substr($item['description'], 0, 5000),
        'link' => $item['url'], 'imageLink' => $item['image'],
        'availability' => $item['available'] ? 'IN_STOCK' : 'OUT_OF_STOCK',
        'price' => money($item['price']),
    ];
    if (!empty($item['brand'])) $attrs['brand'] = $item['brand'];
    if (!empty($item['gtin'])) $attrs['gtins'] = [$item['gtin']];
    // Older storefronts only supplied a leaf. An explicitly empty list on the
    // current storefront means no public path, so don't re-add a hidden leaf.
    $types = $item['product_types'] ?? (!empty($item['category']) ? [$item['category']] : []);
    if ($types) $attrs['productTypes'] = $types;
    foreach ($item['category_labels'] ?? [] as $level => $name) {
        $attrs['customLabel' . $level] = $name;
    }
    if ($d = $item['delivery'] ?? null) {
        $service = ['country' => 'RO', 'service' => $d['service'], 'price' => money($d['cost'])];
        if (isset($d['min'])) {
            $service += ['minHandlingTime'=>'0', 'maxHandlingTime'=>'0',
                'minTransitTime'=>(string)$d['min'], 'maxTransitTime'=>(string)$d['max']];
        }
        $attrs['shipping'] = [$service];
        if (isset($d['threshold'])) {
            $attrs['freeShippingThreshold'] = [['country'=>'RO','priceThreshold'=>money($d['threshold'])]];
        }
    }
    return ['offerId'=>$item['id'], 'contentLanguage'=>'ro', 'feedLabel'=>'RO', 'productAttributes'=>$attrs];
}

function encode(array $data): string {
    return json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
}

function request(string $method, string $url, array $headers, ?string $body = null): array {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => $headers, CURLOPT_CONNECTTIMEOUT => 4, CURLOPT_TIMEOUT => 12,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
    ]);
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    $response = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    if ($response === false) throw new Failure('connection_error', $code);
    $data = json_decode($response, true);
    // Keep OAuth credentials, raw messages, product payloads and server paths out of logs.
    if ($code < 200 || $code >= 300) {
        $reason = $data['error']['details'][0]['reason'] ?? $data['error']['status'] ?? '';
        if (!is_string($reason) || !preg_match('/^[A-Z_]{1,60}$/D', $reason)) $reason = 'request_rejected';
        throw new Failure($reason, $code);
    }
    if (!is_array($data)) throw new Failure('invalid_response', $code);
    return $data;
}

function base64url(string $s): string {
    return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
}

// OAuth 2.0 server-to-server grant. Do not follow a token endpoint supplied by an uploaded key.
function token(string $file): string {
    $key = json_decode(file_get_contents($file), true, 32, JSON_THROW_ON_ERROR);
    if (($key['type'] ?? '') !== 'service_account'
        || !str_ends_with($key['client_email'] ?? '', '.iam.gserviceaccount.com')
        || empty($key['private_key'])) throw new Failure('invalid_service_account');
    $now = time();
    // Locally generated keys are associated with the account by uploading the
    // public certificate to IAM. Only Google-generated JSON includes a key id.
    $header = ['alg'=>'RS256', 'typ'=>'JWT'];
    if (!empty($key['private_key_id'])) $header['kid'] = $key['private_key_id'];
    $jwt = base64url(encode($header)) . '.'
        . base64url(encode(['iss'=>$key['client_email'], 'scope'=>'https://www.googleapis.com/auth/content',
            'aud'=>OAUTH, 'iat'=>$now, 'exp'=>$now + 1800]));
    if (!openssl_sign($jwt, $signature, $key['private_key'], OPENSSL_ALGO_SHA256)) throw new Failure('signing_error');
    $res = request('POST', OAUTH, ['Content-Type: application/x-www-form-urlencoded'], http_build_query([
        'grant_type'=>'urn:ietf:params:oauth:grant-type:jwt-bearer',
        'assertion'=>$jwt . '.' . base64url($signature),
    ]));
    if (empty($res['access_token'])) throw new Failure('token_missing');
    return $res['access_token'];
}

function client(string $file): \Closure {
    $token = token($file);
    return static fn(string $method, string $path, ?array $payload = null): array =>
        request($method, API . $path, ['Authorization: Bearer ' . $token, 'Content-Type: application/json'],
            $payload !== null ? encode($payload) : null);
}

function register(callable $api): void {
    $api('POST', '/accounts/v1/' . ACCOUNT . '/developerRegistration:registerGcp', ['developerEmail'=>CONTACT]);
}

function verifySource(callable $api): void {
    $source = $api('GET', '/datasources/v1/' . SOURCE);
    if (($source['name'] ?? '') !== SOURCE || ($source['input'] ?? '') !== 'API' ||
        !isset($source['primaryProductDataSource'])) throw new Failure('wrong_source');
}

// Read the processed products, separately from our write journal. The API can
// accept an input before the item is visible or a previous source is replaced.
function audit(callable $api, array $offers): array {
    verifySource($api);
    $result = ['expected'=>count($offers),'on_source'=>0,'matched'=>0,'other_source'=>0,
        'unexpected'=>0,'differences'=>[],'issues'=>[],'free_listings'=>[],
        'with_product_type'=>0,'by_root'=>[], 'by_depth'=>[]];
    $seen = [];
    $token = '';
    do {
        $query = '?pageSize=1000' . ($token === '' ? '' : '&pageToken=' . rawurlencode($token));
        $page = $api('GET', '/products/v1/' . ACCOUNT . '/products' . $query);
        foreach ($page['products'] ?? [] as $product) {
            if (($product['contentLanguage'] ?? '') !== 'ro' || ($product['feedLabel'] ?? '') !== 'RO'
                || !empty($product['legacyLocal'])) continue;
            $id = $product['offerId'] ?? '';
            if (isset($seen[$id])) throw new Failure('duplicate_processed_id');
            $seen[$id] = true;
            if (($product['dataSource'] ?? '') !== SOURCE) {
                if (isset($offers[$id])) $result['other_source']++;
                continue;
            }
            $result['on_source']++;
            if (!isset($offers[$id])) { $result['unexpected']++; continue; }
            $attrs = $product['productAttributes'] ?? [];
            $expected = $offers[$id]['productAttributes'];
            $fields = ['title', 'link', 'imageLink', 'availability', 'productTypes'];
            if (!empty($attrs['productTypes'])) $result['with_product_type']++;
            $depth = 0;
            for ($i = 0; $i < 5; $i++) {
                $fields[] = 'customLabel' . $i;
                if (isset($attrs['customLabel' . $i])) $depth++;
            }
            $result['by_depth'][$depth] = 1 + ($result['by_depth'][$depth] ?? 0);
            if (isset($attrs['customLabel0'])) {
                $root = $attrs['customLabel0'];
                $result['by_root'][$root] = 1 + ($result['by_root'][$root] ?? 0);
            }
            foreach (['amountMicros','currencyCode'] as $name) {
                $fields[] = $name;
                $attrs[$name] = $attrs['price'][$name] ?? null;
                $expected[$name] = $expected['price'][$name];
            }
            $ok = true;
            foreach ($fields as $field) {
                if (($attrs[$field] ?? null) === ($expected[$field] ?? null)) continue;
                $ok = false;
                $result['differences'][$field] = 1 + ($result['differences'][$field] ?? 0);
            }
            if ($ok) $result['matched']++;
            $status = $product['productStatus'] ?? [];
            foreach ($status['itemLevelIssues'] ?? [] as $issue) {
                $code = $issue['code'] ?? 'unknown';
                $result['issues'][$code] = 1 + ($result['issues'][$code] ?? 0);
            }
            foreach ($status['destinationStatuses'] ?? [] as $dest) {
                if (($dest['reportingContext'] ?? '') !== 'FREE_LISTINGS') continue;
                foreach (['approved', 'pending', 'disapproved'] as $state) {
                    if (in_array('RO', $dest[$state . 'Countries'] ?? [], true)) {
                        $result['free_listings'][$state] = 1 + ($result['free_listings'][$state] ?? 0);
                    }
                }
            }
        }
        $token = $page['nextPageToken'] ?? '';
    } while ($token !== '');
    $result['missing'] = count(array_diff_key($offers,$seen));
    $result['status'] = $result['matched'] === count($offers) && !$result['unexpected'] ? 'matched' : 'different';
    return $result;
}

function send(callable $api, string $id, ?array $offer): void {
    $base = '/products/v1/' . ACCOUNT . '/productInputs';
    $source = '?dataSource=' . SOURCE;
    if ($offer !== null) {
        if ($offer['offerId'] !== $id) throw new Failure('id_mismatch');
        $saved = $api('POST', $base . ':insert' . $source, $offer);
        if (($saved['offerId'] ?? '') !== $id) throw new Failure('insert_not_confirmed');
        return;
    }
    try {
        $api('DELETE', $base . '/ro~RO~' . rawurlencode($id) . $source);
    } catch (Failure $e) {
        if ($e->getCode() !== 404 || $e->getMessage() !== 'NOT_FOUND') throw $e;
    }
}

// Compare a complete committed catalog snapshot to the journal. Out-of-stock is a
// normal update. An archive, deletion or a hidden parent makes the offer disappear.
function changes(array $offers, array $journal, int $now): array {
    $changes = [];
    foreach ($journal as $id=>$state) {
        if (isset($offers[$id])) continue;
        $changes[$id] = ['offer'=>null,'target'=>'remove'];
    }
    foreach ($offers as $id=>$offer) {
        $hash = hash('sha256', encode($offer));
        $state = $journal[$id] ?? [];
        if (($state['hash'] ?? '') === $hash && !isset($state['pending']) &&
            ($state['sent'] ?? 0) > $now - REFRESH) continue;
        $changes[$id] = ['offer'=>$offer,'target'=>$hash];
    }
    foreach ($changes as $id=>&$change) {
        $state = $journal[$id] ?? [];
        $change['wait'] = ($state['pending'] ?? null) === $change['target'] && ($state['retry'] ?? 0) > $now;
    }
    return $changes;
}

// Mark an operation pending before sending it: even a timeout after a successful
// insert must be reconciled if the product is removed before the next attempt.
function sync(array $changes, array &$journal, callable $api, callable $persist, int $now): array {
    $stats = ['upserts'=>0,'removals'=>0,'failed'=>0,'pending'=>count($changes)];
    if (!array_filter($changes, static fn($job)=>!$job['wait'])) return $stats;
    verifySource($api);
    $until = microtime(true) + 40;
    foreach ($changes as $id=>$job) {
        if ($job['wait']) continue;
        if ($stats['upserts'] + $stats['removals'] + $stats['failed'] >= 50 || microtime(true) >= $until) break;
        $old = $journal[$id] ?? [];
        $tries = ($old['pending'] ?? null) === $job['target'] ? ($old['tries'] ?? 0) + 1 : 1;
        $journal[$id] = ['pending'=>$job['target'],'tries'=>$tries,'retry'=>$now + min(3600, 60 * (2 ** min(6, $tries-1)))];
        $persist($journal);
        $stop = false;
        try {
            send($api, (string)$id, $job['offer']);
            if ($job['offer'] === null) {
                unset($journal[$id]);
                $stats['removals']++;
            } else {
                $journal[$id] = ['hash'=>$job['target'],'sent'=>$now];
                $stats['upserts']++;
            }
            $stats['pending']--;
        } catch (Failure $e) {
            $stats['failed']++;
            $stats['last_error'] = $journal[$id]['error'] = $e->getCode() . ':' . $e->getMessage();
            $stop = in_array($e->getCode(), [0,401,403,429], true) || $e->getCode() >= 500;
        }
        $persist($journal);
        if ($stop) break;
    }
    return $stats;
}
