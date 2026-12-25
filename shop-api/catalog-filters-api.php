<?php
declare(strict_types=1);

final class FilterRevisionConflict extends RuntimeException {}

final class CubisCatalogFilters
{
    public const MAX_REQUEST = 8388608;
    private const DIR = __DIR__ . '/uploads/catalog-filters';
    private const STANDARD = ['category', 'brand', 'manufacturer', 'price', 'availability'];
    private const TEXT = ['name', 'sku', 'description', 'model', 'manufacturer', 'brand', 'category', 'option'];

    private static function text(mixed $value, int $length = 60): string
    {
        if (!is_string($value) || trim($value) === '' || mb_strlen(trim($value)) > $length || preg_match('/[\x00-\x1f]/', $value)) {
            throw new InvalidArgumentException("Completează fiecare câmp cu cel mult $length de caractere.");
        }
        return trim($value);
    }

    private static function condition(mixed $row): array
    {
        $field = $row['field'] ?? null;
        $op = $row['op'] ?? null;
        if ($field === 'attribute') {
            $attribute = self::text($row['attribute'] ?? null, 160);
            $value = in_array($op, ['exists','missing'], true) ? '' : self::text($row['value'] ?? null, 1000);
            if (!in_array($op, ['exists','missing','equals','contains','starts','excludes'], true)
                && !(in_array($op, ['min','max','above','below'], true)
                && preg_match('~^[+-]?\d+(?:[.,]\d+)?\s*[\p{L}°%µΩ²³"/]*$~uD', $value))) {
                throw new InvalidArgumentException('Verifică valoarea specificației și unitatea de măsură.');
            }
            return compact('field', 'op', 'value', 'attribute');
        }
        $value = self::text($row['value'] ?? null, 120);
        $valid = match (true) {
            in_array($field, self::TEXT, true) => in_array($op, ['contains','equals','starts','excludes'], true),
            in_array($field, ['stock','sale'], true) => $op === 'equals' && in_array($value, ['yes','no'], true),
            in_array($field, ['price','rating'], true) => in_array($op, ['min','max','equals','above','below'], true)
                && preg_match('/^\d{1,10}([.,]\d{1,2})?$/D', $value)
                && ($field !== 'rating' || (float)str_replace(',', '.', $value) <= 5),
            default => false,
        };
        if (!$valid) throw new InvalidArgumentException('Câmpul, comparația sau valoarea regulii nu este validă.');
        return compact('field', 'op', 'value');
    }

    private static function visibility(mixed $data): array
    {
        $shop = $data['shop'] ?? null;
        $categories = $data['categories'] ?? null;
        $rules = $data['rules'] ?? null;
        if (!is_bool($shop) || !is_bool($categories) || !is_array($rules) || !array_is_list($rules) || count($rules) > 500) {
            throw new InvalidArgumentException('Verifică paginile de afișare ale filtrului.');
        }
        $result = ['shop'=>$shop, 'categories'=>$categories, 'rules'=>[]];
        $seen = [];
        foreach ($rules as $rule) {
            $id = $rule['id'] ?? null;
            $scope = $rule['scope'] ?? null;
            $show = $rule['show'] ?? null;
            if (!is_string($id) || !preg_match('/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/D', $id)
                || isset($seen[$id]) || !in_array($scope, ['page','tree','children'], true) || !is_bool($show)) {
                throw new InvalidArgumentException('Folosește o singură regulă de afișare pentru fiecare categorie.');
            }
            $seen[$id] = true;
            $result['rules'][] = compact('id', 'scope', 'show');
        }
        if (!$shop && !$categories && !in_array(true, array_column($result['rules'], 'show'), true)) {
            throw new InvalidArgumentException('Alege cel puțin o pagină pentru filtru sau dezactivează-l din listă.');
        }
        if (array_key_exists('criteria', $data)) {
            $criteria = $data['criteria'];
            $minimum = $criteria['minimum'] ?? null;
            $mode = $criteria['mode'] ?? null;
            $conditions = $criteria['conditions'] ?? null;
            if (!is_int($minimum) || $minimum < 1 || $minimum > 999999 || !in_array($mode, ['any','all'], true)
                || !is_array($conditions) || !array_is_list($conditions) || count($conditions) > 12) {
                throw new InvalidArgumentException('Verifică pragul de produse și condițiile de afișare.');
            }
            $conditions = array_map(self::condition(...), $conditions);
            $result['criteria'] = compact('minimum', 'mode', 'conditions');
        }
        return $result;
    }

