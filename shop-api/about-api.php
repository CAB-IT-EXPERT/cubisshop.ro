<?php
declare(strict_types=1);

final class CubisAboutConflict extends RuntimeException {}

// The editor submits data with restricted style rules, never HTML or executable templates.
final class CubisAbout
{
    private const DIR = __DIR__ . '/uploads/about';
    private const ICONS = ['', 'search', 'package', 'heart', 'star', 'truck', 'chat', 'shield', 'camera', 'store', 'clock', 'people', 'check', 'arrow', 'call', 'mail', 'cart', 'pin', 'gift', 'play', 'building'];
    private const MAX_BODY = 7 * 1024 * 1024;

    private static function check(bool $valid, string $message = 'Verifică opțiunile secțiunii.'): void
    {
        if (!$valid) throw new InvalidArgumentException($message);
    }

    private static function text($value, int $max): string
    {
        self::check(is_string($value) && mb_strlen($value, 'UTF-8') <= $max && !str_contains($value, "\0"),
            "Text invalid sau mai lung de $max de caractere.");
        return $value;
    }

    private static function color($value): string
    {
        self::check(is_string($value) && preg_match('/^#[a-f0-9]{6}$/iD', $value) === 1, 'Culoare invalidă.');
        return $value;
    }

    private static function link($value): string
    {
        $url = self::text($value, 600);
        $ok = preg_match('~^/(?!/)|^#[\w-]+$~D', $url)
            || (str_starts_with($url, 'https://') && filter_var($url, FILTER_VALIDATE_URL) && !isset(parse_url($url)['user']))
            || (str_starts_with($url, 'mailto:') && filter_var(substr($url, 7), FILTER_VALIDATE_EMAIL))
            || preg_match('/^tel:\+?[0-9]{6,15}$/D', $url);
        self::check($ok && !str_contains($url, '\\') && !preg_match('/[\x00-\x20\x7f]/', $url),
            'Folosește o adresă HTTPS, o pagină internă, un e-mail sau un telefon valid.');
        return $url;
    }

    private static function integer($number, int $min, int $max): int
    {
        self::check(is_int($number) && $number >= $min && $number <= $max, "Alege o valoare între $min și $max.");
        return $number;
    }

    private static function style(array $run): array
    {
        $part = [];
        foreach (['color', 'mark'] as $name) {
            if (isset($run[$name])) $part[$name] = self::color($run[$name]);
        }
        if (isset($run['size'])) $part['size'] = self::integer($run['size'], 10, 96);
        if (isset($run['tracking'])) $part['tracking'] = self::integer($run['tracking'], -20, 100);
        foreach ([
            'font'=>['sans','serif','mono','humanist','classic','system','arial','verdana'],
            'casing'=>['none','uppercase','lowercase','capitalize'],
            'weight'=>[400,500,600,700,800],
        ] as $key=>$choices) {
            if (!isset($run[$key])) continue;
            self::check(in_array($run[$key], $choices, true));
            $part[$key] = $run[$key];
        }
        foreach (['bold','italic','underline','strike'] as $name) {
            if (isset($run[$name])) {
                self::check(is_bool($run[$name]));
                $part[$name] = $run[$name];
            }
        }
        return $part;
    }

    private static function layout(array $block): array
    {
        $result = [];
        if (isset($block['align'])) {
            self::check(in_array($block['align'], ['left','center','right','justify'], true));
            $result['align'] = $block['align'];
        }
        if (isset($block['background'])) $result['background'] = $block['background'] === '' ? '' : self::color($block['background']);
        if (isset($block['line'])) $result['line'] = self::integer($block['line'],110,220);
        if (isset($block['padding'])) $result['padding'] = self::integer($block['padding'],0,80);
        if (isset($block['radius'])) $result['radius'] = self::integer($block['radius'],0,60);
        return $result;
    }

