# Cubis Shop · catalog și conversii

## Verificări în Google

- Contul magazinului este `shopcubis@gmail.com`. În [Search Console](https://search.google.com/search-console/sitemaps?resource_id=sc-domain%3Acubisshop.ro&authuser=shopcubis%40gmail.com) verifică sitemapurile paginilor și produselor. „Succes” confirmă citirea listei. Starea din index se vede separat, la verificarea URL-ului.
- [Raportul comenzilor](https://analytics.google.com/analytics/web/?authuser=shopcubis%40gmail.com#/analysis/a422033955p571718539/edit/HPdgb5WQSA6uNWthibnN8Q) folosește GA4 `571718539` și fluxul web `G-G53K8BVJED`. Grupează tranzacțiile după cod, dată, metoda de plată, sursa și campania sesiunii. Filtrul cere cel puțin o achiziție.
- „Total comenzi cu livrare și TVA” reprezintă suma brută comandată în lei. Venitul GA4 din achiziții folosește valoarea produselor după reduceri, fără TVA și livrare. La ramburs, comanda este raportată la acceptare, chiar dacă banii vor fi colectați mai târziu. Pentru card și portofele, pagina de confirmare verifică plata prin API. O sesiune de cumpărare cu consimțământ pentru statistici și revenirea pe pagina de confirmare a plății online sunt necesare pentru raportarea prin browser. Pentru încasările efective folosește evidența plăților din magazin.
- Evenimentele cheie sunt `purchase`, `add_to_cart`, `add_to_wishlist`, `begin_checkout`, `add_shipping_info`, `add_payment_info`, `phone_click`, `whatsapp_click`, `contact_email`, `contact_whatsapp` și `newsletter_signup`. Acțiunile de telefon și WhatsApp indică inițierea contactului. Trimiterea ulterioară în WhatsApp și preluarea apelului sunt externe.
- [Merchant Center](https://merchants.google.com/mc/products/sources?a=5945015747&authuser=shopcubis%40gmail.com) folosește contul `5945015747`. Sursa activă [Cubis Shop – Merchant API](https://merchants.google.com/mc/products/sources/detail?a=5945015747&afmDataSourceId=10807604048&authuser=shopcubis%40gmail.com) alimentează înregistrările gratuite în România. Importul programat al sursei XML `10808984425` este pus pe pauză. [Feedul XML](https://cubisshop.ro/google-products.xml) rămâne disponibil ca rezervă. Pentru aprobare verifică separat fila „Necesită atenție”.

## Operare Merchant API

Scripturile din `scripts/merchant/` rulează exclusiv în PHP CLI. În producție, `merchant-sync.php` și `merchant-api.php` sunt în `~/.cubisshop-merchant`, în afara domeniului. Directorul este privat (0700), iar fișierele de lucru sunt 0600. cPanel rulează la fiecare minut `umask 077; cd /home/cabitro/.cubisshop-merchant && /usr/local/bin/php merchant-sync.php --cron > last-run.log 2>&1`. Operațiile nu necesită schimbări în aplicațiile care scriu catalogul.

1. Proiectul [cubis-shop-merchant](https://console.cloud.google.com/apis/api/merchantapi.googleapis.com/metrics?project=cubis-shop-merchant&authuser=shopcubis%40gmail.com) are numărul `505987101195`. Contul de serviciu `catalog-sync@cubis-shop-merchant.iam.gserviceaccount.com` nu are roluri suplimentare în Google Cloud. În Merchant Center are rolul Administrator, păstrat la cererea titularului, cu dreptul de a gestiona inclusiv utilizatori și aplicații. Înregistrarea [registerGcp](https://developers.google.com/merchant/api/guides/quickstart/registration) cu `shopcubis@gmail.com` s-a efectuat deja. Nu repeta `php merchant-sync.php --register` la actualizări sau la rotația cheii.
2. Pentru reprovisionare, creează un director privat de lucru separat, denumit `.cubisshop-merchant`, în afara site-ului. Copiază acolo `merchant-key.php`, `merchant-sync.php` și `merchant-api.php`. Rulează o singură dată `php merchant-key.php --init`. Încarcă în [Google IAM](https://docs.cloud.google.com/iam/docs/keys-upload) exclusiv `public-certificate.pem`. Păstrează `service-account.json` numai pe serverul privat. Verifică noua cheie prin `php merchant-sync.php --verify` și caută `api_verified` în `check.json`. Înlocuiește atomic fișierul de autentificare activ, păstrând permisiunile și jurnalul. După verificarea accesului, retrage vechea cheie din IAM. Certificatul inițial expiră la **26 decembrie 2027**. Planifică rotația înainte de această dată.
3. Fișierul gol `api.enabled` din directorul privat activează trimiterea prin API. Nu porni manual importul XML cât timp API-ul este activ. O ofertă cu același identificator se poate muta între surse la import. Pentru revenire la XML redenumește `api.enabled`, așteaptă terminarea rulării curente, reia programarea XML și actualizează sursa. La întoarcerea pe API, oprește întâi programarea XML și păstrează o copie a jurnalului. Pentru a forța retrimiterea, resetează numai câmpul `sent` la 0 pe pozițiile deja trimise din `journal.json`, cu procesul oprit. Păstrează ID-urile din jurnal și operațiunile în așteptare. Reactivează apoi API-ul și verifică prin `--audit` că ofertele au revenit la sursa API.
4. `status.json` conține ora UTC, numărul eligibil, sincronizat și în așteptare. `awaiting_credentials` indică lipsa cheii, `awaiting_activation` așteaptă activarea, `current` înseamnă că modificările au fost acceptate de API. Google procesează și aprobă produsele separat. Păstrează `journal.json` pentru a putea retrage ulterior exact produsele exportate.
5. `php merchant-sync.php --dry-run` compară local catalogul cu jurnalul. `php merchant-sync.php --audit` citește ofertele procesate din Google, fără să modifice produsele, și salvează `audit.json`. Verifică ora raportului și compară `expected`, `on_source` și `matched`. Raportul separă diferențele de preț, disponibilitate, titlu, imagine sau adresă de pagină de starea aprobării pentru listări gratuite. Dacă procesul de sincronizare rulează deja, reia verificarea între două rulări.

Fiecare rulare compară o citire coerentă a catalogului cu ultimele valori acceptate. Produsele publicate sau modificate sunt trimise prin `productInputs:insert` cu un ID stabil. Dezactivările, arhivările și ștergerile elimină oferta prin `productInputs.delete`. Stocul zero actualizează disponibilitatea. Produsele fără imagine sau preț pozitiv nu sunt eligibile. Blocarea între rulări evită suprapunerile. Erorile sunt reluate cu pauze progresive, iar ofertele neschimbate se reînnoiesc după 20 de zile.

## Campanii pentru o singură categorie

În Google Ads, deschide grupurile de produse din Shopping sau grupurile de înregistrări din Performance Max. Subîmparte „Toate produsele” după „Tipul produsului”. Selectează ramura dorită și exclude grupul cu toate celelalte produse la fiecare nivel. Verifică și celelalte grupuri de elemente din campanie înainte de activare.

- Pentru toate trotinetele și accesoriile lor, păstrează grupul **TROTINETE ELECTRICE** cu toate produsele din interior.
- Pentru încărcătoare, continuă prin **Baterii și încărcătoare** până la **Încărcătoare**. Produsele noi din ramura selectată intră automat în grup după sincronizare și aprobare.
- Poți filtra și după etichete personalizate. Eticheta 0 este categoria principală, 1 este prima subcategorie, iar 2, 3 și 4 sunt nivelurile următoare. Pentru nume identice în ramuri diferite, restrânge întâi categoria părinte.

Magazinul reconstruiește ierarhia categoriilor active la fiecare sincronizare, inclusiv când se mută sau se redenumește un părinte. După o redenumire verifică filtrele din campaniile existente, care folosesc numele. La un produs cu mai multe ramuri, alege în administrare categoria principală după care vrei să faci reclamă. Google Ads folosește primul traseu din `productTypes`. În Merchant API și XML, ramurile suplimentare se transmit separat în limita a cinci trasee. Categoria standard Google rămâne separată.

Verificarea `--audit` compară și traseele și etichetele procesate de Google. `by_root` arată câte produse are fiecare categorie principală, iar `by_depth` le grupează după numărul de niveluri etichetate.

[Grupuri de produse](https://support.google.com/google-ads/answer/6275317?hl=ro) · [Tipul produsului](https://support.google.com/merchants/answer/6324406?hl=ro) · [Etichete personalizate](https://support.google.com/merchants/answer/6324473?hl=ro)

## Teste

Comenzile pornesc din rădăcina proiectului. Pentru testul web sunt necesare Playwright și Chrome. Opțiunea `--verify-gtag` descarcă scriptul public Google și interceptează local toate cererile Analytics, inclusiv comenzile simulate.

```text
php scripts/merchant/test-sync.php
php website/tests/cubis-discovery-test.php
node website/tests/ga4_browser_test.cjs --verify-gtag
node website/tests/stripe_wallets_browser_test.cjs
python website/tests/cubis-discovery-live.py
python scripts/package-cubis-storefront.py
```

Arhiva generată în `.codex-tmp` conține numai site-ul public și rutele sale. Folosește o copie de siguranță privată înainte de extragere în rădăcina domeniului. Verificarea live citește sitemapurile, API-ul public, feedul, paginile de produs și imaginile.