    private static function group(mixed $items): array
    {
        if (!is_array($items) || !array_is_list($items) || count($items) > 40) {
            throw new InvalidArgumentException('Alege cel mult 40 de filtre pentru o categorie.');
        }
        $result = [];
        $names = [];
        foreach ($items as $item) {
            $id = $item['id'] ?? null;
            $enabled = $item['enabled'] ?? null;
            $label = self::text($item['label'] ?? null);
            $key = mb_strtolower($label);
            if (!is_string($id) || !is_bool($enabled) || isset($result[$id]) || isset($names[$key])) {
                throw new InvalidArgumentException('Fiecare filtru trebuie să aibă o denumire unică.');
            }
            $names[$key] = true;
            $result[$id] = compact('id', 'label', 'enabled');
            if (array_key_exists('valueScope', $item)) {
                if (!in_array($item['valueScope'], ['category','catalog'], true)) {
                    throw new InvalidArgumentException('Alege opțiunile din categorie sau din tot magazinul.');
                }
                // The original navigation filters are local by default. For every other
                // source an explicit scope also records its inclusion in Simplificare.
                if ($item['valueScope'] === 'catalog' || !in_array($id, ['category','brand','manufacturer'], true)) {
                    $result[$id]['valueScope'] = $item['valueScope'];
                }
            }
            if (array_key_exists('visibility', $item)) {
                $result[$id]['visibility'] = self::visibility($item['visibility']);
            }
            $icon = $item['icon'] ?? '';
            if ($icon !== '') {
                if (!is_string($icon) || !self::validIcon($icon)) throw new InvalidArgumentException('Iconița filtrului nu este validă.');
                $result[$id]['icon'] = $icon;
            }
            $automatic = array_key_exists('attribute', $item) || array_key_exists('allAttributes', $item);
            if (in_array($id, self::STANDARD, true)) {
                if ($automatic) throw new InvalidArgumentException('Un filtru standard nu își poate schimba sursa.');
                continue;
            }
            if (!preg_match('/^custom-[a-z0-9-]{1,48}$/D', $id)) throw new InvalidArgumentException('Identificator de filtru invalid.');
            if ($automatic) {
                if (array_key_exists('choices', $item) || (array_key_exists('attribute', $item) && array_key_exists('allAttributes', $item))) {
                    throw new InvalidArgumentException('Alege o singură sursă pentru filtru.');
                }
                if (array_key_exists('attribute', $item)) {
                    $result[$id]['attribute'] = self::text($item['attribute'], 160);
                    $separator = $item['separator'] ?? 'whole';
                    if (!in_array($separator, ['whole','comma','semicolon','slash','pipe'], true)) {
                        throw new InvalidArgumentException('Separator necunoscut.');
                    }
                    $result[$id]['separator'] = $separator;
                } else {
                    $excluded = $item['excluded'] ?? [];
                    if ($item['allAttributes'] !== true || !is_array($excluded) || !array_is_list($excluded)) {
                        throw new InvalidArgumentException('Verifică specificațiile excluse.');
                    }
                    $result[$id]['allAttributes'] = true;
                    $result[$id]['excluded'] = array_values(array_unique(array_map(static fn($v) => self::text($v,160), $excluded)));
                }
                continue;
            }
            $choices = $item['choices'] ?? null;
            if (!is_array($choices) || !array_is_list($choices)
                || !$choices || count($choices) > 60) {
                throw new InvalidArgumentException('Adaugă între 1 și 60 de opțiuni pentru fiecare filtru personalizat.');
            }
            $labels = [];
            foreach ($choices as $choice) {
                $label = self::text($choice['label'] ?? null);
                $key = mb_strtolower($label);
                $mode = $choice['mode'] ?? null;
                $conditions = $choice['conditions'] ?? null;
                if (isset($labels[$key]) || !in_array($mode, ['all','any'], true) || !is_array($conditions)
                    || !array_is_list($conditions) || !$conditions || count($conditions) > 12) {
                    throw new InvalidArgumentException('Fiecare opțiune trebuie să aibă un nume unic și între 1 și 12 condiții.');
                }
                $labels[$key] = true;
                $conditions = array_map(self::condition(...), $conditions);
                $result[$id]['choices'][] = compact('label', 'mode', 'conditions');
            }
        }
        if (array_diff(self::STANDARD, array_keys($result))) throw new InvalidArgumentException('Lipsesc filtre standard.');
        return array_values($result);
    }

    public static function validate(mixed $data): array
    {
        $global = self::group($data['global'] ?? null);
        $categories = $data['categories'] ?? null;
        if (!is_array($categories) || count($categories) > 500) throw new InvalidArgumentException('Lista de categorii nu este validă.');
        foreach ($categories as $id => $items) {
            if (!preg_match('/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/D', (string)$id)) throw new InvalidArgumentException('Categorie invalidă.');
            $categories[$id] = self::group($items);
        }
        return ['global' => $global, 'categories' => (object)$categories];
    }