    // Only named elements inside the About document. The renderer compiles the
    // names into scoped data attributes and never injects raw source as HTML.
    private static function css($source): string
    {
        $css = self::text($source, 8000);
        $classes = explode(' ', 'coperta sectiune titlu subtitlu paragraf continut imagine fotografie legenda butoane buton eticheta iconita tabel antet celula despartitor comerciant titlu-firma link fragment lista element');
        $properties = explode(' ', 'color background background-color background-image background-position background-size font-family font-weight font-style font-size font-variant line-height letter-spacing word-spacing text-align text-transform text-decoration text-decoration-color text-decoration-line text-decoration-style text-decoration-thickness text-underline-offset text-shadow text-indent text-wrap white-space overflow-wrap word-break padding padding-top padding-bottom padding-left padding-right padding-inline padding-block margin margin-top margin-bottom margin-left margin-right margin-inline margin-block border border-bottom border-top border-left border-right border-color border-width border-style border-radius box-shadow gap column-gap row-gap justify-content align-items width max-width min-height height max-height aspect-ratio object-fit object-position opacity stroke-width');
        $rest = trim(preg_replace('~/\*.*?\*/~s', ' ', $css));
        while ($rest !== '') {
            self::check(preg_match('~^([^{}]+)\{([^{}]*)\}~', $rest, $rule) === 1, 'Verifică acoladele din CSS.');
            $rest = trim(substr($rest,strlen($rule[0])));
            foreach (explode(',', $rule[1]) as $selector) {
                self::check(preg_match('~^\.[a-z][a-z0-9-]{0,39}(?:(?:\s+|\s*>\s*)\.[a-z][a-z0-9-]{0,39}){0,5}(?::hover)?$~D',trim($selector)) === 1, 'Selector CSS neacceptat.');
                preg_match_all('~\.([a-z][a-z0-9-]*)~', $selector, $tokens);
                foreach ($tokens[1] as $token) self::check(in_array($token,$classes,true) || str_starts_with($token,'bloc-'), 'Clasă CSS necunoscută.');
            }
            foreach (explode(';',$rule[2]) as $raw) {
                if (trim($raw) === '') continue;
                self::check(preg_match('~^([a-z-]+)\s*:\s*([^:]+)$~D',trim($raw),$pair) === 1 && in_array($pair[1],$properties,true),'Proprietate CSS neacceptată.');
                $value = trim($pair[2]);
                $flat = preg_replace('~\b(?:rgba?|hsla?|clamp|calc|min|max|linear-gradient|radial-gradient)\([^()]*\)~i','',$value);
                self::check(preg_match('~^[a-z0-9#.,%()\s+*/-]+(?:!important)?$~iD',$value) === 1 &&
                    !preg_match('~/\*|\*/~',$value) && !preg_match('~[()]~',$flat),'Valoare CSS neacceptată.');
            }
        }
        return $css;
    }

    private static function sequence($items, int $min, int $max): array
    {
        self::check(is_array($items) && count($items) >= $min && count($items) <= $max &&
            (!$items || array_keys($items) === range(0,count($items)-1)), "Sunt permise între $min și $max elemente.");
        return $items;
    }

    private static function buttons(array $block): array
    {
        $buttons = $block['buttons'] ?? [];
        if (!isset($block['buttons']) && !empty($block['button'])) {
            $buttons = [['label'=>$block['button'], 'href'=>$block['href'] ?? '', 'action'=>'url', 'icon'=>'arrow',
                'newTab'=>false, 'variant'=>'solid', 'before'=>false, 'radius'=>11, 'color'=>'#075be7']];
        }
        $result = [];
        foreach (self::sequence($buttons,0,8) as $item) {
            self::check(is_array($item) && is_bool($item['newTab'] ?? null) && is_bool($item['before'] ?? null));
            self::check(in_array($item['action'] ?? null,['url','phone','email','whatsapp'],true));
            self::check(in_array($item['icon'] ?? null,self::ICONS,true));
            self::check(in_array($item['variant'] ?? null,['solid','outline','plain'],true));
            $label = self::rich($item['label'] ?? null,100,false);
            self::check(trim(implode('',array_column($label,'text'))) !== '', 'Completează textul fiecărui buton.');
            $result[] = compact('label') + [
                'href'=>$item['action'] === 'url' ? self::link($item['href'] ?? null) : '',
                'action'=>$item['action'], 'newTab'=>$item['newTab'], 'icon'=>$item['icon'],
                'before'=>$item['before'], 'variant'=>$item['variant'], 'color'=>self::color($item['color'] ?? null),
                'radius'=>self::integer($item['radius'] ?? null,0,60),
            ];
            if (isset($item['hidden'])) {
                self::check(is_bool($item['hidden']));
                if ($item['hidden']) $result[array_key_last($result)]['hidden'] = true;
            }
        }
        return $result;
    }

