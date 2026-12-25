<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once dirname(__DIR__) . '/api.php';

function secondHandCategoryCheck(bool $condition, string $message): void
{
    if (!$condition) throw new RuntimeException($message);
}

$root = dirname(__DIR__, 2);
$api = file_get_contents($root . '/shop-api/api.php');
$mobileApi = file_get_contents($root . '/services/shopApi.ts');
$mobileCatalog = file_get_contents($root . '/components/ShopCatalogManager.tsx');
$desktopCatalog = file_get_contents($root . '/electron-app/renderer/js/shop-catalog.js');
$desktopCommerce = file_get_contents($root . '/electron-app/renderer/js/shop-commerce.js');
$homepage = file_get_contents($root . '/website/index.html');
$homepageScript = file_get_contents($root . '/website/cubis-home.mjs');
$storefront = file_get_contents($root . '/website/cubis-storefront.mjs');
$catalog = file_get_contents($root . '/website/cubis-catalog.mjs');
$catalogStyles = file_get_contents($root . '/website/cubis-catalog.css');

secondHandCategoryCheck(str_contains($api, "const SHOP_CATEGORY_SECOND_HAND_KEY = 'second_hand_scooters'"), 'Categoria trebuie sa aiba o cheie tehnica stabila.');
secondHandCategoryCheck(str_contains($api, 'system_key VARCHAR(80) NULL') && str_contains($api, 'is_protected TINYINT(1)'), 'Schema trebuie sa pastreze cheia tehnica si protectia.');
secondHandCategoryCheck(str_contains($api, 'function ensureSecondHandShopCategory') && str_contains($api, 'SHOP_CATEGORY_SECOND_HAND_ID'), 'Mecanismul categoriei second-hand trebuie păstrat.');
secondHandCategoryCheck(!str_contains($api, 'ensureSecondHandShopCategory($db)'), 'Baza Cubis goală nu trebuie populată automat cu o categorie copiată.');
secondHandCategoryCheck(str_contains($api, 'shopCategoryIsProtected($category)') && str_contains($api, "'code' => 'protected_category'"), 'Serverul trebuie sa blocheze stergerea categoriei protejate.');
secondHandCategoryCheck(substr_count($api, "CASE WHEN c.system_key = 'second_hand_scooters' THEN 0 ELSE 1 END") >= 2, 'API-ul trebuie sa livreze categoria second-hand prima in listele de administrare.');
secondHandCategoryCheck(
    str_contains($api, "c.slug = 'piese-trotinete-electrice' THEN 0")
    && str_contains($api, "c.slug = 'accesorii-trotinete-electrice' THEN 3"),
    'Filtrul public trebuie sa afiseze piesele inaintea accesoriilor.'
);
secondHandCategoryCheck(
    str_contains($api, "COALESCE(c.system_key, '') <> 'second_hand_scooters'")
    && str_contains($api, 'sh_product.category_id = c.id')
    && str_contains($api, 'sh_product.is_active = 1')
    && str_contains($api, 'COALESCE(sh_source.is_active, 1) = 1'),
    'Filtrul public second-hand trebuie ascuns daca nu exista niciun produs public activ.'
);

secondHandCategoryCheck(str_contains($mobileApi, 'system_key: string | null') && str_contains($mobileApi, 'is_protected: boolean'), 'Aplicatia mobila trebuie sa primeasca marcajele categoriei.');
secondHandCategoryCheck(str_contains($mobileCatalog, 'category.is_protected') && str_contains($mobileCatalog, 'Categorie permanentă a magazinului'), 'Aplicatia mobila trebuie sa ascunda stergerea si sa explice protectia.');
secondHandCategoryCheck(str_contains($desktopCatalog, 'protectedCategoryIndicator') && str_contains($desktopCatalog, 'item?.is_protected'), 'Aplicatia desktop trebuie sa ascunda si sa blocheze stergerea.');
secondHandCategoryCheck(str_contains($mobileApi, 'secondHandCategoryFirst(await shopCall<ShopCategory[]>') && str_contains($mobileCatalog, 'shopApi.listCategories(token)'), 'Aplicatia mobila trebuie sa afiseze categoria second-hand prima.');
secondHandCategoryCheck(str_contains($desktopCatalog, 'secondHandCategoryFirst') && str_contains($desktopCommerce, 'secondHandCategoryFirst'), 'Aplicatia desktop trebuie sa afiseze categoria second-hand prima in administrare si la produse.');
secondHandCategoryCheck(!str_contains($desktopCatalog, 'shop-system-category-badge') && !str_contains($mobileCatalog, 'systemPill'), 'Categoria protejata trebuie sa arate ca celelalte in liste; numai stergerea ramane blocata.');

// Check the public query against actual rows when the CLI provides SQLite.
// The schema and query checks above also run on hosts with only pdo_mysql.
$protected = categoryRow(['id' => 'sh', 'system_key' => SHOP_CATEGORY_SECOND_HAND_KEY, 'is_active' => 1], []);
secondHandCategoryCheck($protected['is_protected'] && $protected['system_key'] === 'second_hand_scooters'
    && shopCategoryIsProtected(['id' => SHOP_CATEGORY_SECOND_HAND_ID])
    && shopCategoryIsProtected(['id' => 'manual', 'is_protected' => 1])
    && !shopCategoryIsProtected(['id' => 'ordinary', 'is_protected' => 0]),
    'Protecția nu trebuie să depindă de denumire sau să blocheze categoriile obișnuite.');

