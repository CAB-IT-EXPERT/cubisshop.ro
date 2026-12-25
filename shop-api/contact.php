<?php
declare(strict_types=1);

require_once __DIR__ . '/email-presentation.php';

function shopContactEmailHtml(string $name, string $address, string $topic, string $message): string {
    $name = gtEmailEscape($name);
    $address = gtEmailEscape($address);
    $topic = gtEmailEscape($topic);
    $message = nl2br(gtEmailEscape($message), false);
    $content = <<<HTML
    <div style="padding:24px 0 20px">
      <span style="color:#0763c8;font-size:12px;font-weight:700;letter-spacing:.13em">FORMULAR DE CONTACT</span>
      <h1 class="cs-title" style="margin:9px 0 0;color:#062b5b;font-size:34px;line-height:1.15;letter-spacing:-1px">{$topic}</h1>
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;border-radius:16px;border:1px solid #d5e6fa;background:#f1f8ff">
      <tr><td style="padding:16px 18px;font-size:15px;line-height:1.55;word-break:break-word">
        <strong style="color:#0a305f">{$name}</strong><br><span style="color:#075cbb">{$address}</span>
      </td></tr>
    </table>
    <div style="margin-top:20px;word-break:break-word;color:#274668;font-size:16px;line-height:1.65">{$message}</div>
    HTML;
    return (new CubisEmail())->document(
        'Ai un mesaj nou din formularul de contact.', 'Contact', $content,
        'Folosește „Răspunde” pentru a trimite răspunsul direct expeditorului.'
    );
}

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
    $html = shopContactEmailHtml($values['full_name'], $email, $subject, $values['message']);
    gtSmtpSend($config, 'contact@cubisshop.ro', '[Cubis Shop] Contact · ' . $subject, $html);
}