    private static function table($value): array
    {
        self::check(is_array($value) && is_bool($value['header'] ?? null) && is_bool($value['stripes'] ?? null) && is_bool($value['borders'] ?? null));
        $rows = [];
        $width = null;
        foreach (self::sequence($value['rows'] ?? null,1,30) as $row) {
            $cells = [];
            foreach (self::sequence($row,1,8) as $cell) $cells[] = self::rich($cell,500);
            $width ??= count($cells);
            self::check(count($cells) === $width,'Verifică numărul de coloane.');
            $rows[] = $cells;
        }
        return compact('rows') + ['header'=>$value['header'],'stripes'=>$value['stripes'],'borders'=>$value['borders'],
            'caption'=>self::text($value['caption'] ?? '',180),'color'=>self::color($value['color'] ?? null)];
    }

    private static function items($value): array
    {
        self::check(is_array($value) && in_array($value['kind'] ?? null,['disc','circle','square','check','decimal','lower-alpha','upper-roman'],true));
        $items = [];
        foreach (self::sequence($value['items'] ?? null,1,100) as $entry) {
            self::check(is_array($entry));
            $items[] = ['text'=>self::rich($entry['text'] ?? null,1000), 'indent'=>self::integer($entry['indent'] ?? null,0,4)];
        }
        return ['kind'=>$value['kind'],'items'=>$items];
    }

    private static function divider($value): array
    {
        self::check(is_array($value) && in_array($value['kind'] ?? null,['solid','dotted','dashed','double','space'],true));
        return ['kind'=>$value['kind'], 'color'=>self::color($value['color'] ?? null),
            'size'=>self::integer($value['size'] ?? null,1,12), 'width'=>self::integer($value['width'] ?? null,10,100),
            'gap'=>self::integer($value['gap'] ?? null,2,100)];
    }

    private static function rich($runs, int $max, bool $links = true): array
    {
        self::check(is_array($runs) && count($runs) <= 500, 'Prea multe fragmente de text într-un câmp.');
        $result = [];
        $length = 0;
        foreach ($runs as $run) {
            self::check(is_array($run));
            $text = self::text($run['text'] ?? null, $max);
            if ($text === '') continue;
            $length += mb_strlen($text, 'UTF-8');
            self::check($length <= $max, "Folosește cel mult $max de caractere în acest câmp.");
            $part = ['text' => $text] + self::style($run);
            foreach (['mobile','desktop'] as $device) {
                if (!isset($run[$device])) continue;
                self::check(is_array($run[$device]));
                $style = self::style($run[$device]);
                if ($style) $part[$device] = $style;
            }
            if ($links && isset($run['link'])) $part['link'] = self::link($run['link']);
            $result[] = $part;
        }
        return $result;
    }