if (in_array('sqlite', PDO::getAvailableDrivers(), true)) {
    $start = strpos($api, "\$action === 'publicCatalogFilters' && \$method === 'GET'");
    secondHandCategoryCheck($start !== false && preg_match('~\$categories\s*=\s*\$db->query\(\s*"(SELECT [^"]+)"\s*\)->fetchAll\(\);~', $api, $query, 0, $start) === 1,
        'Nu s-a găsit interogarea pentru categoriile publice.');
    $db = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $db->exec("CREATE TABLE shop_categories(id TEXT, parent_id TEXT, system_key TEXT, slug TEXT, name TEXT, is_active INTEGER);
        CREATE TABLE shop_products(category_id TEXT, source_id TEXT, is_active INTEGER);
        CREATE TABLE shop_product_sources(id TEXT, is_active INTEGER);
        INSERT INTO shop_categories VALUES
            ('accessories', NULL, NULL, 'accesorii-trotinete-electrice', 'Accesorii', 1),
            ('sh', NULL, 'second_hand_scooters', 'slug-schimbat', 'Resigilate', 1),
            ('parts', NULL, NULL, 'piese-trotinete-electrice', 'Piese', 1);
        INSERT INTO shop_product_sources VALUES ('supplier', 0);
        INSERT INTO shop_products VALUES ('parts', NULL, 1);");
    $publicIds = static fn(): array => $db->query($query[1])->fetchAll(PDO::FETCH_COLUMN);
    $ordinary = ['parts', 'accessories'];
    $withSecondHand = ['parts', 'sh', 'accessories'];
    secondHandCategoryCheck($publicIds() === $ordinary, 'Un produs din altă categorie nu trebuie să afișeze categoria goală.');
    $db->exec("INSERT INTO shop_products VALUES ('sh', NULL, 0), ('sh', 'supplier', 1)");
    secondHandCategoryCheck($publicIds() === $ordinary, 'Produsele inactive sau din surse dezactivate nu sunt publice.');
    $db->exec('UPDATE shop_product_sources SET is_active = 1');
    secondHandCategoryCheck($publicIds() === $withSecondHand, 'Un produs public trebuie să afișeze categoria în ordinea corectă.');
    $db->exec("UPDATE shop_product_sources SET is_active = 0; UPDATE shop_products SET is_active = 1 WHERE source_id IS NULL");
    secondHandCategoryCheck($publicIds() === $withSecondHand, 'Produsele adăugate direct trebuie luate în calcul.');
    $db->exec("UPDATE shop_categories SET is_active = 0 WHERE id = 'sh'");
    secondHandCategoryCheck($publicIds() === $ordinary, 'O categorie dezactivată trebuie să dispară chiar dacă are produse.');
}

// Cubis uses the same API-driven card and navigation for every category.
secondHandCategoryCheck(
    str_contains($homepage, 'data-home-categories') && str_contains($homepage, '/cubis-home.mjs')
    && str_contains($storefront, 'api("publicCatalogFilters"')
    && str_contains($homepageScript, 'renderDepartments(filters.categories || [], products)')
    && str_contains($homepageScript, 'categories.filter(row => !row.parent_id)')
    && str_contains($homepageScript, 'renderCategoryCard(card, byId.get(card.dataset.categoryCard))'),
    'Pagina principală trebuie să folosească doar categoriile principale publicate de API și imaginile configurate.'
);
foreach ([$homepage, $homepageScript, $catalog] as $source) {
    secondHandCategoryCheck(!preg_match('~second_hand_scooters|second-hand-showcase|second-hand-scooters-reconditioned|G-Trots~i', $source),
        'Cubis nu trebuie să inventeze o categorie locală sau să afișeze un banner din vechiul magazin.');
}
secondHandCategoryCheck(
    str_contains($homepageScript, '"/magazin?category=" + encodeURIComponent(row.id || row.slug)')
    && str_contains($catalog, 'category: state.categories')
    && str_contains($catalog, 'identity(item) === value || item.slug === value')
    && str_contains($catalog, 'state.filters.categories.find(row => state.categories.has(identity(row)))')
    && str_contains($catalog, 'if (!matchesCategory(product, categorySelection)) return false'),
    'Linkul de pe prima pagină trebuie să filtreze după ID și să funcționeze după schimbarea slugului.'
);
secondHandCategoryCheck(
    str_contains($catalog, 'state.filters.categories.filter(category => !category.parent_id)')
    && str_contains($catalog, 'categoryOptions(state.filters.categories, identity(selected), entireCatalog("category"), categoryProductCount)')
    && str_contains($catalogStyles, '[data-filter-categories] label.is-root')
    && str_contains($catalogStyles, '[data-filter-categories] label.is-child'),
    'Catalogul trebuie să păstreze ordinea din API și să distingă subcategoriile cu produse de categoriile principale.'
);
secondHandCategoryCheck(
    str_contains($catalog, 'trigger.addEventListener("click", open)')
    && str_contains($catalog, 'trigger.setAttribute("aria-expanded", "true")')
    && str_contains($catalog, 'event.target.name === "category" && event.target.checked && panel.classList.contains("is-open")) close()')
    && str_contains($catalog, '["category", state.categories, state.filters.categories]'),
    'Pe mobil, alegerea categoriei trebuie să închidă panoul și să păstreze filtrul activ pe pagină.'
);

echo "second_hand_category_contract_test: OK\n";
