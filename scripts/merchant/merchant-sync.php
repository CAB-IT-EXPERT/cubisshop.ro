<?php
declare(strict_types=1);

namespace Cubis\Merchant;

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/merchant-api.php';
umask(0077);
ini_set('display_errors', '0');
ini_set('zend.exception_ignore_args', '1');

function saveJson(string $name, array $data): void {
    $file = __DIR__ . '/' . $name;
    $body = encode($data) . "\n";
    if (file_put_contents($file . '.tmp', $body, LOCK_EX) !== strlen($body)
        || !rename($file . '.tmp', $file)) throw new Failure('state_write_error');
}

function snapshot(): array {
    $root = dirname(__DIR__) . '/cubisshop.ro';
    if (!is_file($root . '/shop-api/api.php') || !is_file($root . '/cubis-discovery.php')) {
        throw new Failure('missing_public_catalog');
    }
    define('CUBIS_DISCOVERY_LIBRARY_ONLY', true);
    define('CUBIS_SHOP_LIBRARY_ONLY', true);
    require $root . '/shop-api/api.php';
    require $root . '/cubis-discovery.php';
    $config = \shopConfig();
    $db = \shopDb($config);
    // Finish the read transaction before any network I/O. Never treat a failed
    // or partial query as a list of products to withdraw.
    $db->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    $db->beginTransaction();
    try {
        $ids = array_keys(\catalogRepresentativeProductIds($db));
        $offers = [];
        foreach (\discoveryOffers($db, $config, $ids) as $item) {
            $id = $item['id'];
            if (isset($offers[$id])) throw new Failure('duplicate_offer');
            $offers[$id] = input($item);
        }
        $db->commit();
        return ['count'=>count($ids),'offers'=>$offers];
    } catch (\Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        throw $e;
    }
}

function run(string $mode): array {
    $key = __DIR__ . '/service-account.json';
    if ($mode === '--register') {
        register(client($key));
        return ['status'=>'registration_submitted'];
    }
    if ($mode === '--verify') {
        verifySource(client($key));
        return ['status'=>'api_verified'];
    }
    $catalog = snapshot();
    if ($mode === '--audit') return audit(client($key), $catalog['offers']);
    $state = __DIR__ . '/journal.json';
    $journal = [];
    if (is_file($state)) {
        $stored = json_decode(file_get_contents($state), true, 32, JSON_THROW_ON_ERROR);
        if (($stored['source'] ?? null) !== SOURCE || !is_array($stored['items'] ?? null)) throw new Failure('wrong_journal');
        $journal = $stored['items'];
    }
    $now = time();
    $changes = changes($catalog['offers'], $journal, $now);
    $counts = ['catalog'=>$catalog['count'], 'eligible'=>count($catalog['offers']),
        'synced'=>count($journal) - count(array_intersect_key($journal, $changes)), 'pending'=>count($changes)];
    if ($mode === '--dry-run') return ['status'=>'preview'] + $counts;
    if (!is_file($key)) return ['status'=>'awaiting_credentials'] + $counts;
    if (!is_file(__DIR__ . '/api.enabled')) return ['status'=>'awaiting_activation'] + $counts;
    if (!$changes) return ['status'=>'current'] + $counts;
    if (!array_filter($changes, static fn($job)=>!$job['wait'])) return ['status'=>'retry_scheduled'] + $counts;
    $save = static fn($items)=>saveJson('journal.json', ['source'=>SOURCE,'items'=>$items]);
    $result = sync($changes, $journal, client($key), $save, $now);
    $result['synced'] = count(array_filter($journal, static fn($row)=>isset($row['sent'])));
    return ['status'=>$result['pending'] ? 'pending' : 'current'] + $result + $counts;
}

$mode = $argv[1] ?? '';
if (!in_array($mode, ['--dry-run','--cron','--register','--verify','--audit'], true)) {
    fwrite(STDERR, "Use --dry-run, --verify, --register, --audit or --cron\n");
    exit(2);
}
$lock = fopen(__DIR__ . '/worker.lock', 'c');
if (!$lock) exit(3);
if (!flock($lock, LOCK_EX | LOCK_NB)) exit;
try {
    $report = run($mode);
} catch (\Throwable $error) {
    $report = ['status'=>'error','code'=>$error->getCode(),
        'reason'=>$error instanceof Failure ? $error->getMessage() : get_class($error),
        'at'=>basename($error->getFile()) . ':' . $error->getLine()];
}
$report += ['updated'=>gmdate('c'),'source'=>SOURCE];
saveJson(match ($mode) { '--cron'=>'status.json', '--audit'=>'audit.json', default=>'check.json' }, $report);
if ($mode !== '--cron') echo encode($report) . "\n";
exit($report['status'] === 'error' ? 1 : 0);
