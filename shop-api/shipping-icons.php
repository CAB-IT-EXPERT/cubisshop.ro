<?php
declare(strict_types=1);

// Use the same key/label/svg format as the category library. The API accepts
// a key, never SVG markup from a client. Only the files below can be included.
function shippingIconPage(string $query, int $page, ?string $exactKey = null): array {
    $locker = static function (string $color, string $badge = ''): string {
        return '<g stroke="' . $color . '" stroke-width="1.55"><rect x="3" y="2" width="18" height="19" rx="1.6"/>'
            . '<path d="M3 8h18M3 14h10m0-6v13m-8 0v1m14-1v1M6 11h1m-1 6h1"/>'
            . '<rect x="15.5" y="10.5" width="3" height="3" rx=".45"/><path d="M17 16h.01"/></g>'
            . ($badge ?: '<path d="M10 5h4" stroke="' . $color . '"/>');
    };
    $entries = [
        'fan-courier' => ['FAN Courier', 'fan courier curier rapid livrare acasa', 'fan-courier.svg'],
        'cargus' => ['Cargus', 'curier rapid livrare acasa', 'cargus.png'],
        'sameday' => ['SAMEDAY', 'same day curier rapid livrare acasa', 'sameday.png'],
        'posta-romana' => ['Poșta Română', 'oficiu postal colet scrisoare', 'posta-romana.png'],
        'fanbox' => ['FANbox', 'fan box fan courier locker lockerul lokere lockere automat ridicare', 'fanbox.svg'],
        'ship-go' => ['Cargus SHIP & GO', 'cargus locker lokere lockere shipgo automat ridicare', 'cargus-locker.png'],
        'easybox' => ['SAMEDAY easybox', 'easy box same day locker lokere lockere automat ridicare',
            $locker('#222631', '<path stroke="#e51027" stroke-width="1.65" d="m9 4 1.5 1L9 6m4-2 1.5 1L13 6"/>')],
        'locker' => ['Locker', 'locker simplu lokere lockere automat dulap casete colete ridicare', $locker('#0969da')],
        'fan-symbol' => ['FAN · simbol', 'fan courier curier aripi',
            '<g stroke="none"><path fill="#102547" d="M1 6l11 3v10l-2-1V9.5l-.4-.1v8.4L8 17V9l-.4-.1v7.9L6 16V8.6l-.4-.1v7.3L3 14.5v-1l1-.3-2-1v-1.6l.9-.3-1.9-1z"/>'
            . '<path fill="#485f99" d="M23 6 12 9v10l2-1V9.5l.4-.1v8.4l1.6-.8V9l.4-.1v7.9L18 16V8.6l.4-.1v7.3l2.6-1.3v-1l-1-.3 2-1v-1.6l-.9-.3 1.9-1z"/>'
            . '<path fill="#b7cfee" d="M1 6l7.2 1.6L12 7l3.8.6L23 6 12 9z"/></g>'],
        'cargus-point' => ['Cargus · punct', 'cargus punct ridicare magazin ship go shipgo', 'cargus-point.png'],
        'cargus-locker' => ['Cargus · locker', 'cargus locker lokere lockere ship go shipgo automat ridicare',
            $locker('#29252a', '<path fill="#f57d16" stroke="none" d="M8 3.6h8v1H8zm0 1.5h8v.8l-4 1.5-4-1.5z"/>')],
        'fan-locker' => ['FAN · locker', 'fan courier fanbox locker lokere lockere automat ridicare',
            $locker('#123570', '<path fill="#168be8" stroke="none" d="m6 3.3 6 1.5 6-1.5-6 3.5z"/>')],
        'sameday-symbol' => ['SAMEDAY · simbol', 'same day curier logo', 'sameday-symbol.png'],
        'postal-locker' => ['Poștă · locker', 'posta romana locker lokere lockere automat postal ridicare',
            $locker('#d51133', '<path stroke="#d51133" stroke-width="1" d="M9 3.5h6v3H9zm0 0 3 2 3-2"/>')],
        'postal-office' => ['Oficiu poștal', 'posta romana colet casuta postala',
            '<path stroke="#d51133" d="M2 9a5 5 0 0 1 5-5h10a5 5 0 0 1 5 5v6H2zM7 4a5 5 0 0 1 5 5v6m-2 0v6h4v-6m-9-5h4m7 0V2h4"/>'],
        'clock' => ['Livrare programată', 'ora zi calendar program transport',
            '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2M4 3l-2 2m18-2 2 2"/>'],
        'pickup' => ['Ridicare la sediu', 'ridicare de la sediu personal magazin showroom punct lucru',
            '<path d="M4 10v11h16V10M2 7l2-4h16l2 4v1a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0zM9 21v-7h6v7"/>'],
        'courier' => ['Curier', 'curier curieri persoana agent colet livrator',
            '<path d="M4 7a5 5 0 0 1 10 0M3 7h13M5 7v1a4 4 0 1 0 8 0V7M2 21v-2a5 5 0 0 1 5-5h2"/><rect x="11" y="13" width="11" height="8" rx="1.2"/><path d="M16.5 13v3"/>'],
        'van' => ['Camionetă', 'truck masina livrare curier duba camion transport',
            '<path d="M3 17H2V5h13v12H7m8-9h4l3 5v4h-1m-4 0h-2m0-4h7"/><circle cx="5" cy="17" r="2"/><circle cx="19" cy="17" r="2"/>'],
        'express' => ['Curier rapid', 'truck masina camion transport viteza curieri expres',
            '<path d="M6 5h9v12H9m-4 0H3m12-8h4l3 4v4h-2m-4 0h-1M2 9h8m-7 4h4"/><circle cx="7" cy="17" r="2"/><circle cx="18" cy="17" r="2"/>'],
        'parcel' => ['Colet', 'pachet pachete colete cutie ambalaj',
            '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5"/>'],
        'parcels' => ['Pachete', 'pachet cutii colete depozit',
            '<rect x="2" y="12" width="10" height="9" rx="1"/><rect x="12" y="12" width="10" height="9" rx="1"/><rect x="7" y="3" width="10" height="9" rx="1"/><path d="M12 3v3M7 12v3m10-3v3"/>'],
        'postal' => ['Poștă', 'posta postas scrisoare plic oficiu postal',
            '<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="m3 7 8 6q1 1 2 0l8-6M3 18l6-6m12 6-6-6"/>'],
        'address' => ['La adresă', 'destinatie casa domiciliu adresa punct livrare ridicare',
            '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="3"/>'],
    ];
    $terms = array_filter(explode(' ', categoryIconSearchText(mb_substr($query, 0, 100))), 'strlen');
    $items = [];
    foreach ($entries as $id => [$label, $tags, $drawing]) {
        $key = 'shipping:' . $id;
        if ($exactKey !== null && $key !== $exactKey) continue;
        $keywords = categoryIconSearchText($label . ' ' . $tags);
        foreach ($terms as $term) if (!str_contains($keywords, $term)) continue 2;
        if (str_starts_with($drawing, '<')) {
            $svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#0969da" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'
                . $drawing . '</svg>';
        } else {
            $bytes = file_get_contents(__DIR__ . '/shipping-icons/' . $drawing);
            if (!$bytes) throw new RuntimeException('Nu se poate încărca sigla de livrare.');
            $svg = str_ends_with($drawing, '.svg')
                ? substr($bytes, strpos($bytes, '<svg '))
                : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><image width="100" height="100" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,' . base64_encode($bytes) . '"/></svg>';
        }
        $items[] = compact('key', 'label', 'svg');
    }
    $total = count($items);
    $page = max(1, min(10000, $page));
    return ['items' => array_slice($items, ($page - 1) * 24, 24), 'total' => $total, 'page' => $page, 'pages' => (int)ceil($total / 24)];
}