    public static function read(string $dir = self::DIR): array
    {
        $path = $dir . '/current.json';
        $settings = is_file($path) ? self::validate(json_decode(file_get_contents($path), true, 16, JSON_THROW_ON_ERROR)) : null;
        return ['settings' => $settings, 'version' => hash('sha256', json_encode($settings, JSON_THROW_ON_ERROR))];
    }

    // Product data is read independently of the saved settings and their revision.
    public static function attributeNames(?array $settings, ?object $index = null): array
    {
        $names = [];
        foreach ([$settings['global'] ?? [], ...array_values((array)($settings['categories'] ?? []))] as $group) {
            foreach ($group as $row) {
                if (isset($row['attribute'])) $names[] = $row['attribute'];
                foreach ([$row['visibility']['criteria'] ?? [], ...($row['choices'] ?? [])] as $choice) {
                    foreach ($choice['conditions'] ?? [] as $condition) {
                        if ($condition['field'] === 'attribute') $names[] = $condition['attribute'];
                    }
                }
            }
        }
        foreach ($index ?? [] as $specs) {
            foreach ($specs as $spec) $names[] = $spec['label'];
        }
        return array_values(array_unique($names));
    }

    public static function needsAttributes(?array $settings): bool
    {
        if (!$settings) return false;
        foreach ([$settings['global'], ...array_values((array)$settings['categories'])] as $group) {
            if (array_column($group, 'allAttributes')) return true;
        }
        return (bool)self::attributeNames($settings);
    }

    public static function attributeIndex(iterable $products): object
    {
        $index = [];
        foreach ($products as $product) {
            $id = (string)($product['id'] ?? '');
            if ($id === '') continue;
            $specs = $product['specifications'] ?? json_decode((string)($product['specifications_json'] ?? ''), true);
            if (!is_array($specs)) continue;
            foreach ($specs as $spec) {
                $label = trim((string)($spec['label'] ?? $spec['name'] ?? ''));
                $value = trim((string)($spec['value'] ?? ''));
                if ($label !== '' && $value !== '') $index[$id][] = compact('label','value');
            }
        }
        return (object)$index;
    }

    public static function catalogAttributes(PDO $db): object
    {
        $ids = array_keys(catalogRepresentativeProductIds($db));
        $rows = static function () use ($db, $ids): Generator {
            foreach (array_chunk($ids, 500) as $batch) {
                $marks = implode(',', array_fill(0, count($batch), '?'));
                $stmt = $db->prepare("SELECT id, specifications_json FROM shop_products WHERE id IN ($marks)");
                $stmt->execute($batch);
                yield from $stmt;
            }
        };
        return self::attributeIndex($rows());
    }

    private static function validIcon(string $key): bool
    {
        return $key === 'none' || preg_match('/^(?:[a-z0-9-]+:[a-z0-9_-]+|upload-[a-f0-9]{32}\.(?:png|webp))$/D', $key) && strlen($key) <= 120;
    }

    private static function iconKeys(?array $settings): array
    {
        if (!$settings) return [];
        $keys = [];
        foreach ([$settings['global'], ...array_values((array)$settings['categories'])] as $group) {
            foreach ($group as $row) {
                if (isset($row['icon']) && $row['icon'] !== 'none') $keys[$row['icon']] = true;
            }
        }
        return array_keys($keys);
    }

    private static function extension(string $key): string
    {
        return str_starts_with($key, 'upload-') ? pathinfo($key, PATHINFO_EXTENSION) : 'svg';
    }

    private static function iconFile(string $dir, string $key): string
    {
        return $dir . '/' . hash('sha256', $key) . '.' . self::extension($key);
    }

    private static function mime(string $key): string
    {
        return self::extension($key) === 'svg' ? 'image/svg+xml' : 'image/' . self::extension($key);
    }

    // The sandboxed editor cannot load arbitrary URLs. The shop only requests the visible icons.
    public static function forEditor(array $state, string $dir = self::DIR): array
    {
        $icons = [];
        foreach (self::iconKeys($state['settings']) as $key) {
            $bytes = @file_get_contents(self::iconFile($dir, $key));
            if ($bytes !== false) $icons[$key] = 'data:' . self::mime($key) . ';base64,' . base64_encode($bytes);
        }
        return $state + ['icons'=>(object)$icons, 'supportsValueScope'=>true];
    }

    public static function serveIcon(mixed $key, string $dir = self::DIR): never
    {
        if (!is_string($key) || !self::validIcon($key) || !is_file($file = self::iconFile($dir, $key))) {
            http_response_code(404);
            exit;
        }
        header('Content-Type: ' . self::mime($key));
        header('X-Content-Type-Options: nosniff');
        header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox");
        header('Cache-Control: public, max-age=86400');
        readfile($file);
        exit;
    }

