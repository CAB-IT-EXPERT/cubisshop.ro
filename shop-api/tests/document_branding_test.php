<?php
declare(strict_types=1);

// Run with PHP CLI and the GD, Zip, DOM and mbstring extensions. Never touch the shop's real uploads.
if (PHP_SAPI !== 'cli') exit;
$source = dirname(__DIR__);
$stage = sys_get_temp_dir() . '/cubis-brand-' . bin2hex(random_bytes(8));
if (!mkdir($stage, 0700)) throw new RuntimeException('Nu se poate crea directorul de test.');
register_shutdown_function(static function () use ($stage): void {
    $paths = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($stage, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($paths as $path) $path->isDir() ? rmdir($path->getPathname()) : unlink($path->getPathname());
    rmdir($stage);
});
mkdir("$stage/pdf-assets");
mkdir("$stage/lib/dompdf", 0700, true);
$autoload = is_file("$source/lib/dompdf-runtime.phar")
    ? "phar://$source/lib/dompdf-runtime.phar/autoload.inc.php" : "$source/lib/dompdf/autoload.inc.php";
file_put_contents("$stage/lib/dompdf/autoload.inc.php", '<?php require_once ' . var_export($autoload, true) . ';');
foreach (['icon', 'logo'] as $slot) copy("$source/pdf-assets/cubis-shop-$slot.jpg", "$stage/pdf-assets/cubis-shop-$slot.jpg");
foreach (['branding', 'document-branding', 'email-presentation', 'invoice-pdf', 'invoice-service', 'invoice-theme', 'invoice-xlsx',
    'shipping-note-service', 'shipping-note-pdf', 'nir-service', 'nir-xlsx', 'nir-pdf', 'nir-bundle',
    'product-export', 'inventory-export'] as $module) copy("$source/$module.php", "$stage/$module.php");
foreach (['invoice-service', 'invoice-pdf', 'invoice-xlsx', 'shipping-note-service', 'nir-bundle',
    'inventory-export', 'product-export'] as $module) require_once "$stage/$module.php";

function checkDocument(bool $test, string $message): void
{
    if (!$test) throw new RuntimeException($message);
}
function publishImages(array $images): void
{
    CubisBranding::save(['version' => CubisBranding::current()['version'], 'images' => $images]);
}
function testPng(int $width, int $height, int $color): string
{
    $image = imagecreatetruecolor($width, $height);
    imagefill($image, 0, 0, $color);
    ob_start();
    imagepng($image);
    return 'data:image/png;base64,' . base64_encode((string)ob_get_clean());
}
function verifyWorkbook(string $path, string $bytes, int $sheets = 1): array
{
    file_put_contents($path, $bytes);
    $zip = new ZipArchive();
    checkDocument($zip->open($path) === true, "Arhivă invalidă $path");
    $images = [];
    for ($i = 0; $i < $zip->numFiles; $i++) {
        $name = $zip->getNameIndex($i);
        $content = $zip->getFromIndex($i);
        if (preg_match('~^xl/media/cubis-(logo|icon)-~', $name, $match)) {
            [$width, $height] = getimagesizefromstring($content);
            checkDocument($match[1] === 'icon' ? $width === $height : $width > 4 * $height, "Proporții greșite în $path");
            $images[$match[1]] = hash('sha256', $content);
        } elseif (preg_match('/\.(xml|rels)$/', $name)) {
            checkDocument((new DOMDocument())->loadXML($content), "XML invalid în $path, $name");
            checkDocument(!preg_match('/G-?Trots|FFFF7900|FFFF7A00|FFFF8A00/i', $content), "Stil vechi în $path, $name");
        }
    }
    checkDocument(isset($images['logo'], $images['icon']), "Imagini lipsă din $path");
    for ($i = 1; $i <= $sheets; $i++) {
        $rels = (string)$zip->getFromName("xl/drawings/_rels/drawing$i.xml.rels");
        $sheet = (string)$zip->getFromName("xl/worksheets/sheet$i.xml");
        checkDocument(str_contains($sheet, '<drawing ') && str_contains($rels, 'cubis-logo-') && str_contains($rels, 'cubis-icon-'), "$path, foaia $i nu folosește ambele imagini");
    }
    $zip->close();
    ksort($images);
    return $images;
}
$invoice = [
    'series' => 'CS', 'number' => '1000', 'issue_date' => '2026-12-24', 'currency' => 'RON',
    'seller' => ['name' => 'Cubis Demo SRL', 'cui' => 'RO1'], 'buyer' => ['name' => 'Exemplu SRL', 'cui' => 'RO2'],
    'items' => [['name' => 'Cablu', 'unit' => 'buc', 'quantity' => 1, 'unit_price' => 10, 'vat_rate' => 21]],
];
$nir = [
    'nir_number' => 'NIR-1000', 'nir_date' => '2026-12-24', 'currency' => 'RON', 'supplier_name' => 'Exemplu',
    'lines' => [['product_name' => 'Cablu', 'received_quantity' => 1, 'invoiced_quantity' => 1, 'unit_price' => 10, 'vat_rate' => 21]],
];
$note = ['series' => 'AVZ', 'shipping_note_number' => '1000', 'id' => 'demo', 'payload_json' => json_encode($invoice, JSON_THROW_ON_ERROR)];
$config = ['shipping_note_storage_dir' => "$stage/avize", 'website_base_url' => 'https://example.invalid'];
$cachedNote = new ReflectionMethod(GtrotsShippingNoteService::class, 'storedPdf');
$signature = new ReflectionMethod(GtrotsInvoiceService::class, 'documentSignature');
$signatures = static fn() => array_map(static fn($format) => $signature->invoke(null, $format, $invoice), ['pdf', 'xlsx', 'xml']);
$defaults = CubisDocumentBrand::pdf();
checkDocument(isset($defaults['logo'], $defaults['icon']), 'Lipsesc imaginile implicite în API-ul autonom.');
publishImages(['logo' => testPng(1204, 248, 0x0080d0), 'icon' => testPng(1024, 1024, 0x002060)]);
$legacyLogo = substr(CubisBranding::documentPaths()['logo'], 0, -4) . '.jpg';
checkDocument(is_file($legacyLogo), 'Lipsește copia pentru procesul PDF fără GD.');
unlink($legacyLogo); // Simulate an existing publication from before PDF copies were supported.
$before = $signatures();
$brand = CubisDocumentBrand::pdf();
checkDocument($brand['logo']['width'] > 4 * $brand['logo']['height'] && $brand['icon'] !== $defaults['icon'], 'Nu se folosesc imaginile salvate.');
$originalNote = $cachedNote->invoke(null, $note, $config);
$notePath = $originalNote['path'];
foreach (['factura' => GtrotsInvoicePdf::render($invoice), 'aviz' => file_get_contents($notePath), 'nir' => shopNirBuildPdf($nir)] as $name => $pdf) {
    foreach ($brand as $slot => $image) {
        $jpeg = base64_decode(explode(',', $image['uri'], 2)[1]);
        checkDocument(str_contains($pdf, $jpeg), "Lipsește $slot din PDF-ul $name");
    }
}
foreach ([GtrotsInvoicePdf::html($invoice), shopNirStrictPdfHtml($nir)] as $html) {
    checkDocument(!str_contains($html, '>GT<') && str_contains($html, 'class="product-mark"'), 'Produsul fără imagine păstrează vechea siglă.');
}
$inventory = ['products' => [], 'movements' => [], 'documents' => [], 'company' => [], 'export_id' => 'DEMO', 'generated_at' => '2026-12-24 10:00:00'];
$expected = verifyWorkbook("$stage/factura.xlsx", GtrotsInvoiceXlsx::render($invoice));
$books = [
    'nir' => shopNirBuildXlsx($nir),
    'registru' => shopNirBuildRegistryXlsx([], '2026-12-01', '2026-12-31', []),
    'produse' => GtrotsProductExport::render([]),
    'gestiune' => GtrotsInventoryExport::render($inventory),
];
foreach (['Categorii', 'Producători', 'Compatibilități', 'Facturi emise'] as $title) {
    $books[$title] = GtrotsProductExport::table($title, ['Cod', 'Denumire', 'Stare'], [['01', 'Cablu', 'Activ']], [35, 40, 20]);
}
foreach ($books as $name => $book) {
    checkDocument(verifyWorkbook("$stage/$name.xlsx", $book, $name === 'gestiune' ? 6 : 1) === $expected, "Marcă diferită în $name");
}
publishImages(['icon' => testPng(1024, 1024, 0x003080)]);
checkDocument(is_file($legacyLogo), 'Salvarea parțială nu a pregătit logo-ul vechi pentru PDF.');
$after = $signatures();
checkDocument($before[0] !== $after[0] && $before[1] !== $after[1] && $before[2] === $after[2], 'Actualizarea siglei trebuie să invalideze doar PDF și Excel.');
$updated = verifyWorkbook("$stage/actualizat.xlsx", GtrotsInvoiceXlsx::render($invoice));
checkDocument($updated['icon'] !== $expected['icon'] && $updated['logo'] === $expected['logo'], 'Actualizarea siglei în Excel este incorectă.');
$updatedNote = $cachedNote->invoke(null, $note, $config);
checkDocument($originalNote['path'] === $updatedNote['path'] && $originalNote['url'] !== $updatedNote['url'], 'Linkul trebuie actualizat fără a muta PDF-ul.');
$newIcon = base64_decode(explode(',', CubisDocumentBrand::pdf()['icon']['uri'], 2)[1]);
checkDocument(str_contains(file_get_contents($notePath), $newIcon), 'Avizul salvat păstrează sigla veche.');
publishImages(['logo' => testPng(1200, 800, 0x0066e6)]);
checkDocument($signatures()[0] !== $after[0] && CubisDocumentBrand::pdf()['logo'] !== $brand['logo'], 'Logo-ul schimbat nu actualizează PDF-ul.');
publishImages(['logo' => null, 'icon' => null]);
checkDocument(CubisDocumentBrand::pdf() === $defaults, 'Resetarea trebuie să revină la ambele imagini Cubis.');
echo "Identitatea din PDF, Excel și memoria cache este actualizată corect.\n";
