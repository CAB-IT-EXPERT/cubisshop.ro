<?php
declare(strict_types=1);

require_once __DIR__ . '/email-presentation.php';

/** Render the same content the administrator approved, without copying private data into the inbox preview. */
function privacyEmailHtml(string $kind, string $reply, ?string $code = null, ?string $fileName = null, bool $executed = false): string
{
    $escape = static fn(string $text): string => htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $type = $escape(PRIVACY_TYPES[$kind]);
    $confirm = $code !== null;
    $status = $confirm ? 'De confirmat' : 'Finalizată';
    $preview = $confirm ? 'Folosește codul din mesaj pentru a confirma cererea în 15 minute.'
        : 'Ai primit un răspuns de la Cubis Shop la cererea privind datele tale personale.';

    // A written response alone does not imply an operation was executed.
    [$title, $accent] = match (true) {
        $confirm => ['Confirmă', 'solicitarea'],
        !$executed => ['Răspuns la', 'cererea ta'],
        default => match ($kind) {
            'access' => ['Copia datelor', 'personale'],
            'portable' => ['Exportul', 'datelor tale'],
            'correct' => ['Profil', 'actualizat'],
            'erase' => ['Ștergerea', 'datelor tale'],
            'marketing' => ['Dezabonare', 'confirmată'],
            'restrict' => ['Acces', 'restricționat'],
        },
    };

    $message = nl2br($escape($reply), false);
    $detail = '';
    if ($confirm) {
        $digits = $escape($code);
        $message = "Ai ales opțiunea <strong style=\"color:#102f55\">„{$type}”</strong>. Pentru confirmare, introdu codul de mai jos în formularul de pe site.";
        $detail = <<<HTML
        <div style="margin:22px 0 16px;padding:18px 8px;text-align:center;background:#f0f8ff;border:1px solid #c9e6ff;border-radius:16px">
          <div style="color:#1368b5;font-size:11px;line-height:16px;font-weight:700;letter-spacing:1.4px">COD DE VERIFICARE</div>
          <div class="cs-code" dir="ltr" style="padding-left:7px;margin:6px 0;color:#092e62;font:bold 36px/46px Consolas,monospace;letter-spacing:7px;white-space:nowrap;user-select:all">{$digits}</div>
          <div style="color:#46637e;font-size:13px;line-height:19px">Valabil <strong>15 minute</strong></div>
        </div>
        <p style="margin:0;color:#506986;font-size:14px;line-height:22px">Păstrează codul doar pentru tine. Dacă nu ai făcut această cerere, poți ignora mesajul.</p>
        HTML;
    } elseif ($fileName !== null) {
        $file = $escape($fileName);
        $hint = $kind === 'portable'
            ? 'Poți importa fișierul într-un serviciu care acceptă acest format.'
            : 'Fișierul conține date personale. Păstrează-l într-un loc sigur.';
        $detail = <<<HTML
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f3f9ff" style="margin:20px 0 0;border:1px solid #cee6fc;border-radius:15px;table-layout:fixed">
          <tr><td width="46" style="width:46px;padding:15px 0 15px 14px;vertical-align:middle">
            <div style="text-align:center;line-height:46px;background:#dceeff;border-radius:12px;color:#0569d6;font-family:Consolas,monospace;font-size:20px;font-weight:700">{ }</div>
          </td><td style="padding:14px;color:#0b325e;font-size:15px;line-height:22px;word-break:break-word;overflow-wrap:anywhere">
            <div style="color:#1264b3;font-size:10px;font-weight:700;line-height:17px;letter-spacing:1.2px">FIȘIER ATAȘAT</div>
            <strong>{$file}</strong>
          </td></tr>
        </table>
        <p style="margin:12px 0 0;color:#536d88;font-size:14px;line-height:22px">{$hint}</p>
        HTML;
    } elseif (!$executed) {
        $message = "<strong style=\"display:block;margin-bottom:10px;color:#133963\">{$type}</strong>" . $message;
    } else {
        $note = match ($kind) {
            'correct' => 'Adresa de autentificare, comenzile și facturile au rămas neschimbate.',
            'marketing' => 'Vei primi în continuare mesajele despre comenzile tale.',
            'restrict' => 'Am închis sesiunile active. Cât timp contul este restricționat, nu te poți autentifica.',
            default => '',
        };
        if ($note !== '') {
            $detail = '<p style="margin:15px 0 0;color:#425b74;font-size:16px;line-height:25px">' . $note . '</p>';
        }
    }

    $content = <<<HTML
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:22px;table-layout:fixed">
      <tr><td class="cs-hero" bgcolor="#e7f5ff" style="padding:14px 22px 14px 24px;border-radius:20px;background-image:linear-gradient(110deg,#f0f7ff,#e1f3ff 58%,#d1f6fc)">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
          <td style="vertical-align:middle">
            <div style="font-size:11px;line-height:17px;letter-spacing:1.5px;font-weight:700;color:#0566bd">SOLICITARE GDPR</div>
            <h1 class="cs-title" style="margin:8px 0 0;color:#082b56;font-size:34px;line-height:38px;letter-spacing:-1.1px;font-weight:750">{$title}<br><span style="color:#006edf">{$accent}</span></h1>
          </td>
          <td class="cs-art" width="183" align="right" style="width:183px;vertical-align:middle"><img src="https://cubisshop.ro/assets/cubis-privacy-shield.png" width="183" alt="" style="display:block;width:100%;max-width:183px;height:auto;border:0"></td>
        </tr></table>
      </td></tr>
      <tr><td class="cs-pad cs-copy" style="padding:22px 0">
        <p style="margin:0 0 10px;color:#102f55;font-size:17px;line-height:24px;font-weight:700">Bună,</p>
        <div style="color:#334f70;font-size:16px;line-height:25px;word-break:break-word;overflow-wrap:anywhere">{$message}</div>
        {$detail}
        <p style="margin:22px 0 0;color:#102f55;font-size:15px;line-height:22px;font-weight:700">Echipa Cubis <span style="color:#0876e2">Shop</span></p>
      </td></tr>
      <tr><td class="cs-pad" style="padding:0">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e0ebf5"><tr>
          <td class="cs-help" style="padding:21px 8px 0 0;vertical-align:middle;color:#294a6b;font-size:15px;line-height:20px;font-weight:600">Ai nevoie de ajutor?</td>
          <td align="right" style="padding-top:21px">
            <table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#087bf2" style="background-image:linear-gradient(105deg,#0069df,#078df4);border-radius:12px">
              <a class="cs-contact" href="https://cubisshop.ro/contact" style="display:inline-block;padding:12px 19px;font-size:14px;line-height:20px;white-space:nowrap;color:#fff;text-decoration:none;font-weight:700">Contactează-ne &nbsp;&#8594;</a>
            </td></tr></table>
          </td>
        </tr></table>
      </td></tr>
    </table>
    HTML;
    return (new CubisEmail())->document(
        $preview, $status, $content,
        '<a href="https://cubisshop.ro/politica-de-confidentialitate" style="color:#075cbb;text-decoration:underline">Politica de confidențialitate</a>'
    );
}
