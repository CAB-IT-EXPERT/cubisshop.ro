const fonts = require('./delivery-fonts.json');

const endpoint = 'https://cubisshop.ro/shop-api/automation.php';
const testMessage = 'Folosește doar instrumentul cubis_permisii din Cubis Shop. Verifică dacă pot crea produse, adăuga fotografii și publica. Nu modifica nimic. Dacă instrumentul lipsește, oprește-te și spune-mi.';
const aiMessage = key => [
  'Lucrează cu API-ul Cubis Shop prin cereri HTTP POST la ' + endpoint + '.',
  'Content-Type: application/json',
  'Authorization: Bearer ' + key,
  'Folosește cheia numai în acest antet, numai la această adresă. Nu o afișa în răspuns.',
  'Începe cu {"operation":"describe"} pentru a afla permisiunile și câmpurile disponibile. Execută numai ce îți cer.',
  'Formatul cererii este {"operation":"numeOperație","params":{},"data":{}}. La produse, imaginile se trimit în images, iar variantele folosesc image_indices și primary_image_index, numerotate de la 0.',
  'Raportează rezultatul primit de la API. Dacă nu poți trimite cereri POST, spune-mi și pregătește cererea JSON fără cheie, fără să pretinzi că ai executat-o.',
].join('\n');

// The editor never receives a session token and cannot choose an HTTP endpoint.
const intents = new Set(['list','create','edit','history','pause','resume','revoke','rotate','saveSecret']);
async function reply(message, api) {
  if (message?.source !== 'cubis-keys' || !Number.isSafeInteger(message.seq)) return null;
  const response = {source:'cubis-keys-app',seq:message.seq};
  try {
    if (message.type === 'copyApi' || message.type === 'copyMcp') {
      await api.copy(message.type === 'copyApi' ? endpoint : 'https://cubisshop.ro/shop-api/mcp.php');
      return {...response,value:{ok:true}};
    }
    if (message.type === 'copyTest') {
      await api.copy(testMessage);
      return {...response,value:{ok:true}};
    }
    if (message.type === 'copySaved') {
      const {id,revision} = message.body || {};
      if (typeof id !== 'string' || !Number.isSafeInteger(revision)) throw new Error('Reîncarcă lista cheilor.');
      const value = await api.automationKeys({intent:'copySecret', id, revision});
      if (!/^cubis_[a-f0-9]{64}$/.test(value?.secret)) throw new Error('Nu am putut prelua cheia. Reîncarcă lista.');
      // Copy via the host. A stored token must not be sent back to the editor.
      try { await api.copy(value.secret); }
      catch { throw new Error('Permite accesul la clipboard și încearcă din nou.'); }
      return {...response,value:{ok:true}};
    }
    if (message.type === 'copy' && /^cubis_[a-f0-9]{64}$/.test(message.text)) {
      await api.copy(message.forAi === true ? aiMessage(message.text) : message.text);
      return {...response,value:{ok:true}};
    }
    if (message.type !== 'request' || !intents.has(message.body?.intent)) return null;
    const value = await api.automationKeys(message.body);
    if (message.body.intent === 'list' && (!Array.isArray(value?.catalog) || !Array.isArray(value?.keys))) {
      throw new Error('Actualizează API-ul magazinului pentru a folosi cheile.');
    }
    if (message.body.intent === 'saveSecret') return {...response,value:{ok:true}};
    return {...response,value};
  } catch (error) {
    return {...response,error:error?.message || 'Cererea nu a putut fi finalizată. Verifică legătura cu magazinul.'};
  }
}

