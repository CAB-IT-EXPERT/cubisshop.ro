# API și chei · Cubis Shop

**Înainte de prima conectare** deschide în CRM **API și chei** pe calculator sau **Mai multe → API și chei** pe telefon. Ai nevoie de contul de administrator. Ecranul din aplicația locală folosește magazinul real. O modificare făcută printr-o cheie de aici poate ajunge imediat în magazin.

## Ce aleg pentru prima cheie?

| Ce vrei să faci | De unde începi | Ce primește aplicația |
| --- | --- | --- |
| Să afli ce ai de împachetat | **De împachetat** | Numărul comenzii, starea, metoda de livrare și produsele cu variante și cantități. Adresa, telefonul clientului și totalul rămân private. |
| Să pregătești produse cu fotografii | **Produse în lucru** | Citește categorii, producători, compatibilități și produse. Creează produse ascunse. |
| Să publici direct | **Produse în lucru**, apoi bifează și publicarea | Permite crearea unui produs vizibil. Pentru a publica ulterior o ciornă existentă bifează și editarea. |
| Să creezi și subcategorii | **Categorii, compatibilitate și producători** | Bifează citirea și crearea categoriilor. La creare se indică părintele. |
| Să urmărești stocul | **Aleg eu permisiunile → Baza de date · doar citire** | Alege produsele. Costurile și contactele clienților sunt în seturi separate. |
| Să începi cu toate drepturile | **Ready for AI** | Bifează tot ce oferă API-ul în acel moment, inclusiv publicare, date personale, plăți și ștergeri. Poți debifa orice înainte de generare. |

1. Dă cheii un nume ușor de recunoscut, cum ar fi „Pregătire colete”. Pentru o probă alege o zi.
2. Caută acțiunile dorite și apasă **Doar cele alese** înainte de confirmare. **Selectează tot** bifează toate secțiunile disponibile la momentul respectiv, inclusiv drepturile ascunse de căutare. Poți debifa individual, iar **Deselectează tot** golește selecția. Drepturile adăugate ulterior nu sunt acordate automat. Verifică și ce date conțin exporturile. Unele includ costuri sau date fiscale.
3. La generare sau înlocuire, **Copiază cheia** copiază doar cheia pentru setările private ale aplicației. **Copiază pentru AI** pune în clipboard adresa, cheia privată și instrucțiunile pentru un asistent care poate trimite cereri POST cu antet de autorizare. Oricine primește mesajul poate exercita drepturile cheii. Evită partajarea conversației. Aplicația nu trimite automat datele către vreun furnizor.
4. Folosește câte o cheie pentru fiecare automatizare. În istoric poți verifica ultimele 50 de evenimente. Pauza este reversibilă. Înlocuirea invalidează cheia veche. Revocarea este definitivă.

Numai administratorul poate genera și gestiona propriile chei în CRM. O cheie externă nu poate copia sau genera chei, crea administratori sau modifica un cont de administrator. Notele de recepție (NIR), anexele, istoricul achizițiilor din aceste documente și exporturile lor sunt excluse din API-ul de automatizări și MCP, inclusiv pentru cheile mai vechi. Produsele și furnizorii au în continuare permisiuni proprii.

### Cum copiez cheia mai târziu?

În **API și chei → Cheile mele**, alege **Copiază cheia privată** pe cardul unei chei active. Același administrator o poate copia pe telefon și pe calculator. Lista și istoricul arată doar începutul cheii. Pentru o cheie veche, aplicația cere o singură dată valoarea originală. Apasă **Salvează și copiază**. Dacă nu o mai ai, **Înlocuiește** va emite o cheie nouă după confirmare. Actualizează apoi conexiunile care foloseau vechea cheie. Revocarea elimină copia criptată.

La instalare aplică migrarea `shop-api/migrations/20261230_automation_private_keys.sql` înainte de API. Prima salvare creează fișierul privat `.cubis-automation-v1/master.key` în directorul părinte al rădăcinii site-ului. Păstrează o copie de siguranță a acestuia separat de baza de date, în afara zonei publice. Restaurarea copiilor criptate necesită atât baza, cât și acest fișier. Validarea cererilor REST și MCP continuă să folosească doar amprenta.

**Poate scrie în baza de date?** Da. Secțiunea „Baza de date · doar citire” permite consultarea unor seturi de date. Pentru modificări, acordă acțiunile din secțiunea dorită. De exemplu, `createProduct` adaugă produsul, `manageProductImages` permite fotografiile și `publishProducts` permite publicarea cu `is_active: true`. Pentru o comandă existentă, `packingList` arată ce trebuie pregătit, iar `updateOrder` permite modificarea stării. Verifică în **Istoric** dacă asistentul a executat acțiunea. Un răspuns JSON generat în chat nu dovedește că s-a salvat.

