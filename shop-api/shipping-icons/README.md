# Iconițe pentru metodele de livrare

În aplicația desktop sau mobilă, deschide metoda de livrare și alege o iconiță din grupul **Livrare și curieri**. Alege **Fără fundal** sau **Alb**, apoi salvează metoda. Opțiunea **Camioneta implicită** elimină imaginea aleasă. O metodă fără imagine folosește automat camioneta din magazin.

## Fișiere și surse

| Furnizor | Materiale |
| --- | --- |
| FAN Courier | [Sigla FAN Courier](https://www.fancourier.ro/wp-content/uploads/2023/03/logo.svg) și [pictograma FANbox](https://www.fancourier.ro/wp-content/uploads/2023/04/FANbox.svg) |
| Cargus | [Kitul Cargus pentru clienți](https://www.cargus.ro/antreprenori/kit-logistic-digital-pentru-clienti/) pentru siglă, locker și punctul SHIP & GO |
| SAMEDAY | [Sigla din modulul de livrare](https://plugins.svn.wordpress.org/samedaycourier-shipping/trunk/assets/icon.png) și [varianta compactă](https://sameday.hu/app/themes/samedaytwo/public/images/logo/logo-mobile.png) |
| Poșta Română | [Sigla în culori](https://www.posta-romana.ro/cnpr-app/skins/images/logo/1%20POSTA%20-%20logo%20pozitiv.png) |

Celelalte pictograme, inclusiv variantele stilizate pentru lockere, sunt desenate în `shipping-icons.php`. Fișierele sunt locale. Afișarea în magazin nu depinde de disponibilitatea site-urilor curierilor.

## Integrare

Versiunea `2026122502` a schemei adaugă câmpurile `icon_key`, `icon_path` și `icon_background` în `shop_shipping_methods`. Actualizarea API-ului include `api.php`, `category-icons.php`, `shipping-icons.php` și imaginile din acest director. Migrarea se aplică separat prin procedura proiectului, înainte de salvarea metodelor cu noul API. Verificarea locală cu `php shop-api/tests/shipping_icons_test.php` folosește SQLite în memorie.