/*! ChatGPT, Claude and Gemini marks from @lobehub/icons-static-svg 1.107.0
MIT License

Copyright (c) 2023 LobeHub

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
const aiLogos = '<i><svg fill="currentColor" fill-rule="evenodd" height="1em" style="flex:none;line-height:1" viewBox="0 0 24 24" width="1em" xmlns="http://www.w3.org/2000/svg"><title>ChatGPT</title><path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z"></path></svg></i><i><svg height="1em" style="flex:none;line-height:1" viewBox="0 0 24 24" width="1em" xmlns="http://www.w3.org/2000/svg"><title>Claude</title><path d="M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z" fill="#D97757" fill-rule="nonzero"></path></svg></i><i><svg height="1em" style="flex:none;line-height:1" viewBox="0 0 24 24" width="1em" xmlns="http://www.w3.org/2000/svg"><title>Gemini</title><path d="M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z" fill="#3186FF"></path><path d="M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z" fill="url(#lobe-icons-gemini-0-_R_0_)"></path><path d="M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z" fill="url(#lobe-icons-gemini-1-_R_0_)"></path><path d="M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z" fill="url(#lobe-icons-gemini-2-_R_0_)"></path><defs><linearGradient gradientUnits="userSpaceOnUse" id="lobe-icons-gemini-0-_R_0_" x1="7" x2="11" y1="15.5" y2="12"><stop stop-color="#08B962"></stop><stop offset="1" stop-color="#08B962" stop-opacity="0"></stop></linearGradient><linearGradient gradientUnits="userSpaceOnUse" id="lobe-icons-gemini-1-_R_0_" x1="8" x2="11.5" y1="5.5" y2="11"><stop stop-color="#F94543"></stop><stop offset="1" stop-color="#F94543" stop-opacity="0"></stop></linearGradient><linearGradient gradientUnits="userSpaceOnUse" id="lobe-icons-gemini-2-_R_0_" x1="3.5" x2="17.5" y1="13.5" y2="12"><stop stop-color="#FABC12"></stop><stop offset=".46" stop-color="#FABC12" stop-opacity="0"></stop></linearGradient></defs></svg></i>';

function editorHtml() {
  return String.raw`<!doctype html>
<html lang="ro"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'">
<title>API și chei · Cubis Shop</title>
<style>
${fonts.style}
*{box-sizing:border-box}[hidden]{display:none!important}
:root{--ink:#112f52;--blue:#065edb;--muted:#516f8d;--line:#dce7f3;--soft:#edf5ff;--green:#00775b;--red:#b82e48;font:14px/1.5 Manrope,Arial,sans-serif;background:#f4f8fd;color:var(--ink);-webkit-text-size-adjust:100%}
body,h1,h2,h3,p{margin:0}body{overflow-wrap:anywhere}
main{width:min(1060px,100%);margin:auto;padding:20px 30px 38px}
h1{font-size:clamp(23px,3vw,30px);letter-spacing:-.04em;font-weight:750}
h2{font-size:18px;font-weight:730;letter-spacing:-.03em}h3{font-size:15px;letter-spacing:-.01em}p,small{color:var(--muted)}small{font-size:12px;display:block}
strong,b{font-weight:700}svg{width:19px;height:19px;flex-shrink:0;vertical-align:middle}
button,input,select{font:inherit;color:inherit;touch-action:manipulation}
button,.button{background:white;border:1px solid var(--line);font-size:13px;font-weight:680;cursor:pointer;min-height:40px;padding:8px 14px;display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:11px;transition:background .16s,box-shadow .16s,color .16s}
button:hover{background:#f1f7ff;color:var(--blue)}button:active{transform:translateY(1px)}:focus-visible{outline:3px solid #6ab4ff;outline-offset:3px}
button.primary{color:white;background:linear-gradient(112deg,#1178ee,#0554d7);border:0;box-shadow:0 5px 13px #0065df26}button.primary:hover{box-shadow:0 5px 16px #0664d949}
button.plain{color:var(--blue);background:transparent;border-color:transparent;padding-inline:5px}
button.danger{color:var(--red)}button[disabled]{opacity:.5;pointer-events:none}
.row,.split,.actions,nav{display:flex;align-items:center;gap:12px}.split,nav{justify-content:space-between}.row>*,.split>*{min-width:0}.actions{gap:7px;flex-wrap:wrap}
nav{margin-bottom:14px}nav button{min-height:36px}.box{border:1px solid var(--line);background:#fff;border-radius:18px;padding:20px;box-shadow:0 4px 15px #1a4f8605}
.mark{width:42px;height:42px;display:inline-flex;align-items:center;justify-content:center;flex:none;border-radius:13px;background:var(--soft);color:var(--blue)}.mark svg{width:22px;height:22px}
header{margin-bottom:24px}header.box{position:relative;overflow:hidden;padding:24px;background:radial-gradient(ellipse at right top,#cdf6ff,transparent 58%),linear-gradient(130deg,#fff 28%,#e0efff);border-color:#d1e4fa}
header .mark{background:#075ed8;color:#fff;box-shadow:0 6px 16px #126be62b;width:52px;height:52px;border-radius:16px}
header .mark svg{width:26px;height:26px}header p{max-width:550px;margin-top:3px}
.section{margin:22px 0 11px}.section h2{display:flex;gap:9px;align-items:center}
.bulk{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.bulk .actions{margin-left:auto}
.bulk button{min-height:38px;padding:8px 11px;gap:7px}
.bulk [data-do=all]{color:var(--blue);border-color:#bdd9ff;background:#f2f8ff}
.bulk [data-do=all]:hover{background:#e5f1ff}
.bulk [data-do=all]:disabled{color:var(--green);background:#e6f9f4;border-color:#a6e2d3;opacity:1}
.bulk button svg{width:17px;height:17px}
.reviewList{border:1px solid var(--line);border-radius:13px;margin:12px 0;overflow:auto;max-height:34vh;overscroll-behavior:contain}
.reviewList details+details{border-top:1px solid var(--line)}
.reviewList summary{display:flex;align-items:center;gap:6px;padding:10px 12px;font-size:13px;font-weight:650;cursor:pointer;background:#f7fbff;list-style:none}
.reviewList summary::-webkit-details-marker{display:none}
.reviewList summary svg{width:15px;height:15px;color:var(--blue)}
.reviewList details[open] summary svg{transform:rotate(90deg)}
.reviewList .record{margin:0 12px}
.reviewList .tag{margin-left:auto}
@media(max-width:520px){.section.bulk{gap:7px}.bulk .actions{display:grid;grid-template-columns:1fr 1fr;width:100%;gap:6px}.section.bulk button{padding:8px 3px;min-height:42px;font-size:13px}.section.bulk button svg{width:15px}.dock strong{font-size:13px}}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
@media(min-width:945px){.grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.template[data-do=preset3]{background:linear-gradient(130deg,#fff 20%,#eff9ff);border-color:#b9dafc}
.template[data-do=preset3]:hover{border-color:#499efa}
.mark.ai{position:relative;width:52px;height:46px;background:transparent;color:#142c40}
.ai i{display:grid;place-items:center;position:absolute;border-radius:50%;background:#fff;box-shadow:0 1px 5px #163f7524;border:1px solid #e1edf9;width:25px;height:25px}
.ai i svg{width:17px;height:17px}.ai i:first-child{top:-3px;left:calc(50% - 12.5px)}
.ai i:nth-child(2){bottom:0;left:0}.ai i:nth-child(3){bottom:0;right:0}
.ai i:last-child{left:calc(50% - 9px);top:16px;width:18px;height:18px;background:#06876d;color:white;border:2px solid white}
.ai i:last-child svg{width:12px;height:12px;stroke-width:3}
@media(max-width:680px){.template .mark.ai{transform:scale(.88);transform-origin:left center}}
.ai-copy{width:100%;margin:12px 0 6px}
.group .data-note{margin:0 16px 10px;font-size:13px}
.template{text-align:left;align-items:stretch;flex-direction:column;justify-content:start;padding:17px;border-radius:16px;gap:5px;font-weight:500;box-shadow:0 3px 13px #082c5805}
.template:hover{background:white;border-color:#94c8fb;box-shadow:0 6px 20px #2c77c516}.template .split{color:var(--blue);margin-bottom:6px}.template strong{font-size:15px}
.teal{background:#e2f9f4;color:#008369}.navy{color:#335488;background:#ecf0fc}
.tag{display:inline-flex;gap:6px;align-items:center;font-size:12px;line-height:20px;padding:2px 9px;border-radius:20px;background:var(--soft);color:var(--blue);font-weight:650;white-space:nowrap;flex-shrink:0}
.ok{color:var(--green);background:#e4f8f2}.warn{background:#fff3de;color:#975500}.off{color:#53647d;background:#edf1f6}
.key{margin:10px 0}.key .split{flex-wrap:wrap}.key h3{font-size:16px}.key .actions{margin-top:14px;border-top:1px solid var(--line);padding-top:12px}.meta{display:flex;gap:6px 16px;flex-wrap:wrap;font-size:12px;color:var(--muted);margin-top:12px}
.empty{border:1px dashed #bbd4ed;background:#ffffffb8;border-radius:16px;padding:18px;gap:14px}
.hint{background:#e7f2ff;color:#315d93;font-size:13px;padding:13px 15px;border-radius:13px;margin:14px 0;display:flex;gap:10px;align-items:flex-start}
.notice{color:#944715;background:#fff2df}.error{background:#ffedf1;color:var(--red)}
#feedback:empty{display:none}#feedback{position:sticky;top:8px;z-index:6;box-shadow:0 4px 14px #22406a14}
label.field{display:grid;gap:6px;color:#2d4d70;font-size:13px;font-weight:650}
input:not([type=checkbox]),select{min-height:44px;border:1px solid #ccdcef;background:#fbfdff;border-radius:10px;padding:8px 12px;width:100%;font-weight:500;font-size:14px;min-width:0}
input[type=checkbox]{appearance:auto;width:20px;height:20px;accent-color:var(--blue);flex-shrink:0;margin:0;cursor:pointer}
.fields{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:14px}
.filter{display:flex;align-items:center;position:relative;flex:1}.filter svg{position:absolute;left:13px;color:var(--muted)}.filter input[type=search]{padding-left:41px;background:white}
.tools{margin:12px 0;gap:8px}.tools button.active{background:#e1efff;color:var(--blue);border-color:#97bdff}
.group{margin:9px 0;padding:0;overflow:hidden;border-radius:15px}
.group>button{width:100%;background:#fff;min-height:58px;border:none;border-radius:0;text-align:left;justify-content:space-between;padding:11px 15px;font-size:14px}
.group>button:hover{background:#f7fbff}.group .mark{width:34px;height:34px;border-radius:10px}.group .mark svg{width:18px;height:18px}
.group .arrow{color:var(--muted)}.group.open .arrow{transform:rotate(90deg)}
.choice{display:flex;align-items:flex-start;gap:11px;cursor:pointer;padding:12px 17px;border-top:1px solid #e8eef6;font-size:13px;font-weight:550}
.choice:has(input:checked){background:#f0f7ff;color:#0a509f}.choice:hover{background:#f5faff}
.choice .risk{color:#a6610b;width:16px;height:16px;margin-left:auto;margin-top:2px}.choice small{margin-top:3px;font-size:11px;font-weight:500}
.dock{position:sticky;bottom:0;padding:13px 16px calc(13px + env(safe-area-inset-bottom));margin:15px 0 0;background:#fffffffa;box-shadow:0 -6px 22px #11355b0b;border:1px solid var(--line);border-radius:16px}
.dock strong{color:var(--blue)}.dock .primary{min-height:44px}
dialog{background:white;border-radius:20px;border:1px solid var(--line);padding:22px;color:var(--ink);width:min(480px,94vw);max-height:88vh;box-shadow:0 24px 80px #04295b40}
dialog::backdrop{background:#09284863;backdrop-filter:blur(4px)}dialog p{margin:12px 0}dialog .actions{justify-content:flex-end;margin-top:16px}dialog .choice{padding:10px 0}
code,pre{font:13px/1.6 Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;background:#f1f6fd;color:#234c78;padding:9px;border-radius:9px;display:block;margin:8px 0}pre{user-select:text}
.record{padding:10px 0;border-bottom:1px solid var(--line);font-size:13px}.record:last-child{border:0}.guide h3{margin:18px 0 4px}
#token{font-family:monospace;background:#eff6ff}body.busy button,body.busy input{pointer-events:none}body.busy{cursor:progress}
@media(min-width:850px){.choice{font-size:14px}.groupRows{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.groupRows .choice:nth-child(even){border-left:1px solid var(--line)}}
@media(max-width:680px){main{padding:10px 12px 24px}header.box{padding:17px;align-items:stretch;flex-direction:column}.box:not(.group){padding:15px}.grid,.fields{grid-template-columns:1fr;gap:9px}.template{padding:13px;gap:1px;display:grid;grid-template-columns:44px minmax(0,1fr) 16px;align-items:center;column-gap:11px}.template .split{display:contents}.template .mark{grid-row:1/3;grid-column:1}.template .split>svg{grid-column:3;grid-row:1/3}.template strong,.template small{grid-column:2}.section{margin-top:18px}header .mark{width:43px;height:43px}header p{font-size:13px}nav{margin-bottom:8px}.key .actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.key .actions button{padding:9px 5px;gap:6px;font-size:13px}.key .actions button:last-child:nth-child(odd){grid-column:1/-1}.tools{flex-wrap:wrap}.tools .filter{flex-basis:100%}.tools button{width:100%;min-height:35px}.group>button{padding:10px 11px}.choice{padding:13px 12px}.dock{margin-inline:-5px;padding:11px 12px calc(11px + env(safe-area-inset-bottom));gap:8px}.dock button{padding-inline:10px}input:not([type=checkbox]),select{font-size:16px}.dock small{font-size:11px}.key .mark{display:none}.key .split{gap:8px}.key .row{max-width:100%}dialog{padding:17px}.section h2{font-size:17px}.section button{padding:4px;gap:4px}.group .row{gap:8px}.group .tag{padding:1px 7px}.key .actions button svg{width:16px}.key .actions button.danger{flex-basis:100%}}
.api-address{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:2px 10px;margin:14px 0 0;padding:9px 10px 9px 14px;border:1px solid #dceaf9;border-radius:12px;background:#f5f9fe}
.api-address strong{font-size:12px;color:#426488}
.api-address code{margin:0;padding:0;background:transparent;font:600 13px/1.5 Manrope,Arial,sans-serif;color:#123e70;user-select:all;overflow-wrap:anywhere}
.api-address button{grid-area:1/2/3/3;color:#075dcc;border-color:#cfdef0;min-width:164px}
.api-address button.done{color:var(--green);border-color:#afe7d4;background:#e6faf4}
dialog .api-address{margin:12px 0}
@media(max-width:680px){.api-address{padding:4px 10px 10px;gap:0 4px}.api-address button{grid-row:1;min-width:0;min-height:44px;background:transparent;border:none;padding:4px;gap:5px;font-size:12px}.api-address code{grid-column:1/-1;font-size:clamp(12px,3.35vw,13px)}}
dialog .api-address button{grid-row:1;min-width:0;min-height:40px;padding:4px 6px;font-size:12px}
dialog .api-address code{grid-column:1/-1}
.key .actions .saved-copy{color:#075dcc;background:#eff7ff;border-color:#c3dfff;min-width:192px}
.key .actions .saved-copy:hover{background:#e1f0ff;border-color:#8dc2fe}
.key .actions .saved-copy.done{color:#00765c;background:#e6faf4;border-color:#afe7d4}
dialog .guide .test-message{display:block;color:#0b4a9e;background:#f1f7ff;padding:12px;border-radius:12px;font-size:13px;margin:9px 0}
dialog .error{padding:10px;border-radius:10px}
@media(max-width:680px){.key .actions .saved-copy{grid-column:1/-1;min-width:0}.key .actions button{min-height:44px}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
</style></head>
<body><main><nav><button id="back" class="plain">Înapoi</button><button id="guide">Cum conectez?</button></nav>
<div id="feedback" role="status" aria-live="polite"></div><div id="view"><div class="box">Se încarcă lista cheilor…</div></div></main>
<dialog id="modal" aria-labelledby="modalHeading"></dialog>
<script>
'use strict';
const $=id=>document.getElementById(id);
const view=$('view'),modal=$('modal'),feedback=$('feedback');
const paths={
 key:'M21 8a5 5 0 1 0-9.65 1.84L3 18.2V22h4v-3h3v-3h2l3.1-3.1A5 5 0 0 0 21 8ZM17 7h.01',
 copy:'M9 9h12v12H9zM15 5V3H3v12h2',back:'M19 12H5m7-7-7 7 7 7',
 right:'m9 6 6 6-6 6',plus:'M5 12h14M12 5v14',check:'m5 12 4 4 10-10',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5m0-9v.3',
 package:'m3 7 9-5 9 5v10l-9 5-9-5V7Zm0 0 9 5 9-5M12 12v10M7 5l9 5v4',
 tag:'M3 3h10l9 9-10 10-9-9V3ZM8 8h.1',
 tune:'M4 6h5m5 0h6M4 18h10m5 0h1M9 3v6h5V3zM14 15v6h5v-6z',
 shield:'M12 2 4 5v6c0 5 3 8 8 11 5-3 8-6 8-11V5zM9 12l2 2 4-5',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 search:'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2 6 6 6',
 history:'M3 5v5h5m-5 0a9 9 0 1 1 2 8M12 7v5l3 2',
 pause:'M7 5v14M17 5v14',play:'M6 4v16l13-8Z',close:'M6 6l12 12M6 18 18 6',
 trash:'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15m-9 4v6m4-6v6',
 edit:'m3 16 13-13 5 5L8 21H3ZM13 6l5 5',
 refresh:'M20 5v5h-5m5 0a8 8 0 1 0-2 8',book:'M12 6v15M3 4q5-2 9 2 4-4 9-2v15q-4-2-9 2-4-4-9-2Z',
 users:'M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM3 20v-1a7 6 0 0 1 14 0v1M17 4q5 3 0 6m2 3q4 2 3 7',
 download:'M4 16v5h16v-5M12 3v13m-5-5 5 5 5-5',
 database:'M3 6a9 4 0 1 0 18 0 9 4 0 1 0-18 0ZM3 6v12a9 4 0 0 0 18 0V6M3 12a9 4 0 0 0 18 0',
 wallet:'M4 7h16v14H4a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3h12v4M21 11h-7v6h7z',
 file:'M6 2h8l5 5v15H5V2ZM14 2v6h5M9 12h6m-6 5h4'
};
const icon=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(paths[name]||paths.file)+'"/></svg>';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const mark=(name,color='')=>name==='ai'?'<span class="mark ai" aria-label="ChatGPT, Claude și Gemini" role="img">'+${JSON.stringify(aiLogos)}+'<i>'+icon('check')+'</i></span>':'<span class="mark '+color+'">'+icon(name)+'</span>';
const btn=(id,label,pic,style='')=>'<button type="button" class="'+style+'" data-do="'+id+'">'+(pic?icon(pic):'')+esc(label)+'</button>';
const hint=(message,style='')=>'<div class="hint '+style+'">'+icon('info')+'<span>'+esc(message)+'</span></div>';
const tag=(label,style='')=>'<span class="tag '+style+'">'+esc(label)+'</span>';
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const date=raw=>raw?new Date(raw.replace(' ','T')+'Z').toLocaleString('ro-RO',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'';
const presets=[
 ['package','De împachetat','Produse, cantități și livrare. Fără nume, adrese sau sume.',['packingList'],'teal'],
 ['tag','Produse în lucru','Citește catalogul și creează produse cu poze. Tu alegi când le publici.',['listCategories','listManufacturers','listBrands','listProductOptions','getProduct','createProduct','manageProductImages'],''],
 ['tune','Aleg eu permisiunile','Pornești fără acces. Alegi exact ce poate face aplicația.',[],'navy'],
 ['ai','Ready for AI','Toate permisiunile bifate, inclusiv publicare, comenzi, plăți și datele clienților.',null]
];
let keys=[],catalog=[],draft=null,selectedOnly=false,expanded=new Set(),pending=null,seq=0,secret='',busy=false;
const send=message=>{
 const packet={source:'cubis-keys',...message};
 if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify(packet));
 else window.parent.postMessage(packet,'*');
};
function receive(event){
 if(!window.ReactNativeWebView && event.source!==window.parent)return;
 let msg=event.data;
 if(typeof msg==='string'){try{msg=JSON.parse(msg)}catch{return}}
 if(msg?.source!=='cubis-keys-app')return;
 if(msg.type==='back'){back();return}
 if(!pending||msg.seq!==pending.seq)return;
 const p=pending;pending=null;clearTimeout(p.timer);
 if(msg.error)p.reject(new Error(msg.error));else p.resolve(msg.value);
}
window.addEventListener('message',receive);document.addEventListener('message',receive);
function request(body,copy=false){
 return new Promise((resolve,reject)=>{
  const id=++seq;
  const timer=setTimeout(()=>{if(pending?.seq===id){pending=null;reject(new Error('Nu am primit răspuns. Reîncarcă lista înainte de a repeta acțiunea.'))}},30000);
  pending={seq:id,resolve,reject,timer};
  const command={api:'copyApi',mcp:'copyMcp',test:'copyTest',saved:'copySaved'}[copy];
  if(command){
   send({type:command,seq:id,body});
  }else send(copy?{type:'copy',seq:id,text:secret,forAi:copy==='ai'}:{type:'request',seq:id,body});
 });
}
function notify(text,bad=false){
 feedback.className=text?'hint '+(bad?'error':''):'';
 feedback.textContent=text;
 if(text&&bad)window.scrollTo(0,0);
}
async function run(fn){
 if(busy)return;
 busy=true;notify('');document.body.classList.add('busy');view.setAttribute('aria-busy','true');
 try{await fn()}catch(err){
  if(modal.open) {const msg=modal.querySelector('.error')||document.createElement('p');msg.className='error';msg.setAttribute('role','alert');msg.textContent=err.message;modal.append(msg)}
  else notify(err.message,true);
 }finally{busy=false;document.body.classList.remove('busy');view.removeAttribute('aria-busy')}
}
function dialog(title,content,iconName='info'){
 modal.innerHTML='<div class="split"><div class="row">'+mark(iconName)+'<h2 id="modalHeading">'+esc(title)+'</h2></div>'+btn('close','Închide','','plain')+'</div>'+content;
 if(!modal.open)modal.showModal();
}
function closeDialog(){
 const refresh=!!secret;secret='';confirmAction=null;modal.close();modal.replaceChildren();
 delete modal.dataset.key;
 if(refresh)run(()=>load('Cheia a fost actualizată.'));
}
modal.addEventListener('cancel',e=>{e.preventDefault();if(!busy)closeDialog()});
function back(){
 if(busy)return;
 if(modal.open){closeDialog();return}
 if(draft){dialog('Renunți la editare?','<p>Modificările nesalvate se vor pierde.</p><div class="actions">'+btn('close','Continuă editarea')+btn('discard','Renunță','','danger')+'</div>');return}
 send({type:'back'});
}
function apiAddress(){
 return '<div class="api-address"><strong>Adresă API</strong><code>${endpoint}</code>'+btn('copyApi','Copiază adresa','copy')+'</div>';
}
function guide(){
 dialog('Cum conectez o aplicație?', '<section class="guide"><h3>1. Alege ce poate face</h3><p>Generează câte o cheie pentru fiecare automatizare. Pentru lista de mâine, folosește modelul „De împachetat” și programează citirea în aplicația ta.</p>'+
 '<h3>2. Conectare prin MCP</h3><code>https://cubisshop.ro/shop-api/mcp.php</code>'+btn('copyMcp','Copiază adresa MCP','copy')+
 '<p>În ChatGPT deschide Pluginuri → Adaugă un server MCP personalizat. În Claude mergi la Plugins → Add → Add custom connector. În Gemini caută Connected Apps → Custom apps, dacă apare în contul tău. Alege OAuth și înregistrare automată (DCR). Introdu cheia în pagina Cubis.</p>'+
 '<h3>Verifică legătura în ChatGPT</h3><p>Într-o conversație nouă tastează <b>@</b> și alege <b>Cubis Shop</b>. Trimite mesajul de mai jos, apoi verifică în Istoric dacă apare „Verificarea permisiunilor” la ora testului.</p>'+
 '<span class="test-message">${testMessage}</span>'+btn('copyTest','Copiază mesajul de test','copy')+
 '<p>Dacă primești „Could not resolve host” sau „Selected environment is unavailable”, încearcă prin pluginul Cubis Shop. Cererea directă nu a ajuns la verificarea cheii.</p>'+
 '<h3>Fără conector</h3><p>În Produse → Produs nou → Importă din răspunsul AI găsești instrucțiunile de trimis în chat. Lipești răspunsul, alegi fotografiile și verifici ciorna înainte de salvare.</p>'+
 '<h3>Conectare directă prin API</h3><p>„Copiază pentru AI” include adresa, cheia și instrucțiunile. Oricine primește mesajul poate folosi toate drepturile cheii. Pentru o aplicație externă folosește Bearer și schema de mai jos.</p>'+
 '<code>https://cubisshop.ro/shop-api/automation-openapi.php</code>'+
 '<h3>3. Verifică legătura</h3><p>Asistentul sau aplicația trebuie să poată trimite cereri HTTP POST cu date JSON și antetul Authorization de tip Bearer. Începe cu această cerere.</p>'+
 apiAddress()+'<pre>{"operation":"describe"}</pre><p>Primești doar operațiile permise. Verifică accesările în Istoric. Poți opri cheia oricând.</p></section>','book');
}
function card(k){
 const state=k.revoked_at?['Revocată','off']:k.expired?['Expirată','warn']:k.enabled?['Activă','ok']:['În pauză','warn'];
 const meta=[k.token_hint+'••••',k.grants.length+(k.grants.length===1?' permisiune':' permisiuni'),k.revoked_at?'Revocată pe '+date(k.revoked_at):k.expires_at?'Expiră pe '+date(k.expires_at):'Fără expirare',k.last_used_at?'Ultima folosire '+date(k.last_used_at):'Nefolosită'];
 return '<article class="key box" data-key="'+esc(k.id)+'"><div class="split"><div class="row">'+mark('key')+'<h3>'+esc(k.name)+'</h3></div>'+tag(...state)+'</div><div class="meta">'+meta.map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>'+apiAddress()+'<div class="actions">'+
 (!k.revoked_at&&!k.expired&&k.enabled&&typeof k.has_copy==='boolean'?btn('copySaved','Copiază cheia privată','copy','saved-copy'):'')+
 (k.revoked_at?'':btn('edit','Editează','edit')+(k.expired?'':btn(k.enabled?'pause':'resume',k.enabled?'Pauză':'Reactivează',k.enabled?'pause':'play'))+btn('rotate','Înlocuiește','refresh'))+
 btn('history','Istoric','history')+(k.revoked_at?'':btn('revoke','Revocă','trash','danger'))+'</div></article>';
}
function home(){
 draft=null;notify('');
 view.innerHTML='<header class="box split"><div class="row">'+mark('key')+'<div><h1>API și chei</h1><p>Conectează un asistent AI sau altă aplicație la magazin. Tu alegi ce poate vedea și ce poate schimba.</p></div></div>'+btn('preset2','Cheie nouă','plus','primary')+'</header>'+
 '<div class="section"><h2>Cu ce vrei să începi?</h2></div><div class="grid">'+presets.map(([pic,title,desc,_,color],i)=>'<button data-do="preset'+i+'" class="template"><span class="split">'+mark(pic,color)+icon('right')+'</span><strong>'+esc(title)+'</strong><small>'+esc(desc)+'</small></button>').join('')+'</div>'+
 '<div class="section split"><h2>Cheile mele '+tag(keys.length)+'</h2>'+btn('refresh','Reîncarcă','refresh','plain')+'</div>'+
 (keys.length? keys.map(card).join(''):'<div class="row empty">'+mark('shield','teal')+'<div><h3>Nicio cheie creată</h3><p>Alege un model de mai sus. Poți verifica toate permisiunile înainte de generare.</p></div></div>');
 window.scrollTo(0,0);
}
async function load(message){
 try{
 const result=await request({intent:'list'}); keys=result.keys;catalog=result.catalog;
 home();if(message)notify(message);
 }catch(e){view.innerHTML='<div class="box">'+btn('refresh','Încearcă din nou','refresh')+'</div>';throw e}
}
function edit(k,preset=2){
 const [,title,,defaults]=presets[preset];
 draft={key:k,grants:new Set(k?.grants ?? defaults ?? catalog.map(x=>x.id))};
 selectedOnly=false;expanded=new Set();notify('');
 view.innerHTML='<header><h1>'+(k?'Editează cheia':'Cheie nouă')+'</h1><p>Dă-i un nume pe care îl vei recunoaște în lista de acces.</p></header>'+
 '<div class="fields box"><label class="field">Numele cheii<input id="name" maxlength="90" autocomplete="off" placeholder="Ex. Asistent pentru catalog" value="'+esc(k?.name||(preset===2?'':title))+'"></label><label class="field">Durata accesului<select id="days">'+
 (k?'<option value="">Păstrează termenul actual</option>':'')+[[1,'O zi'],[7,'7 zile'],[30,'30 de zile'],[90,'90 de zile'],[365,'Un an'],[0,'Fără expirare']].map(([d,t])=>'<option value="'+d+'" '+(!k&&d===90?'selected':'')+'>'+t+'</option>').join('')+'</select></label></div>'+
 '<div class="section bulk"><h2>Ce poate face?</h2><div class="actions">'+btn('all','Selectează tot','check')+btn('clear','Deselectează tot')+'</div></div>'+
 '<p id="allInfo">„Selectează tot” include toate cele '+catalog.length+' de permisiuni, chiar și pe cele ascunse de căutare. Lacătul indică drepturile sensibile.</p>'+
 '<div class="row tools"><label class="filter">'+icon('search')+'<input autocomplete="off" aria-label="Caută o permisiune" type="search" id="search" placeholder="Caută produse, facturi, bannere…"></label>'+btn('selected','Doar cele alese','check')+'</div>'+
 '<div id="groups"></div><div class="dock split"><div id="count" aria-live="polite"></div>'+btn('review',k?'Verifică și salvează':'Verifică și creează','right','primary')+'</div>';
 view.querySelector('[data-do="all"]').setAttribute('aria-describedby','allInfo');
 $('search').oninput=renderGroups;
 $('groups').onchange=e=>{
  const id=e.target.dataset.grant;if(!id)return;
  if(e.target.checked)draft.grants.add(id);else draft.grants.delete(id);
  if(selectedOnly){renderGroups();return}
  refreshCount();const part=e.target.closest('.group');
  const group=catalog.find(c=>c.id===id).group;
  part.querySelector('.tag').textContent=groupCount(group);
 };
 renderGroups();window.scrollTo(0,0);
}
const chosen=()=>catalog.filter(x=>draft.grants.has(x.id));
const groupCount=g=>{const all=catalog.filter(x=>x.group===g);return all.filter(x=>draft.grants.has(x.id)).length+' / '+all.length};
function refreshCount(){
 const items=chosen(), total=items.length, sensitive=items.filter(x=>x.sensitive).length;
 const all=view.querySelector('[data-do="all"]');
 all.disabled=total===catalog.length;
 view.querySelector('[data-do="clear"]').disabled=!draft.grants.size;
 $('count').innerHTML='<strong>'+total+(total===1?' drept ales':' drepturi alese')+'</strong><small>'+(sensitive?sensitive+' cu acces sensibil':'Fără drepturi sensibile')+'</small>';
 view.querySelector('[data-do="review"]').disabled=!total;
}
function renderGroups(){
 const q=norm($('search').value.trim());
 const items=catalog.filter(x=>(!selectedOnly||draft.grants.has(x.id))&&norm([x.label,x.id,x.group,...(x.fields||[])].join(' ')).includes(q));
 const names=Array.from(new Set(catalog.map(x=>x.group)));
 const pics=['tag','package','package','wallet','tune','download','users','file','file','shield','package','file','users','database'];
 const html=names.map((group,i)=>{
  const rows=items.filter(x=>x.group===group);
  if(!rows.length)return '';
  const open=expanded.has(group)||!!q||selectedOnly;
  return '<section class="box group '+(open?'open':'')+'"><button type="button" aria-expanded="'+open+'" data-do="group" data-group="'+esc(group)+'"><span class="row">'+mark(pics[i])+'<span>'+esc(group)+'</span></span><span class="row">'+tag(groupCount(group))+'<span class="arrow">'+icon('right')+'</span></span></button>'+
  (open&&rows.some(x=>x.fields)?'<p class="data-note">Aici alegi ce date poți consulta direct. Pentru adăugări și modificări, bifează acțiunile din secțiunea dorită, de exemplu „Produse și imagini” sau „Comenzi și împachetare”.</p>':'')+
  (open?'<div class="groupRows">'+rows.map(x=>'<label class="choice"><input type="checkbox" data-grant="'+esc(x.id)+'" '+(draft.grants.has(x.id)?'checked':'')+'><span>'+esc(x.label)+(x.fields?'<small>'+esc(x.fields.join(', '))+'</small>':'')+'</span>'+(x.sensitive?'<span class="risk" title="Acces sensibil" aria-label="Acces sensibil">'+icon('lock')+'</span>':'')+'</label>').join('')+'</div>':'')+'</section>';
 }).join('');
 $('groups').innerHTML=html||hint('Nu am găsit permisiuni. Schimbă termenul de căutare sau afișează toate opțiunile.');
 const filter=view.querySelector('[data-do="selected"]');
 filter.classList.toggle('active',selectedOnly);filter.setAttribute('aria-pressed',String(selectedOnly));
 refreshCount();
}
function reviewList(items){
 const rows=list=>list.map(x=>'<div class="record row">'+icon(x.sensitive?'lock':'check')+'<span>'+esc(x.label)+'</span></div>').join('');
 if(items.length<=8)return '<div>'+rows(items)+'</div>';
 const names=Array.from(new Set(items.map(x=>x.group)));
 return '<div class="reviewList">'+names.map(name=>{
  const list=items.filter(x=>x.group===name);
  return '<details><summary>'+icon('right')+'<span>'+esc(name)+'</span>'+tag(list.length)+'</summary>'+rows(list)+'</details>';
 }).join('')+'</div>';
}
function review(){
 if(!$('name').value.trim()){$('name').focus();notify('Scrie un nume pentru această cheie.',true);return}
 const items=chosen(),sensitive=items.filter(x=>x.sensitive);
 dialog('Verifică accesul','<p><b>'+esc($('name').value)+'</b> · '+esc($('days').selectedOptions[0].textContent)+'</p>'+
 (sensitive.length?hint(items.length===catalog.length?'Ai ales toate cele '+items.length+' de drepturi, inclusiv acces la clienți, bani, facturi și ștergeri. Verifică secțiunile înainte de confirmare.':'Aceste drepturi pot dezvălui date sau modifica magazinul. Verifică fiecare acțiune marcată cu lacăt.','notice'):'')+
 reviewList(items)+
 (sensitive.length?'<label class="choice"><input type="checkbox" id="accept">Permit aceste acțiuni sensibile pentru aplicația aleasă.</label>':'')+
 '<div class="actions">'+btn('close','Înapoi')+btn('save',draft.key?'Salvează':'Generează cheia','key','primary')+'</div>','shield');
 if($('accept')){
  const save=modal.querySelector('[data-do="save"]');save.disabled=true;$('accept').onchange=()=>save.disabled=!$('accept').checked;
 }
}
function reveal(value,saved){
 secret=value;draft=null;
 view.innerHTML='<div class="box">Cheia este gata.</div>';
 dialog('Cheia este gata','<p>'+(saved?'O poți copia și mai târziu din Cheile mele, pe telefon sau calculator, cu același cont de administrator.':'Copiază acum cheia. Serverul actual nu păstrează o copie.')+'</p><input readonly type="password" id="token" autocomplete="off" aria-label="Cheie privată"><div class="actions">'+btn('show','Arată cheia')+btn('copy','Copiază cheia','copy')+'</div>'+
 apiAddress()+btn('copyAi','Copiază pentru AI','copy','primary ai-copy')+
 '<small>Mesajul conține adresa API, cheia privată și instrucțiunile. Cine îl primește poate folosi drepturile cheii. Asistentul trebuie să poată trimite cereri HTTP POST.</small>'+
 '<div class="actions">'+btn('close',saved?'Gata':'Am salvat cheia','check')+'</div>','key');
 $('token').value=value;
}
function remember(key){
 dialog('Păstrează cheia pentru copiere','<p>Pentru <b>'+esc(key.name)+'</b> a fost salvată doar amprenta. Lipește cheia originală o singură dată. O verificăm și păstrăm o copie criptată pentru contul tău.</p>'+
 '<label class="field">Cheia privată originală<input type="password" id="original" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="'+esc(key.token_hint)+'…" maxlength="128"></label>'+
 '<p>Nu o mai ai? Închide fereastra și alege „Înlocuiește”. Cheia veche se va opri numai după confirmare.</p>'+
 '<div class="actions">'+btn('close','Renunță')+btn('saveSecret','Salvează și copiază','copy','primary')+'</div>','lock');
 modal.dataset.key=key.id;
 $('original').focus();
}
function copyFeedback(target,done,label){
 target.setAttribute('aria-live','polite');target.classList.add('done');target.innerHTML=icon('check')+done;
 clearTimeout(target.resetCopy);
 target.resetCopy=setTimeout(()=>{target.classList.remove('done');target.innerHTML=icon('copy')+label},2400);
}
async function copyStored(key,target){
 await request({id:key.id,revision:key.revision},'saved');
 copyFeedback(target,'Cheie copiată','Copiază cheia privată');
}
const lifecycle={
 pause:['Pui cheia în pauză?','Aplicația pierde imediat accesul. O poți reactiva oricând.','Pune în pauză'],
 resume:['Reactivezi cheia?','Aplicația va avea din nou permisiunile acordate.','Reactivează'],
 rotate:['Înlocuiești cheia?','Cheia veche se oprește imediat. Copiază noua cheie în aplicația conectată. Durata și permisiunile se păstrează.','Înlocuiește'],
 revoke:['Revoci definitiv cheia?','Aplicația va pierde accesul. Cheia nu va mai putea fi reactivată. Istoricul rămâne vizibil.','Revocă definitiv']
};
const labels={'key.create':'Cheie creată','key.edit':'Acces schimbat','key.rotate':'Cheie înlocuită','key.pause':'Pauză','key.resume':'Reactivare','key.revoke':'Revocare','key.saveSecret':'Copie criptată salvată','key.copySecret':'Cheie preluată pentru copiere',describe:'Verificarea permisiunilor',unknown:'Acțiune necunoscută'};
let confirmAction=null;
async function click(action,target){
 const key=keys.find(k=>k.id===target.closest('[data-key]')?.dataset.key);
 if(action.startsWith('preset'))return edit(null,Number(action.slice(-1)));
 if(action==='edit')return edit(key);
 if(action==='refresh')return load();
 if(action==='discard'){closeDialog();home();return}
 if(action==='selected'){selectedOnly=!selectedOnly;renderGroups();return}
 if(action==='all'||action==='clear'){
  draft.grants=new Set(action==='all'?catalog.map(x=>x.id):[]);
  $('search').value='';selectedOnly=false;renderGroups();return;
 }
 if(action==='group'){
  const group=target.dataset.group;
  if($('search').value||selectedOnly){target.closest('.group').querySelector('.groupRows').hidden=target.getAttribute('aria-expanded')==='true';
   const open=target.getAttribute('aria-expanded')!=='true';target.setAttribute('aria-expanded',String(open));target.closest('.group').classList.toggle('open',open);return}
  if(expanded.has(group))expanded.delete(group);else expanded.add(group);
  renderGroups();return;
 }
 if(action==='review')return review();
 if(action==='save'){
  const k=draft.key;
  const result=await request({intent:k?'edit':'create',id:k?.id,revision:k?.revision,name:$('name').value.trim(),days:$('days').value===''?null:Number($('days').value),grants:chosen().map(x=>x.id),confirmed:!!$('accept')?.checked});
  if(result.secret)return reveal(result.secret,result.has_copy);
  closeDialog();await load('Drepturile au fost actualizate.');return;
 }
 if(action==='show'){const inp=$('token');inp.type=inp.type==='password'?'text':'password';target.textContent=inp.type==='password'?'Arată cheia':'Ascunde';return}
 if(action==='copyApi'){await request(null,'api');copyFeedback(target,'Adresă copiată','Copiază adresa');return}
 if(action==='copyMcp'){await request(null,'mcp');target.textContent='Adresă MCP copiată';return}
 if(action==='copyTest'){await request(null,'test');target.textContent='Mesaj copiat';return}
 if(action==='copySaved')return key.has_copy?copyStored(key,target):remember(key);
 if(action==='saveSecret'){
  const token=$('original').value.trim();
  if(!/^cubis_[a-f0-9]{64}$/.test(token))throw new Error('Lipește cheia completă, fără mesajul pentru AI.');
  await request({intent:'saveSecret',id:key.id,revision:key.revision,secret:token});
  closeDialog();
  await load('Copie criptată salvată.');
  const current=keys.find(k=>k.id===key.id);
  const copyButton=[...view.querySelectorAll('.key')].find(el=>el.dataset.key===key.id)?.querySelector('[data-do=copySaved]');
  if(current?.has_copy && copyButton && current.revision===key.revision+1){
   copyButton.focus();await copyStored(current,copyButton);
  }
  return;
 }
 if(action==='copy'||action==='copyAi'){
  const ai=action==='copyAi';await request(null,ai?'ai':true);
  target.innerHTML=icon('check')+(ai?'Mesaj copiat':'Copiată');return;
 }
 if(action==='history'){
  const {events}=await request({intent:'history',id:key.id});
  dialog('Istoric · '+key.name,'<p>Ultimele 50 de acțiuni, fără conținutul cererilor.</p>'+events.map(e=>{
   const name=labels[e.operation]||catalog.find(x=>x.id===e.operation)?.label||e.operation;
   const good=e.status>=200&&e.status<300;
   return '<div class="split record"><div>'+esc(name)+'<small>'+date(e.created_at)+'</small></div>'+tag(good?'Reușit':+e.status===403?'Refuzat':+e.status===0?'În lucru':'Eroare '+e.status,good?'ok':'warn')+'</div>';
  }).join(''),'history');return;
 }
 if(lifecycle[action]){
  confirmAction={intent:action,id:key.id,revision:key.revision};
  const [title,desc,label]=lifecycle[action];dialog(title,'<p><b>'+esc(key.name)+'</b></p><p>'+desc+'</p><div class="actions">'+btn('close','Renunță')+btn('confirm',label,'',action==='revoke'?'danger':'primary')+'</div>','shield');return;
 }
 if(action==='confirm'){
  const result=await request(confirmAction);confirmAction=null;
  if(result.secret)return reveal(result.secret,result.has_copy);
  closeDialog();await load('Starea cheii a fost actualizată.');
 }
}
$('back').innerHTML=icon('back')+'Înapoi';$('guide').innerHTML=icon('book')+'Cum conectez?';
$('back').onclick=back;$('guide').onclick=guide;
document.addEventListener('click',event=>{
 const target=event.target.closest('[data-do]');if(!target||busy)return;
 if(target.dataset.do==='close'){closeDialog();return}
 run(()=>click(target.dataset.do,target));
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&$('token'))$('token').type='password'});
run(()=>load());
</script></body></html>`;
}

module.exports = {editorHtml, reply};
