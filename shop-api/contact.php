<?php
declare(strict_types=1);

function shopSendContactMessage(array $config, array $body, string $ip): void {
    $values = [];
    foreach (['full_name' => [2, 80], 'email' => [3, 120], 'message' => [10, 1500]] as $key => [$min, $max]) {
        $value = is_string($body[$key] ?? null) ? trim($body[$key]) : '';
        $length = mb_strlen($value, 'UTF-8');
        if ($length < $min || $length > $max) {
            throw new InvalidArgumentException('Verifică numele, adresa de e-mail și lungimea mesajului.');
        }
        $values[$key] = $value;
    }
    $email = $values['email'];
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || preg_match('/[\r\n]/', $email)) {
        throw new InvalidArgumentException('Introdu o adresă de e-mail validă.');
    }
    $subject = $body['subject'] ?? '';
    if (!in_array($subject, ['Întrebare despre un produs', 'Compatibilitate produs', 'Comandă și livrare', 'Retur și garanție', 'Altă întrebare'], true)) {
        throw new InvalidArgumentException('Alege un subiect valid.');
    }

    // Keep contact and newsletter quotas independent.
    shopNewsletterPublicRateLimit(strtolower($email), $config, $ip, scope: 'contact');
    $config['order_email_reply_to'] = $email;
    $html = '<html lang="ro"><body style="font:16px/1.6 Arial,sans-serif;color:#143561">'
        . '<h2>Mesaj din formularul de contact</h2><p><strong>' . gtEmailEscape($values['full_name'])
        . '</strong><br>' . gtEmailEscape($email) . '</p><h3>' . gtEmailEscape($subject)
        . '</h3><p>' . nl2br(gtEmailEscape($values['message'])) . '</p></body></html>';
    gtSmtpSend($config, 'contact@cubisshop.ro', '[Cubis Shop] Contact · ' . $subject, $html);
}