    private static function image($image, array $allowed, array &$uploads): ?array
    {
        if ($image === null) return null;
        self::check(is_array($image) && is_string($image['src'] ?? null));
        $src = $image['src'];
        if (str_starts_with($src, 'data:')) {
            self::check(strlen($src) < 950000 && preg_match('~^data:image/(jpeg|webp|png);base64,~', $src, $prefix) === 1,
                'Fotografia este prea mare sau are un format neacceptat.');
            $raw = base64_decode(substr($src, strlen($prefix[0])), true);
            $info = $raw ? @getimagesizefromstring($raw) : false;
            self::check($info && $info['mime'] === 'image/' . $prefix[1] && $info[0] <= 2400 && $info[1] <= 2400,
                'Imagine invalidă. Încearcă alt fișier.');
            $src = bin2hex(random_bytes(16)) . '.' . ($prefix[1] === 'jpeg' ? 'jpg' : $prefix[1]);
            $uploads[$src] = $raw;
        } else {
            self::check($src === 'cover' || in_array($src, $allowed, true), 'Imaginea nu mai există în pagină.');
        }
        $position = $image['position'] ?? null;
        $ratio = $image['ratio'] ?? null;
        self::check(in_array($position, ['left','right','top','bottom'], true));
        self::check(in_array($ratio, ['auto','1:1','4:3','3:2','16:9','21:9','3:4'], true));
        return compact('src', 'position', 'ratio') + [
            'alt' => self::text($image['alt'] ?? '', 250),
            'caption' => self::text($image['caption'] ?? '', 300),
            'width' => self::integer($image['width'] ?? null, 20, 100),
            'zoom' => self::integer($image['zoom'] ?? null, 100, 300),
            'x' => self::integer($image['x'] ?? null, 0, 100),
            'y' => self::integer($image['y'] ?? null, 0, 100),
        ];
    }

    // Keep old documents valid without requiring a layout migration. The editor
    // references only typed, validated content, never markup or CSS selectors.
    private static function elementLayout(array $block): array
    {
        $layout = [];
        $allowed = ['title','body','list','table','buttons','icon','image'];
        foreach (self::sequence($block['extraText'] ?? [],0,30) as $index => $extra) {
            $kind = $extra['kind'] ?? null;
            self::check(in_array($kind,['title','body'],true));
            $runs = self::rich($extra['runs'] ?? null, $kind === 'title' ? 250 : 8000);
            $layout['extraText'][] = compact('kind','runs');
            $allowed[] = 'text' . $index;
        }
        foreach (['order','hiddenParts'] as $name) {
            if (!isset($block[$name])) continue;
            $keys = self::sequence($block[$name],0,37);
            $seen = [];
            foreach ($keys as $key) {
                self::check(in_array($key,$allowed,true) && !isset($seen[$key]), 'Ordinea elementelor este invalidă.');
                $seen[$key] = true;
            }
            $layout[$name] = $keys;
        }
        if (isset($block['noTitle'])) {
            self::check(is_bool($block['noTitle']));
            if ($block['noTitle']) $layout['noTitle'] = true;
        }
        return $layout;
    }

