<?php
declare(strict_types=1);

define('CUBIS_SHOP_LIBRARY_ONLY', true);
require_once __DIR__ . '/../compliance-api.php';

$dir = sys_get_temp_dir() . '/cubis-compliance-' . bin2hex(random_bytes(6));
$id = '11111111-2222-4333-8444-555555555555';
$other = 'aaaaaaaa-1111-4555-8000-111111111111';
function verifyCompliance(bool $ok): void {
    if (!$ok) throw new RuntimeException('Unexpected compliance setting');
}
try {
    $initial = CubisCompliance::read($id, $dir);
    verifyCompliance($initial['showLegalNotice'] && $initial['defaults']['safety_documents'] === []);
    $data = ['manufacturer_email' => ' info@example.org ', 'safety_warnings_ro' => 'Atenție!', 'safety_documents' => ['https://example.org/a.pdf'], 'product_model' => 'ignored'];
    $save = ['version' => $initial['version'], 'defaults' => $data];
    $response = CubisCompliance::save($save, $dir);
    verifyCompliance($response['defaults']['manufacturer_email'] === 'info@example.org' && !isset($response['defaults']['product_model']));
    try {
        CubisCompliance::save($save, $dir);
        throw new RuntimeException('Missing version conflict');
    } catch (ComplianceConflict $expected) {}
    foreach ([['productId' => '../', 'showLegalNotice' => false], ['productId' => $id, 'showLegalNotice' => 'false'],
        ['defaults' => ['manufacturer_email' => 'invalid']], ['defaults' => ['compliance_documents' => ['javascript:void(0)']]],
        ['defaults' => ['safety_documents' => array_fill(0,21,'https://example.org')]]] as $invalid) {
        try {
            CubisCompliance::save($invalid + ['version' => $response['version']], $dir);
            throw new RuntimeException('Invalid data accepted');
        } catch (InvalidArgumentException $expected) {}
    }
    CubisCompliance::save(['productId' => $id, 'showLegalNotice' => false], $dir);
    verifyCompliance(!CubisCompliance::read($id, $dir)['showLegalNotice']);
    verifyCompliance(CubisCompliance::read($other, $dir)['showLegalNotice']);
    CubisCompliance::save(['version' => $response['version'], 'defaults' => []], $dir);
    verifyCompliance(!CubisCompliance::read($id, $dir)['showLegalNotice']);
    verifyCompliance(CubisCompliance::save(['productId' => $id, 'showLegalNotice' => true], $dir) === $initial);
    echo "Compliance API OK\n";
} finally {
    foreach (glob($dir . '/*') ?: [] as $path) unlink($path);
    if (is_dir($dir)) rmdir($dir);
}