## Conectarea unui asistent

### Conectare prin MCP

În **API și chei → Cum conectez?**, apasă **Copiază adresa MCP**. Adresa este `https://cubisshop.ro/shop-api/mcp.php`. Se introduce în formularul pentru servere MCP. Dacă o deschizi ca pagină în browser, primești HTTP 405 deoarece instrumentele folosesc POST.

1. În **ChatGPT**, deschide **Pluginuri → Adaugă → Adaugă un server MCP personalizat**. Scrie „Cubis Shop”, lipește adresa și alege OAuth. La setările avansate alege înregistrarea dinamică a clientului (DCR). Verifică formularul, creează pluginul și conectează-l. Într-un chat nou tastează **@** și alege **Cubis Shop**. [Ghidul OpenAI](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)
2. În **Claude**, deschide **Plugins → Add → Add custom connector**. Introdu adresa la **Server URL** și apasă **Continue**. Verifică numele, OAuth și **Automatic registration (DCR)**. Apasă **Add**, apoi **Connect**. [Conectorii Claude](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)
3. În **Gemini**, dacă ai opțiunea **Settings → Connected Apps → Custom apps**, adaugă adresa și apasă **Next**. Conturile eligibile depind de regiune, limbă și setările contului. Dacă opțiunea lipsește, folosește importul din CRM. [Disponibilitatea publicată de Google](https://support.google.com/gemini/answer/17209137?hl=en-163)

La autorizare, verifică numele asistentului și domeniul `cubisshop.ro`. Introdu cheia în formularul Cubis și apasă **Conectează**. Aplicația primește un token. Permisiunile și starea cheii sunt verificate la fiecare apel. Poți suspenda sau revoca accesul din CRM.

Dacă o cerere directă eșuează cu „Could not resolve host” sau „Selected environment is unavailable”, autentificarea nu a fost verificată. În **Cum conectez?** apasă **Copiază mesajul de test** și trimite-l în conversația cu pluginul selectat. Confirmă că în **Istoric** apare „Verificarea permisiunilor” cu starea „Reușit” la ora testului.

Încearcă mai întâi „Folosește Cubis Shop și spune-mi dacă pot crea produse cu fotografii. Verifică doar permisiunile.” Instrumentul `cubis_permisii` descrie drepturile și acceptă un câmp opțional `operation`. Pentru citire există `cubis_citeste`, iar pentru modificări și generarea documentelor există `cubis_modifica`. Aceste instrumente primesc `operation` și, după caz, `params` și `data`, cu aceeași structură ca la REST. Serverul oferă doar instrumentele și operațiile permise de cheie.

### Produs nou din răspunsul AI

Într-un formular gol mergi la **Produse → Produs nou → Importă din răspunsul AI**. Apasă **Copiază instrucțiunile**. Trimite în chat instrucțiunile, informațiile și fotografiile în ordinea dorită. Precizează ce fotografii apar la fiecare opțiune și care este coperta ei. Copiază blocul JSON în CRM și apasă **Verifică răspunsul**. Selectează fotografiile originale în aceeași ordine și verifică miniaturile, prețurile și coperțile.

**Completează formularul** înlocuiește conținutul formularului cu o ciornă. Verifică datele și vizibilitatea înainte să salvezi. În acest flux nu ai nevoie de cheie. Marcajele `FILE_0`, `FILE_1` etc. leagă datele de fișierele alese în aplicație. Pentru apelurile directe REST sau MCP, fotografiile noi trebuie trimise efectiv conform exemplului de mai jos.

### Alte integrări

În editorul unui GPT cu acțiuni, importă [schema publică Cubis Shop](https://cubisshop.ro/shop-api/automation-openapi.php) și alege autentificarea prin cheie API de tip **Bearer**. Păstrează GPT-ul privat. Cine poate folosi o acțiune cu cheie comună poate utiliza accesul configurat pentru ea. [Documentația ChatGPT](https://developers.openai.com/api/docs/actions/authentication/)

Pentru un serviciu propriu, [clientul JavaScript](../scripts/cubis-automation.mjs) include descrierile instrumentelor și adaptoare pentru [OpenAI](https://developers.openai.com/api/docs/guides/function-calling/), [Claude](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview) și [Gemini](https://ai.google.dev/gemini-api/docs/function-calling). Aplicația păstrează secretul pe server, decide ce solicitări aprobă, execută apelul și trimite modelului numai rezultatul necesar. Verifică manual operațiile cu efect financiar, publicările, ștergerile și trimiterile de mesaje. O cheie creată în CRM nu conectează singură un cont AI și nu programează rapoarte.

## Prima probă dintr-o aplicație externă

Trimite cererile prin `POST` către `https://cubisshop.ro/shop-api/automation.php`, cu tipul `application/json` și antetul `Authorization: Bearer <cheia>`. Începe cu o citire.

```json
{"operation":"describe"}
```

Răspunsul conține numai drepturile cheii și câmpurile disponibile. Intrările de tip `scope` completează alte operații. Pentru apelurile obișnuite, `params` conține identificatori și filtre, iar `data` conține conținutul editat. Înainte de a modifica o fișă, citește versiunea curentă și păstrează câmpurile pe care nu vrei să le schimbi. Pentru „Despre noi” trimite și versiunea citită.

### Ce este de împachetat?

```json
{"operation":"packingList","params":{"offset":0}}
```

Lista conține comenzile noi, confirmate sau în pregătire care sunt plătite ori au ramburs în așteptare. Este situația curentă, fără predicții de livrare. Pentru un raport în fiecare dimineață, programează apelul în aplicația externă. Continuă de la `next_offset` până când devine `null`.

### Fotografii și opțiuni

Cu drepturile de creare sau editare și de gestionare a fotografiilor, poți folosi o galerie de maximum 12 fotografii JPG, PNG sau WebP și cel mult 60 de valori distincte pentru același atribut. O fotografie poate avea maximum 6 MB. Ține cont și de limita totală a cererii impusă de aplicația conectată și de server. Pentru produsele vizibile bifează și publicarea.

În `data.images` trimite câte un obiect cu `base64` și `alt_text` pentru fotografiile noi. Pentru cele păstrate folosește `id` și `alt_text`. Fiecare opțiune din `data.variants` poate avea propriile imagini.

În exemplul de mai jos, galeria produsului are cel puțin patru fotografii. Pozițiile încep de la zero. Opțiunea albastră folosește fotografiile 1, 2 și 3, cu fotografia 2 principală. Opțiunea roșie folosește fotografiile 4 și 3. Prima poză asociată devine coperta când nu o precizezi separat.

```json
[
  {"attribute":"Culoare","value":"Albastru","price":134.99,"image_indices":[0,1,2],"primary_image_index":1},
  {"attribute":"Culoare","value":"Roșu","price":158.50,"image_indices":[3,2]}
]
```

La editare, citește mai întâi `getProduct`. Păstrează `id` pentru fiecare opțiune. Poți folosi `image_ids` și `primary_image_id` pentru a schimba coperta fără să reîncarci pozele. Alege coperta din fotografiile asociate acelei opțiuni. Dacă modifici doar prețul, omite câmpurile foto și păstrează restul fișei. O listă goală elimină asocierile. Dacă trimiți lista opțiunilor, include-le pe toate, inclusiv cele păstrate. Când o opțiune are propriul SKU, trimite și `variant_warehouse_id` pentru verificarea în gestiunea SmartBill. Fără SKU propriu se folosește stocul produsului.

### Ce stoc am pentru un cod de produs?

```json
{"operation":"dataProducts","params":{"fields":["sku","name","stock_quantity"],"where":{"sku":"CS-213"},"limit":10}}
```

Poți alege câmpurile permise și filtre de egalitate. Seturile de date au cel mult 200 de rânduri pe pagină. Interogările SQL libere nu sunt acceptate. Pentru veniturile din comenzi, `salesSummary` grupează comenzile marcate ca plătite după data plasării, monedă și metoda de plată. Totalurile nu reprezintă un extras de cont sau decontările procesatorului.

### Exemplu Node.js din rădăcina proiectului

După ce ai configurat `CUBIS_API_KEY` în mediul privat al aplicației, exemplul afișează numai denumirile drepturilor disponibile.

```js
import { cubisClient } from './scripts/cubis-automation.mjs'
const client = cubisClient(process.env.CUBIS_API_KEY)
const { operations } = await client.call('describe')
console.table(operations.map(({ group, label }) => ({ group, label })))
```

## Dacă apare o eroare

| Răspuns | Ce verifici |
| --- | --- |
| 401 | Verifică dacă secretul este corect, activ, neexpirat și provine din contul de administrator activ. |
| 403 | Verifică permisiunea acțiunii și drepturile suplimentare, de exemplu cele pentru fotografii sau publicare. |
| 409 | Recitește versiunea curentă înainte de a salva. |
| 422 | Verifică numele și valorile câmpurilor permise de operație. |
| 429 | Verifică dacă s-a modificat cheia sau dacă s-au depășit cele 60 de cereri pe minut. Respectă intervalul din `Retry-After`. |

Dacă s-a întrerupt o operație de scriere, verifică mai întâi rezultatul în CRM. Retrimiterea automată poate dubla o înregistrare sau o acțiune.