    private static function validate($page, array $allowed, array &$uploads): array
    {
        self::check(is_array($page) && is_bool($page['showMerchant'] ?? null));
        $blocks = $page['blocks'] ?? null;
        self::check(is_array($blocks) && count($blocks) >= 1 && count($blocks) <= 24 && array_keys($blocks) === range(0, count($blocks)-1),
            'Pagina trebuie să conțină între 1 și 24 de secțiuni.');
        $merchantTitle = self::rich($page['merchantTitle'] ?? null, 160);
        $result = ['showMerchant' => $page['showMerchant'], 'merchantTitle' => $merchantTitle, 'blocks' => []];
        foreach (['noMerchantTitle','merchantTitleAfter'] as $flag) {
            if (!isset($page[$flag])) continue;
            self::check(is_bool($page[$flag]));
            if ($page[$flag]) $result[$flag] = true;
        }
        if (array_key_exists('merchantIndex', $page)) {
            $result['merchantIndex'] = self::integer($page['merchantIndex'], 1, count($blocks));
        }
        self::check(is_array($page['css'] ?? []));
        foreach (['all','mobile','desktop'] as $key) $result['css'][$key] = self::css($page['css'][$key] ?? '');
        foreach (self::sequence($page['presets'] ?? [],0,24) as $preset) {
            self::check(is_array($preset) && is_array($preset['style'] ?? null));
            $name = trim(self::text($preset['name'] ?? null,40));
            $style = self::style($preset['style']);
            self::check($name !== '' && !empty($style),'Dă un nume stilului și alege cel puțin o setare.');
            $result['presets'][] = compact('name','style');
        }
        foreach ($blocks as $i => $block) {
            self::check(is_array($block) && is_bool($block['hidden'] ?? null) && ($i > 0 || !$block['hidden']));
            self::check(in_array($block['icon'] ?? null, self::ICONS, true));
            self::check(in_array($block['align'] ?? null, ['left','center','right','justify'], true));
            $title = self::rich($block['title'] ?? null, 250);
            $body = self::rich($block['body'] ?? null, 8000);
            $buttons = self::buttons($block);
            $image = self::image($block['image'] ?? null, $allowed, $uploads);
            $layout = self::elementLayout($block);
            self::check($i !== 0 || (!$title && !empty($layout['noTitle'])) || trim(implode('', array_column($title, 'text'))) !== '', 'Completează titlul paginii.');
            $name = self::text($block['name'] ?? '',35);
            self::check($name === '' || preg_match('/^[a-z0-9-]+$/D',$name) === 1,'Nume CSS neacceptat.');
            $row = compact('title', 'body', 'buttons', 'image', 'name') + [
                'hidden'=>$block['hidden'], 'icon'=>$block['icon'], 'line'=>self::integer($block['line'] ?? null,110,220),
            ] + self::layout($block) + $layout;
            foreach (['mobile','desktop'] as $device) {
                if (!isset($block[$device])) continue;
                self::check(is_array($block[$device]));
                $layout = self::layout($block[$device]);
                if ($layout) $row[$device] = $layout;
            }
            if (isset($block['list'])) {
                self::check(!$body);
                $row['list'] = self::items($block['list']);
            }
            if (isset($block['table'])) $row['table'] = self::table($block['table']);
            if (isset($block['divider'])) {
                self::check($i > 0 && !$title && !$body && !$image && !$buttons && !isset($row['list']) && !isset($row['table']) && !isset($row['extraText']));
                $row['divider'] = self::divider($block['divider']);
            }
            self::check($title || $body || $image || $buttons || $row['icon'] || !empty($row['extraText']) ||
                isset($row['divider']) || isset($row['list']) || isset($row['table']) || (($row['order'] ?? null) === [] && !empty($row['noTitle'])),
                'Completează sau elimină secțiunea goală.');
            $result['blocks'][] = $row;
        }
        self::check(strlen(json_encode($result, JSON_THROW_ON_ERROR)) <= 512000, 'Pagina are prea mult text sau prea multe stiluri.');
        return $result;
    }

    private static function files(?array $page): array
    {
        $files = [];
        foreach ($page['blocks'] ?? [] as $block) {
            $file = $block['image']['src'] ?? '';
            if (preg_match('/^[a-f0-9]{32}\.(jpg|webp|png)$/D', $file)) $files[] = $file;
        }
        return array_unique($files);
    }

    public static function read(string $dir = self::DIR): array
    {
        $file = $dir . '/.current.json';
        $json = is_file($file) ? file_get_contents($file) : 'null';
        return ['version' => hash('sha256', $json), 'page' => json_decode($json, true, 16, JSON_THROW_ON_ERROR)];
    }

    public static function visible(string $dir = self::DIR): array
    {
        $page = self::read($dir)['page'];
        if ($page) {
            $visible = static fn($block) => !$block['hidden'];
            if (isset($page['merchantIndex'])) {
                $before = array_slice($page['blocks'], 0, $page['merchantIndex']);
                $page['merchantIndex'] = count(array_filter($before, $visible));
            }
            $page['blocks'] = array_values(array_filter($page['blocks'], $visible));
            foreach ($page['blocks'] as &$block) {
                foreach ($block['hiddenParts'] ?? [] as $key) {
                    if (str_starts_with($key,'text')) $block['extraText'][(int)substr($key,4)]['runs'] = [];
                    elseif (in_array($key,['title','body','buttons'],true)) $block[$key] = [];
                    elseif ($key === 'icon') $block['icon'] = '';
                    else unset($block[$key]);
                }
                if (isset($block['buttons'])) {
                    $block['buttons'] = array_values(array_filter($block['buttons'], static fn($button) => empty($button['hidden'])));
                }
                unset($block['hiddenParts']);
            }
            unset($block);
            unset($page['presets']);
            if (!$page['showMerchant'] || !empty($page['noMerchantTitle'])) unset($page['merchantTitle']);
            if (!$page['showMerchant']) unset($page['merchantIndex']);
        }
        return ['page' => $page];
    }

