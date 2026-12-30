<?php
declare(strict_types=1);

require_once __DIR__ . '/automation-keys.php';

function automationRequire(array $access, string $right): void {
    if (!isset($access[$right])) jsonResponse(['error'=>'Lipsește permisiunea suplimentară.', 'required'=>$right],403);
}

// Never return connection credentials or customer session tokens through CRM serializers.
function automationSanitize($value, bool $hideCosts = false) {
    if (!is_array($value)) return $value;
    foreach ($value as $field => $data) {
        if (preg_match('/(^|_)nir(_|$)|^last_confirmed_(purchase_price|currency|price_ron|at)$/i', (string)$field)) {
            unset($value[$field]);
        } elseif ($hideCosts && preg_match('/(^cost_price$|acquisition_.*cost|purchase_price|supplier_base_price|supplier_price_difference)/i',(string)$field)) {
            unset($value[$field]);
        } elseif (preg_match('/password|(^|_)(token|secret|api_key|private_key|authorization|cookie|credentials)(_|$)|token$|secret$|apiKey$|stripe_checkout_session_id/i', (string)$field)) {
            unset($value[$field]);
        } elseif (is_array($data)) {
            $value[$field] = automationSanitize($data, $hideCosts);
        }
    }
    return $value;
}

function automationPersonalization(PDO $db, string $operation, array $params, array $body): void {
    $writing = str_starts_with($operation, 'save');
    $name = substr($operation, $writing ? 4 : 3);
    $handlers = [
        'About'=>['about-api','CubisAbout',null],
        'Branding'=>['branding','CubisBranding',6291456],
        'Hero'=>['hero','CubisHero',6291456],
        'Phone'=>['phone-api','CubisPhone',65536],
        'WhatsApp'=>['phone-api','CubisPhone',65536],
        'Social'=>['social-api','CubisSocial',8192],
        'Filters'=>['catalog-filters-api','CubisCatalogFilters',8388608],
        'Delivery'=>['delivery-api','CubisDelivery',3145728],
        'Compliance'=>['compliance-api','CubisCompliance',131072],
    ];
    if (!isset($handlers[$name]) || !in_array($operation, ['get'.$name, 'save'.$name], true)) return;
    if (!defined('CUBIS_SHOP_LIBRARY_ONLY')) define('CUBIS_SHOP_LIBRARY_ONLY', true);
    [$file,$class,$limit] = $handlers[$name];
    require_once __DIR__ . '/' . $file . '.php';
    if ($writing) {
        $size = strlen(json_encode($body, JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR));
        if ($name === 'About') CubisAbout::checkSize($size);
        if ($limit !== null && $size > $limit) jsonResponse(['error'=>'Cerere prea mare.'],413);
    }
    if ($name === 'Compliance' && $writing && array_key_exists('productId', $body)) {
        $check = $db->prepare('SELECT 1 FROM shop_products WHERE id=?');
        $check->execute([CubisCompliance::productId($body['productId'])]);
        if (!$check->fetchColumn()) jsonResponse(['error'=>'Produs inexistent.'],404);
    }
    try {
        if ($name === 'WhatsApp') {
            $body['scope'] = 'whatsapp';
            $phone = $writing ? CubisPhone::save($body) : CubisPhone::read();
            $company = $db->query('SELECT phone, whatsapp_enabled FROM shop_company_settings ORDER BY is_default DESC, id LIMIT 1')->fetch();
            jsonResponse(['version'=>$phone['whatsappVersion'], 'whatsappPages'=>$phone['whatsappPages'],
                'whatsappDevice'=>$phone['whatsappDevice'], 'number'=>companyWhatsAppNumber((string)($company['phone'] ?? '')),
                'enabled'=>!empty($company['whatsapp_enabled'])]);
        }
        if ($name === 'Phone') unset($body['scope'], $body['whatsappPages'], $body['whatsappDevice']);
        if ($writing) $result = $class::save($body);
        elseif ($name === 'Compliance') $result = CubisCompliance::read($params['productId'] ?? null);
        elseif ($name === 'Hero' || $name === 'Branding') $result = $class::current();
        else $result = $class::read();
        if ($name === 'Filters' && !$writing) {
            $result['specifications'] = CubisCatalogFilters::catalogAttributes($db);
            $result = CubisCatalogFilters::forEditor($result);
        }
        if ($name === 'Phone') unset($result['whatsappVersion'],$result['whatsappDevice'],$result['whatsappPages']);
        jsonResponse($result);
    } catch (CubisAboutConflict|CubisBrandingConflict|HeroConflict|CubisPhoneConflict|CubisSocialConflict|FilterRevisionConflict|CubisDeliveryConflict|ComplianceConflict $error) {
        jsonResponse(['error'=>'Conținut modificat între timp. Recitește versiunea curentă înainte de salvare.'],409);
    }
}

