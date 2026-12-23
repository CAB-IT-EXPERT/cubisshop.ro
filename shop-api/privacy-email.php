<?php
declare(strict_types=1);

require_once __DIR__ . '/branding.php';

/** Render the same content the administrator approved, without copying private data into the inbox preview. */
function privacyEmailHtml(string $kind, string $reply, ?string $code = null, ?string $fileName = null, bool $executed = false): string
{
    $escape = static fn(string $text): string => htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $mark = $escape(CubisBranding::iconUrl());
    $type = $escape(PRIVACY_TYPES[$kind]);
    $confirm = $code !== null;
    $status = $confirm ? 'De confirmat' : 'Finalizată';
    $statusColor = $confirm ? '#065fb6' : '#047756';
    $statusBackground = $confirm ? '#eaf5ff' : '#e5f9f1';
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

    return <<<HTML
    <!doctype html>
    <html lang="ro">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <meta name="color-scheme" content="light">
      <meta name="x-apple-disable-message-reformatting">
      <title>Cubis Shop | Solicitare GDPR</title>
      <style>
        body,table,td,p,a { font-family:"Segoe UI",Arial,sans-serif; }
        table { border-spacing:0; mso-table-lspace:0pt; mso-table-rspace:0pt; }
        @media only screen and (max-width:560px) {
          .cs-outer { padding:12px 8px!important; }
          .cs-pad { padding-left:20px!important;padding-right:20px!important; }
          .cs-head { padding:14px 14px!important; }
          .cs-mark { width:37px!important;height:37px!important; }
          .cs-brand { font-size:19px!important;letter-spacing:-.7px!important; }
          .cs-status { padding:5px 9px!important;font-size:11px!important; }
          .cs-hero { padding:22px 12px 22px 20px!important; }
          .cs-art { width:33%!important; }
          .cs-title { font-size:25px!important;line-height:29px!important;letter-spacing:-.8px!important; }
          .cs-code { font-size:27px!important;line-height:36px!important;letter-spacing:4px!important;padding-left:4px!important; }
          .cs-copy { padding-top:22px!important;padding-bottom:24px!important; }
          .cs-help { font-size:13px!important; }
          .cs-contact { padding:11px 13px!important;font-size:13px!important; }
        }
        @media only screen and (max-width:360px) {
          .cs-art { width:27%!important; }
          .cs-brand { font-size:17px!important; }
          .cs-title { font-size:22px!important;line-height:26px!important; }
          .cs-head { padding:12px 9px!important; }
        }
      </style>
    </head>
    <body data-gt-email="light-v1" bgcolor="#eff5fc" style="margin:0;padding:0;background:#eff5fc;color:#102f55;font-family:'Segoe UI',Arial,sans-serif;-webkit-text-size-adjust:100%">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">{$preview}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#eff5fc"><tr>
    <td class="cs-outer" align="center" style="padding:32px 16px 24px">
    <!--[if mso]><table role="presentation" width="600" align="center"><tr><td><![endif]-->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;table-layout:fixed;border-radius:24px;border:1px solid #d8e6f4;box-shadow:0 12px 42px #164c8810">
      <tr><td class="cs-head" style="padding:18px 34px 18px 29px">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
          <td style="vertical-align:middle;white-space:nowrap">
            <a class="cs-brand" href="https://cubisshop.ro/" style="text-decoration:none;color:#082951;font-size:24px;font-weight:750;letter-spacing:-1px">
              <img class="cs-mark" width="48" height="48" src="{$mark}" alt="" style="border:0;vertical-align:middle;margin-right:5px"><span style="vertical-align:middle">Cubis <span style="color:#087ff5">Shop</span></span>
            </a>
          </td>
          <td align="right" style="vertical-align:middle">
            <span class="cs-status" style="display:inline-block;background:{$statusBackground};color:{$statusColor};font-size:12px;line-height:17px;font-weight:700;border-radius:30px;padding:6px 13px;white-space:nowrap"><span aria-hidden="true" style="font-size:10px;vertical-align:1px">&#9679;</span>&nbsp; {$status}</span>
          </td>
        </tr></table>
      </td></tr>
      <tr><td class="cs-hero" bgcolor="#e7f5ff" style="padding:14px 25px 14px 36px;background-image:linear-gradient(110deg,#f0f7ff,#e1f3ff 58%,#d1f6fc)">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
          <td style="vertical-align:middle">
            <div style="font-size:11px;line-height:17px;letter-spacing:1.5px;font-weight:700;color:#0566bd">SOLICITARE GDPR</div>
            <h1 class="cs-title" style="margin:8px 0 0;color:#082b56;font-size:34px;line-height:38px;letter-spacing:-1.1px;font-weight:750">{$title}<br><span style="color:#006edf">{$accent}</span></h1>
          </td>
          <td class="cs-art" width="183" align="right" style="width:183px;vertical-align:middle"><img src="https://cubisshop.ro/assets/cubis-privacy-shield.png" width="183" alt="" style="display:block;width:100%;max-width:183px;height:auto;border:0"></td>
        </tr></table>
      </td></tr>
      <tr><td class="cs-pad cs-copy" style="padding:27px 36px 29px">
        <p style="margin:0 0 10px;color:#102f55;font-size:17px;line-height:24px;font-weight:700">Bună,</p>
        <div style="color:#334f70;font-size:16px;line-height:25px;word-break:break-word;overflow-wrap:anywhere">{$message}</div>
        {$detail}
        <p style="margin:22px 0 0;color:#102f55;font-size:15px;line-height:22px;font-weight:700">Echipa Cubis <span style="color:#0876e2">Shop</span></p>
      </td></tr>
      <tr><td class="cs-pad" style="padding:0 36px 23px">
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
    <!--[if mso]></td></tr></table><![endif]-->
    <p style="margin:19px 0 0;font-size:12px;line-height:18px;text-align:center;color:#70849b">
      <a href="https://cubisshop.ro/" style="color:#506c88;text-decoration:none;font-weight:600">cubisshop.ro</a>
      &nbsp;&nbsp;·&nbsp;&nbsp; <a href="https://cubisshop.ro/politica-de-confidentialitate" style="color:#506c88;text-decoration:underline">Politica de confidențialitate</a>
    </p>
    </td></tr></table>
    </body></html>
    HTML;
}