    public static function save(array $body, string $dir = self::DIR): array
    {
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) throw new RuntimeException('Director inaccesibil.');
        $lock = fopen($dir . '/.write.lock', 'c');
        if (!$lock) throw new RuntimeException('Salvare indisponibilă.');
        $uploads = [];
        $tmp = $dir . '/.current.tmp';
        try {
            if (!flock($lock, LOCK_EX)) throw new RuntimeException('Salvare indisponibilă.');
            $current = self::read($dir);
            if (($body['version'] ?? '') !== $current['version']) {
                throw new CubisAboutConflict('Pagina a fost modificată pe alt dispozitiv. Reîncarcă versiunea salvată înainte de a continua.');
            }
            $files = self::files($current['page']);
            $page = self::validate($body['page'] ?? null, $files, $uploads);
            $json = json_encode($page, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            foreach ($uploads as $file => $bytes) {
                if (file_put_contents($dir . '/' . $file, $bytes) !== strlen($bytes)) throw new RuntimeException('Imagine nesalvată.');
            }
            if (file_put_contents($tmp, $json) !== strlen($json) || !rename($tmp, $dir . '/.current.json')) {
                throw new RuntimeException('Salvare incompletă.');
            }
            $uploads = [];
            foreach (array_diff($files, self::files($page)) as $file) @unlink($dir . '/' . $file);
            return self::read($dir);
        } finally {
            foreach ($uploads as $file => $_) @unlink($dir . '/' . $file);
            fclose($lock);
        }
    }

    public static function checkSize(int $bytes): void
    {
        self::check($bytes <= self::MAX_BODY, 'Salvează fotografiile în mai multe etape. Limita unei salvări este de 7 MB.');
    }
}

if (defined('CUBIS_SHOP_LIBRARY_ONLY') && CUBIS_SHOP_LIBRARY_ONLY) return;
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET' || $method === 'HEAD') {
    header('Access-Control-Allow-Origin: *');
    try {
        echo json_encode(CubisAbout::visible(), JSON_THROW_ON_ERROR);
    } catch (Throwable $e) {
        http_response_code(500);
        echo json_encode(['error' => 'Pagina nu a putut fi citită.']);
    }
    exit;
}
define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once __DIR__ . '/api.php';
if ($method !== 'POST') jsonResponse(['error' => 'Metodă indisponibilă.'], 405);
if (requestHeader('X-Auth-Token') === '') jsonResponse(['error' => 'Autentifică-te din nou.'], 401);
try {
    CubisAbout::checkSize((int)($_SERVER['CONTENT_LENGTH'] ?? 0));
    $config = shopConfig();
    $user = validateAuthToken(shopDb($config), $config, []);
    if (($user['role'] ?? '') !== 'admin') jsonResponse(['error' => 'Acces administrator necesar.'], 403);
    $input = requestBody();
    if (($input['action'] ?? '') === 'load') jsonResponse(CubisAbout::read());
    if (($input['action'] ?? '') !== 'save') jsonResponse(['error' => 'Acțiune necunoscută.'], 400);
    jsonResponse(CubisAbout::save($input));
} catch (CubisAboutConflict $e) {
    jsonResponse(['error' => $e->getMessage(), 'conflict' => true], 409);
} catch (InvalidArgumentException $e) {
    jsonResponse(['error' => $e->getMessage()], 422);
} catch (Throwable $e) {
    error_log('[Cubis despre noi] ' . $e->getMessage());
    jsonResponse(['error' => 'Pagina nu a putut fi salvată. Încearcă din nou.'], 500);
}
