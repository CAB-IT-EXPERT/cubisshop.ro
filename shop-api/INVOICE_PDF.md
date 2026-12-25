# Generator de facturi PDF Cubis Shop

Generatorul din `invoice-pdf.php` folosește Dompdf și acceptă următoarele stări ale documentului.

- `unpaid` / `neplatita`
- `paid` / `platita`
- `return` / `retur`.

Paleta implicită pentru documentele locale este `cubis`. Se pot folosi și `orange`, `green`, `red` sau `purple`. O alegere salvată în `shop_invoice_settings` are prioritate față de paleta implicită.

## Logo și siglă

Exporturile PDF și Excel citesc imaginile din aceeași versiune publicată în **Personalizare → Logo-uri**. Imaginea completă apare în antet. Sigla pătrată identifică documentul și înlocuiește fotografiile lipsă din PDF. La reexport, modificarea oricărei imagini invalidează copiile locale PDF și Excel. XML-ul fiscal și documentele originale primite de la furnizori externi își păstrează conținutul.

Includeți `document-branding.php`, `branding.php` și ambele fișiere `pdf-assets/cubis-shop-*.jpg` în pachetul API. La salvare, GD generează variantele JPEG pe fundal alb pentru PDF. Pentru imaginile încărcate înaintea acestei versiuni, procesul care generează PDF-ul folosește GD dacă încă nu există varianta JPEG.

Testul `php tests/document_branding_test.php` folosește GD, Zip, mbstring și DOM într-un director temporar, fără a modifica imaginile magazinului.

## Păstrarea temei documentelor emise

Pentru facturile reale se folosesc metodele `renderPinned`, `htmlPinned` sau `savePinned`. La prima emitere, combinația serie + număr primește o temă în `shop_invoice_theme_assignments`. La regenerări, generatorul citește tema fixată și ignoră tema implicită actuală.

```php
$pdf = GtrotsInvoicePdf::renderPinned($db, $invoice, $utilizatorCurent);
```

De exemplu, după trecerea de la mov la albastru Cubis, facturile emise deja cu mov își păstrează culoarea.

## Exemplu minim

```php
<?php
require_once __DIR__ . '/invoice-pdf.php';

$invoice = [
    'status' => 'unpaid',
    'series' => 'CS',
    'number' => '004282',
    'issue_date' => '2026-09-01',
    'due_date' => '2026-09-08',
    'currency' => 'RON',
    'seller' => [
        'name' => 'EXEMPLU OPERATOR CUBIS SHOP SRL',
        'trade_name' => 'Cubis Shop',
        'cui' => 'RO00000000',
        'registration_number' => 'J00/0000/0000',
        'address' => 'Adresa firmei',
        'city' => 'București',
        'country' => 'România',
        'email' => 'contact@cubisshop.ro',
        'website' => 'cubisshop.ro',
        'bank_name' => 'Banca firmei',
        'iban' => 'RO...'
    ],
    'buyer' => [
        'name' => 'CLIENT SRL',
        'cui' => 'RO12345678',
        'registration_number' => 'J40/1234/2026',
        'address' => 'Adresa clientului',
        'city' => 'București',
        'country' => 'România'
    ],
    'items' => [[
        'name' => 'Diagnostic trotinetă',
        'sku' => 'SRV-DIAG',
        'image_path' => 'uploads/products/diagnostic.jpg',
        'unit' => 'serv.',
        'quantity' => 1,
        'unit_price' => 120,
        'discount_percent' => 0,
        'vat_rate' => 21
    ]],
    'payment' => [
        'method' => 'Transfer bancar',
        'reference' => 'CS 004282'
    ],
    'notes' => 'Textul opțional afișat în secțiunea Mențiuni.'
];

// Salvează direct pe disc. Calea trebuie să fie absolută.
GtrotsInvoicePdf::save($invoice, __DIR__ . '/factura-CS-004282.pdf');

// Sau trimite PDF-ul direct dintr-un endpoint PHP.
header('Content-Type: application/pdf');
header('Content-Disposition: inline; filename="factura-CS-004282.pdf"');
echo GtrotsInvoicePdf::render($invoice);
```

Totalurile, discountul, baza de impozitare și TVA sunt calculate de generator din poziții. Pentru `return`, valorile sunt transformate automat în valori negative. Pentru `paid` soldul este zero.

Miniaturile se transmit prin `image_path`, `product_image_storage_path` sau `product_image_url`. Dacă lipsește fotografia locală, documentul folosește sigla configurată pentru magazin.

Rulați `php examples/generate-invoice-pdf-examples.php` pentru a genera câte un exemplu pentru fiecare stare și paletă în `output/pdf`.
