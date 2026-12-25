<?php
declare(strict_types=1);

require_once __DIR__ . '/branding.php';

/** One immutable pair of public image URLs for each email, including product placeholders. */
final class CubisEmail
{
    private array $assets;

    public function __construct()
    {
        $this->assets = CubisBranding::emailAssets();
    }

    private static function escape(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    public function productPlaceholder(int $size): string
    {
        $side = (int)round($size * .62);
        $icon = self::escape($this->assets['icon']);
        return <<<HTML
        <table role="presentation" width="{$size}" align="center" cellpadding="0" cellspacing="0" style="width:{$size}px;background:#f1f7ff;border-radius:14px">
          <tr><td height="{$size}" align="center" valign="middle"><img src="{$icon}" width="{$side}" height="{$side}" alt="" style="display:block;border:0"></td></tr>
        </table>
        HTML;
    }

    public static function attachment(string $description): string
    {
        $description = self::escape($description);
        return <<<HTML
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:15px;border:1px solid #cfe4f5;border-radius:17px;background:#f0f8ff">
          <tr><td width="44" style="padding:14px 0 14px 15px">
            <span style="display:block;width:40px;height:40px;line-height:40px;text-align:center;border-radius:11px;background:#055ed6;color:#ffffff;font-size:12px;font-weight:700">PDF</span>
          </td><td style="padding:14px">
            <strong style="display:block;color:#062b5b;font-size:14px">Document atașat</strong>
            <span style="display:block;margin-top:3px;color:#4e6a89;font-size:13px;line-height:1.45">{$description}</span>
          </td></tr>
        </table>
        HTML;
    }

    /** Preview and status are plain text. The message and the contextual footer are rendered by the caller. */
    public function document(string $preview, string $status, string $content, string $footer = 'Ai nevoie de ajutor? Răspunde direct la acest mesaj.'): string
    {
        $preview = self::escape($preview);
        $status = self::escape($status);
        $logo = self::escape($this->assets['logo']);
        $icon = self::escape($this->assets['icon']);
        $width = $this->assets['wide'] ? 176 : 108;
        $mobileWidth = $this->assets['wide'] ? 132 : 88;
        return <<<HTML
        <!doctype html>
        <html lang="ro"><head>
        <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
        <meta name="x-apple-disable-message-reformatting"><title>Cubis Shop · {$status}</title>
        <style>
        :root{color-scheme:light only}
        body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
        table{border-spacing:0;mso-table-lspace:0pt;mso-table-rspace:0pt}
        img{border:0;outline:none;text-decoration:none}
        td,p,a,h1{overflow-wrap:anywhere}
        @media(max-width:600px){
          .cs-wrap{padding:10px 6px!important}
          .cs-shell{border-radius:20px!important}
          .cs-body{padding:18px 16px 21px!important}
          .cs-logo{width:{$mobileWidth}px!important}
          .cs-status{padding:6px 9px!important;font-size:11px!important;letter-spacing:0!important}
          .cs-title,.gt-title{font-size:28px!important;line-height:1.15!important;letter-spacing:-.8px!important}
          .cs-info td,.cs-document td{display:block!important;width:auto!important;border-left:0!important}
          .cs-document td{padding:15px!important}
          .cs-document .cs-details{padding:0 15px 15px!important;text-align:left!important}
          .cs-details div{display:inline-block!important;width:49%!important;vertical-align:top!important;margin:0!important}
          .cs-details span{font-size:11px!important;letter-spacing:.04em!important}
          .cs-details strong{margin-top:3px!important}
          .cs-info td{padding:10px 0!important}
          .gt-summary,.gt-timeline,.gt-client,.gt-order-card{padding:14px!important;border-radius:17px!important}
          .gt-next-icon{width:48px!important}
          .gt-next-copy{padding-left:10px!important}
          .gt-product-image{width:60px!important;height:60px!important}
          .gt-product-cell{width:74px!important}
          .cs-art{width:30%!important}
          .cs-hero{padding:18px 10px 18px 16px!important}
          .cs-code{font-size:26px!important;line-height:34px!important;letter-spacing:3px!important;padding-left:3px!important}
          .cs-contact{padding:11px 12px!important;font-size:13px!important}
        }
        </style></head>
        <body data-gt-email="light-v1" data-cubis-email="1" bgcolor="#eef5fc" style="margin:0;padding:0;background:#eef5fc;color:#092958;font:15px/1.5 'Segoe UI',Arial,sans-serif">
        <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">{$preview}</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#eef5fc"><tr><td class="cs-wrap" align="center" style="padding:30px 14px">
        <!--[if mso]><table role="presentation" width="660" align="center"><tr><td><![endif]-->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="cs-shell" bgcolor="#ffffff" style="width:100%;max-width:660px;table-layout:fixed;border-radius:26px;border:1px solid #d5e5f7;overflow:hidden;box-shadow:0 12px 40px rgba(9,58,120,.08)">
        <tr><td height="5" bgcolor="#087ff5" style="height:5px;font-size:0;line-height:0;background-image:linear-gradient(100deg,#0059dc,#058cf7 58%,#13c6dd)">&nbsp;</td></tr>
        <tr><td class="cs-body" style="padding:24px 32px 26px;color:#092958;font-family:'Segoe UI',Arial,sans-serif">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-bottom:1px solid #e1edf9">
          <tr><td width="52%" valign="middle" style="padding-bottom:18px">
            <a href="https://cubisshop.ro/" style="display:inline-block;text-decoration:none;vertical-align:middle;color:#082951;font-size:19px;font-weight:700">
              <img class="cs-logo" src="{$logo}" width="{$width}" alt="Cubis Shop" style="display:block;width:{$width}px;max-width:100%;height:auto;border:0">
            </a>
          </td><td align="right" valign="middle" style="padding:0 0 18px 6px">
            <span class="cs-status" style="display:inline-block;padding:7px 13px;border:1px solid #cce4ff;border-radius:24px;background:#eff7ff;color:#075bb9;font-size:12px;line-height:16px;font-weight:600">{$status}</span>
          </td></tr>
        </table>
        {$content}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;border-top:1px solid #e0ebf7">
          <tr><td width="40" valign="middle" style="padding-top:18px">
            <img class="cs-mark" width="30" height="30" src="{$icon}" alt="" style="display:block;border:0;border-radius:7px">
          </td><td valign="middle" style="padding-top:18px;color:#506986;font-size:12px;line-height:19px">
            <a href="https://cubisshop.ro/" style="text-decoration:none;font-size:13px;font-weight:700;color:#0a3566">Cubis Shop</a><br>{$footer}
          </td></tr>
        </table>
        </td></tr></table>
        <!--[if mso]></td></tr></table><![endif]-->
        </td></tr></table></body></html>
        HTML;
    }
}

/** SMTP also accepts HTML fragments. Already-rendered messages keep their original publication. */
function gtEmailLightDocument(string $html): string
{
    if (str_contains($html, 'data-cubis-email="1"')) return $html;
    if (preg_match('~<body\b[^>]*>(.*)</body>~is', $html, $match)) $html = $match[1];
    return (new CubisEmail())->document('Mesaj de la Cubis Shop', 'Cubis Shop', $html);
}