// Match an option's photos against this product only. The first stored ID is its
// cover in the storefront, cart and CRM. Never rewrite a gallery omitted on edit.
function automationVariantGallery(PDO $db, string $productId, array &$body, array $access): array {
    $hasGallery = array_key_exists('images',$body);
    $hasOptions = array_key_exists('variants',$body);
    if (!$hasGallery && !$hasOptions) return [];
    if ($hasGallery) automationRequire($access, 'manageProductImages');
    if ($hasGallery && (!is_array($body['images']) || !array_is_list($body['images']) || count($body['images']) > 12)) {
        throw new InvalidArgumentException('Trimite o listă de cel mult 12 fotografii.');
    }
    $stored = [];
    if ($productId !== '') {
        $read = $db->prepare('SELECT id,sort_order FROM shop_product_images WHERE product_id=? ORDER BY sort_order');
        $read->execute([$productId]);
        $stored = $read->fetchAll(PDO::FETCH_KEY_PAIR);
    }
    $positions = $hasGallery ? [] : array_map('intval', $stored);
    foreach ($body['images'] ?? [] as $pos=>$image) {
        if (!is_array($image)) throw new InvalidArgumentException('Fotografie invalidă.');
        $id = $image['id'] ?? '';
        if (!is_string($id) || ($id !== '' && (!isset($stored[$id]) || isset($positions[$id])))) {
            throw new InvalidArgumentException('Fotografia nu aparține galeriei sau apare de două ori.');
        }
        if (!empty($image['base64']) && is_string($image['base64']) && trim($image['base64']) !== '') {
            if ($id !== '') throw new InvalidArgumentException('Pentru o fotografie nouă trimite doar conținutul base64 și descrierea.');
            continue;
        }
        if ($id === '' || !empty($image['base64'])) throw new InvalidArgumentException('Fotografia are nevoie de conținut base64 sau de un identificator existent.');
        $positions[$id] = $pos;
    }
    if (!$hasOptions) return [];
    if (!is_array($body['variants']) || !array_is_list($body['variants']) || count($body['variants']) > 60) {
        throw new InvalidArgumentException('Trimite o listă de cel mult 60 de opțiuni.');
    }
    $original = $productId === '' ? [] : (productVariantRows($db, [$productId])[$productId] ?? []);
    $linked = [];
    foreach ($original as $row) {
        $ids = json_decode($row['image_ids_json'], true, 16, JSON_THROW_ON_ERROR);
        if ($ids) $linked[$row['id']] = $ids;
    }
    $asIndex = static function($id) use ($positions): int {
        if (!is_string($id) || !isset($positions[$id])) throw new InvalidArgumentException('Fotografia opțiunii lipsește din galeria acestui produs.');
        return $positions[$id];
    };
    foreach ($body['variants'] as &$option) {
        if (!is_array($option)) throw new InvalidArgumentException('Opțiune invalidă.');
        $id = (string)($option['id'] ?? '');
        $custom = array_intersect(['image_indices','image_ids','primary_image_id','primary_image_index'],array_keys($option));
        if ($custom) automationRequire($access,'manageProductImages');
        if (array_intersect(['images','image','image_id','image_path','image_base64'],array_keys($option))) {
            throw new InvalidArgumentException('Atașează pozele la produs și alege image_indices sau image_ids pentru opțiune.');
        }
        if (isset($option['image_indices']) && isset($option['image_ids'])) throw new InvalidArgumentException('Alege fie pozițiile, fie identificatorii pozelor.');
        if (isset($option['primary_image_index']) && isset($option['primary_image_id'])) throw new InvalidArgumentException('Alege o singură copertă.');
        if (array_key_exists('image_indices',$option)) {
            $indices = $option['image_indices'];
            if (!is_array($indices) || !array_is_list($indices) || count($indices)>12 || ($indices && !$hasGallery)) {
                throw new InvalidArgumentException('Trimite și galeria pentru selectarea pozelor după poziție.');
            }
        } else {
            // Editing a price without photo fields must preserve existing links.
            $ids = array_key_exists('image_ids',$option) ? $option['image_ids'] : array_values(array_intersect($linked[$id] ?? [],array_keys($positions)));
            if (!is_array($ids) || !array_is_list($ids) || count($ids)>12) throw new InvalidArgumentException('Listă de fotografii invalidă.');
            $indices = array_map($asIndex,$ids);
        }
        unset($linked[$id]);
        $cover = $option['primary_image_index'] ?? null;
        if ($cover !== null && (!$hasGallery || !is_int($cover))) throw new InvalidArgumentException('Trimite galeria și poziția numerică a copertei.');
        if (isset($option['primary_image_id'])) $cover = $asIndex($option['primary_image_id']);
        if ($cover !== null) {
            if (!$indices && !isset($option['image_ids']) && !isset($option['image_indices'])) $indices = [$cover];
            $position = array_search($cover,$indices,true);
            if ($position === false) throw new InvalidArgumentException('Coperta trebuie să fie una dintre pozele opțiunii.');
            unset($indices[$position]);
            array_unshift($indices,$cover);
        }
        $option['image_indices'] = $indices;
    }
    unset($option);
    if ($linked) automationRequire($access,'manageProductImages');
    return $hasGallery ? $body['images'] : array_flip($positions);
}