    private static function writeIcon(string $key, mixed $uploads, string $dir, array &$created): void
    {
        require_once __DIR__ . '/category-icons.php';
        if (self::extension($key) === 'svg') {
            // Never take SVG markup from a client.
            $bytes = categoryIconPage('', '', 1, $key)['items'][0]['svg'] ?? null;
            if (!$bytes) throw new InvalidArgumentException('Iconița nu există în bibliotecă.');
        } else {
            $upload = $uploads[$key] ?? null;
            if (!is_string($upload)) throw new InvalidArgumentException('Încarcă din nou iconița filtrului.');
            [$extension, $bytes] = categoryIconUpload($upload);
            if ($extension !== self::extension($key)) throw new InvalidArgumentException('Formatul iconiței nu corespunde.');
        }
        $file = self::iconFile($dir, $key);
        $created[] = $file;
        if (file_put_contents($file, $bytes, LOCK_EX) !== strlen($bytes)) throw new RuntimeException('Nu am putut salva iconița.');
    }

    public static function save(array $body, string $dir = self::DIR): array
    {
        $settings = self::validate($body['settings'] ?? null);
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) throw new RuntimeException();
        $lock = fopen($dir . '/write.lock', 'c');
        if (!$lock) throw new RuntimeException();
        $created = [];
        try {
            if (!flock($lock, LOCK_EX)) throw new RuntimeException();
            $previous = self::read($dir);
            if (($body['version'] ?? null) !== $previous['version']) {
                throw new FilterRevisionConflict('Filtrele s-au schimbat pe alt dispozitiv. Reîncarcă înainte de a continua.');
            }
            $json = json_encode($settings, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if (strlen($json) > 524288) throw new InvalidArgumentException('Configurația filtrelor depășește 512 KB.');
            $before = self::iconKeys($previous['settings']);
            $after = self::iconKeys($settings);
            foreach (array_diff($after, $before) as $key) self::writeIcon($key, $body['uploads'] ?? [], $dir, $created);
            $tmp = $dir . '/current.tmp';
            if (file_put_contents($tmp, $json) !== strlen($json) || !rename($tmp, $dir . '/current.json')) throw new RuntimeException();
            $created = [];
            foreach (array_diff($before, $after) as $key) @unlink(self::iconFile($dir, $key));
            return self::read($dir);
        } finally {
            foreach ($created as $file) @unlink($file);
            fclose($lock);
        }
    }
}

if (defined('CUBIS_SHOP_LIBRARY_ONLY') && CUBIS_SHOP_LIBRARY_ONLY) return;
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if (in_array($method, ['GET','HEAD'], true)) {
    header('Access-Control-Allow-Origin: *');
    try {
        if (isset($_GET['icon'])) CubisCatalogFilters::serveIcon($_GET['icon']);
        $state = CubisCatalogFilters::read();
        if (isset($_GET['names']) || isset($_GET['editor']) || CubisCatalogFilters::needsAttributes($state['settings'])) {
            define('CUBIS_SHOP_LIBRARY_ONLY', true);
            require_once __DIR__ . '/api.php';
            $state['specifications'] = CubisCatalogFilters::catalogAttributes(shopDb(shopConfig()));
        }
        if (isset($_GET['names'])) {
            echo json_encode(['names'=>CubisCatalogFilters::attributeNames($state['settings'], $state['specifications'])], JSON_THROW_ON_ERROR);
            exit;
        }
        echo json_encode(isset($_GET['editor']) ? CubisCatalogFilters::forEditor($state) : $state, JSON_THROW_ON_ERROR);
    } catch (Throwable $error) {
        http_response_code(500);
        echo json_encode(['error' => 'Filtrele nu au putut fi citite.']);
    }
    exit;
}
define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once __DIR__ . '/api.php';
if ($method !== 'POST') jsonResponse(['error' => 'Metodă indisponibilă.'], 405);
if (requestHeader('X-Auth-Token') === '') jsonResponse(['error' => 'Autentifică-te din nou.'], 401);
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > CubisCatalogFilters::MAX_REQUEST) jsonResponse(['error' => 'Încarcă mai puține iconițe odată.'], 413);
try {
    $config = shopConfig();
    $user = validateAuthToken(shopDb($config), $config, []);
    if (($user['role'] ?? '') !== 'admin') jsonResponse(['error' => 'Acces administrator necesar.'], 403);
    jsonResponse(CubisCatalogFilters::save(requestBody()));
} catch (FilterRevisionConflict $error) {
    jsonResponse(['error' => $error->getMessage()], 409);
} catch (InvalidArgumentException $error) {
    jsonResponse(['error' => $error->getMessage()], 422);
} catch (Throwable $error) {
    jsonResponse(['error' => 'Filtrele nu au putut fi salvate.'], 500);
}