function automationDispatch(PDO $db, string $verb, array $input, array $config): array {
    if (defined('CUBIS_MCP_INPUT')) $input = CUBIS_MCP_INPUT;
    if ($verb !== 'POST') jsonResponse(['error'=>'Folosește POST cu un obiect JSON.'],405);
    $op = is_string($input['operation'] ?? null) ? $input['operation'] : '';
    [$user, $access] = automationAuthorize($db, $op, $config);
    $params = $input['params'] ?? [];
    $data = $input['data'] ?? [];
    if (!is_array($params) || !is_array($data) || array_diff(array_keys($input), ['operation','params','data'])) {
        throw new InvalidArgumentException('Folosește operation, params și data.');
    }
    if ($op === 'describe') {
        $docs = require __DIR__ . '/automation-inputs.php';
        foreach ($access as $key=>&$spec) {
            if (isset($docs[$key])) $spec += $docs[$key];
            $spec['method'] = $spec['method'] === 'scope' ? 'scope' : 'POST';
            if (isset($spec['fields'])) $spec['params'] = ['fields','where','limit','offset'];
            if (in_array($key,['createProduct','updateProduct'],true)) {
                $spec['variants'] = ['attribute','value','price','sku','color'];
                $spec['variants_help'] = 'Maximum 60 de valori distincte pentru același atribut. Păstrează id la editare. SKU propriu necesită variant_warehouse_id. Trimite lista completă dacă o editezi.';
                if (isset($access['manageProductImages'])) {
                    $spec['photos'] = [
                        'images'=>'Maximum 12 fotografii JPG, PNG sau WebP cu base64 și alt_text. Păstrează fotografiile existente prin id.',
                        'variants'=>'Pozițiile pornesc de la 0 în galeria trimisă. Prima poză este coperta implicită. La editare poți folosi image_ids și primary_image_id în locul pozițiilor.',
                        'example'=>['attribute'=>'Culoare','value'=>'Albastru','image_indices'=>[0,1,2],'primary_image_index'=>1]
                    ];
                }
            }
        }
        unset($spec);
        jsonResponse(['operations'=>array_values($access), 'limit_per_minute'=>60, 'format'=>[
            'operation'=>'Identificatorul acțiunii. Intrările scope sunt drepturi suplimentare.',
            'params'=>'Filtre și identificatori. Pentru baza de date, fields este lista coloanelor și where conține egalități.',
            'data'=>'Câmpurile CRM. La editarea produselor trimite fișa completă. Folosește is_active pentru publicare și images cu base64 și alt_text pentru fotografii.',
        ]]);
    }
    if (isset(CUBIS_AUTOMATION_DATA[$op])) jsonResponse(automationReadData($db, $op, $params));
    foreach ($params as $key => $value) {
        if (!is_string($key) || !preg_match('/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/D',$key)
            || in_array($key,['action','api_key','auth_token'],true) || !is_scalar($value)) {
            throw new InvalidArgumentException('Parametru neacceptat. Trimite câmpurile fișei în data.');
        }
    }
    unset($data['auth_token'], $data['api_key']);
    if ($op === 'packingList') jsonResponse(automationPackingList($db, $params));
    if ($op === 'salesSummary') {
        $from = $params['from'] ?? '1970-01-01';
        $to = $params['to'] ?? '9999-12-30';
        foreach ([$from,$to] as $day) {
            if (!is_string($day) || !($parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $day)) || $parsed->format('Y-m-d') !== $day) {
                throw new InvalidArgumentException('Folosește date de forma AAAA-LL-ZZ.');
            }
        }
        if ($from > $to) throw new InvalidArgumentException('Interval invalid.');
        $stmt = $db->prepare("SELECT currency, payment_method, COUNT(*) AS orders_count, SUM(total) AS amount
            FROM shop_orders WHERE payment_status='paid' AND status NOT IN ('cancelled','refunded')
            AND created_at>=? AND created_at<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY currency,payment_method");
        $stmt->execute([$from, $to]);
        jsonResponse(['by_created_date'=>$stmt->fetchAll(PDO::FETCH_ASSOC)]);
    }
    if ($op === 'getAppAccess') {
        $rows = $db->query("SELECT u.id, u.display_name, u.platform_access, u.is_active,
            SUM(CASE WHEN s.platform='desktop' THEN 1 ELSE 0 END) AS desktop_sessions,
            SUM(CASE WHEN s.platform='mobile' THEN 1 ELSE 0 END) AS mobile_sessions
            FROM app_users u LEFT JOIN app_sessions s ON s.user_id=u.id AND s.expires_at>NOW()
            GROUP BY u.id, u.display_name, u.platform_access, u.is_active ORDER BY u.display_name");
        jsonResponse($rows->fetchAll(PDO::FETCH_ASSOC));
    }
    if ($op === 'getCurrentUser') jsonResponse($user);
    if ($op === 'updateOwnProfile') {
        $name = trim((string)($data['display_name'] ?? ''));
        if ($name === '' || mb_strlen($name)>120 || array_diff(array_keys($data),['display_name'])) {
            throw new InvalidArgumentException('Prin API poți schimba doar numele afișat.');
        }
        $db->prepare('UPDATE app_users SET display_name=? WHERE id=?')->execute([$name,$user['id']]);
        jsonResponse(['display_name'=>$name]);
    }
    if ($op === 'issueInvoice' && !empty($data['send_email'])) automationRequire($access, 'sendInvoiceEmail');
    if ($op === 'exportInvoiceRegistry' && filter_var($data['include_documents'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
        automationRequire($access, 'downloadInvoice');
    }
    $exportKinds = ['exportCategories'=>'categories','exportBrands'=>'brands','exportManufacturers'=>'manufacturers'];
    if (isset($exportKinds[$op])) return [$user,'exportCatalog','POST',['kind'=>$exportKinds[$op]],$access];
    if ($op === 'getMegaMenuSettings') jsonResponse(megaMenuSettings($db));
    automationPersonalization($db, $op, $params, $data);
    $id = trim((string)($params['id'] ?? $data['id'] ?? ''));
    if ($op === 'createProduct' || $op === 'updateProduct') {
        if (array_key_exists('images',$data)) {
            automationRequire($access, 'manageProductImages');
            if (!is_array($data['images'])) throw new InvalidArgumentException('Trimite o listă de fotografii.');
        }
        if (isset($data['variants']) && is_array($data['variants'])) {
            foreach ($data['variants'] as $variant) {
                if (is_array($variant) && array_intersect(['images','image','image_id','image_path','image_base64','image_indices','image_ids','primary_image_id','primary_image_index'],array_keys($variant))) {
                    automationRequire($access,'manageProductImages');
                }
            }
        }
        if ($op === 'createProduct') $data['is_active'] ??= false;
        if ($op === 'updateProduct') {
            $read = $db->prepare('SELECT is_active FROM shop_products WHERE id=?');
            $read->execute([$id]);
            $active = (bool)$read->fetchColumn();
            if ($active) automationRequire($access,'publishProducts');
            $data['is_active'] ??= $active;
        }
        if (boolValue($data['is_active'], true)) automationRequire($access,'publishProducts');
    }
    if ($op === 'updateOrder') {
        $read = $db->prepare('SELECT payment_status, status, admin_notes FROM shop_orders WHERE id=?');
        $read->execute([$id]);
        $order = $read->fetch();
        if (!$order) jsonResponse(['error'=>'Comanda nu există.'],404);
        $data += $order;
        $status = trim((string)$data['status']);
        $payment = trim((string)$data['payment_status']);
        if ($payment !== $order['payment_status'] || $status === 'refunded') automationRequire($access,'orderPayments');
        if (in_array($status, ['cancelled','refunded'], true) || str_starts_with($status,'return_')
            || $payment === 'refunded' || preg_grep('/^(return_|cancellation_)/',array_keys($data))) {
            automationRequire($access,'orderReturns');
        }
        if (boolValue($data['notify_customer'] ?? false)) automationRequire($access,'sendOrderStatusEmail');
    }
    if (in_array($op,['createUser','updateUser','deleteUser'],true)) {
        $roles = isset($access['manageManagers']) ? ['user','manager'] : ['user'];
        if (isset($data['role']) && !in_array($data['role'], $roles, true)) jsonResponse(['error'=>'Rol protejat.'],403);
        if ($op !== 'createUser') {
            $stmt = $db->prepare("SELECT role FROM app_users WHERE id=?");
            $stmt->execute([$id]);
            if (!in_array($stmt->fetchColumn(), $roles, true)) jsonResponse(['error'=>'Cont protejat.'],403);
        }
    }
    // Existing CRM handlers remain the only implementation of each business action.
    $_GET = $params;
    return [$user, $op, $access[$op]['method'], $data, $access];
}
