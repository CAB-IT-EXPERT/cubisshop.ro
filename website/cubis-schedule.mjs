// Calendar dates are Romanian civil dates. Use UTC only for date arithmetic so
// changing the device timezone or crossing a daylight-saving boundary loses no day.
const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Bucharest", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const months = ["ian.", "feb.", "mart.", "apr.", "mai", "iun.", "iul.", "aug.", "sept.", "oct.", "nov.", "dec."];
export const days = ["Luni", "Marți", "Miercuri", "Joi", "Vineri", "Sâmbătă", "Duminică"];

export function romanianTime(now = new Date()) {
  const p = Object.fromEntries(clock.formatToParts(now).map(({ type, value }) => [type, value]));
  return { date: p.year + "-" + p.month + "-" + p.day, time: p.hour + ":" + p.minute };
}
export function validDate(date) {
  if (typeof date !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)) return false;
  const value = new Date(date + "T00:00:00Z");
  return Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === date;
}
export function addDays(date, count) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + count);
  return d.toISOString().slice(0, 10);
}
export const weekday = date => (new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7;
export const hours = row => row.open ? row.from + "–" + row.to : "Închis";
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
export const validDay = day => typeof day?.open === "boolean" && typeof day.from === "string" &&
  typeof day.to === "string" && time.test(day.from) && time.test(day.to) && day.from < day.to;

export function dateLabel(date, year = false) {
  const [y, m, d] = date.split("-");
  return Number(d) + " " + months[Number(m) - 1] + (year ? " " + y : "");
}
export function periodLabel({ start, end }, year = true) {
  if (start === end) return dateLabel(start, year);
  if (start.slice(0, 7) === end.slice(0, 7)) return Number(start.slice(-2)) + "–" + dateLabel(end, year);
  const crossesYear = start.slice(0, 4) !== end.slice(0, 4);
  return dateLabel(start, crossesYear) + " – " + dateLabel(end, year || crossesYear);
}
export function periodError(period, others = []) {
  if (!validDate(period?.start) || !validDate(period?.end)) return "Alege o dată de început și una de sfârșit.";
  if (period.end < period.start) return "Ultima zi nu poate fi înaintea primei zile.";
  if (!validDay(period)) return "Alege ora de închidere după ora de deschidere.";
  if (period.icon !== undefined && (typeof period.icon !== "string" || !/^[a-z][a-z0-9-]{0,39}$/.test(period.icon))) {
    return "Alege o iconiță din listă.";
  }
  if (typeof period.label !== "string" || period.label.length > 48 || /[\x00-\x1f\x7f]/.test(period.label)) {
    return "Scrie o denumire de cel mult 48 de caractere, pe un singur rând.";
  }
  const overlap = others.find(p => period.start <= p.end && period.end >= p.start);
  if (overlap) return "Există deja un program pentru " + periodLabel(overlap) + ". Alege alte date sau editează perioada existentă.";
  if (others.length >= 80) return "Ai 80 de perioade. Șterge o perioadă trecută pentru a adăuga alta.";
  return "";
}
export function validPeriods(rows) {
  return Array.isArray(rows) && rows.length <= 80 && rows.every((p, i) =>
    !periodError(p) && (!i || p.start > rows[i - 1].end));
}
export const periodOn = (rows, date) => rows.find(p => p.start <= date && date <= p.end);
export const dayOn = (week, rows, date) => periodOn(rows, date) || week[weekday(date)];

// Jump over whole closures rather than scanning every day of a long leave.
export function nextOpening(week, rows, date) {
  while (validDate(date)) {
    const day = dayOn(week, rows, date);
    if (day.open) return "Deschidem " + days[weekday(date)].toLowerCase() + ", " + dateLabel(date) + " la " + day.from;
    if (!week.some(item => item.open)) {
      date = rows.find(p => p.open && p.start > date)?.start;
    } else {
      date = addDays(day.end || date, 1);
    }
  }
  return "";
}

// Static artwork shared by the storefront, Electron and React Native. A saved
// period contains only a stable key. Never interpolate API data into SVG.
const blue = '#0954bb', sky = '#d9eeff', teal = '#0696b6', aqua = '#98e4ee';
const gold = '#ffbd45', red = '#e54359', white = '#fff';
const path = (d, fill = 'none', stroke = blue, width = 1.65) =>
  '<path d="' + d + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + width + '"/>';
const dot = (cx, cy, r, fill = gold, stroke = 'none') =>
  '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.5"/>';
const star = (x, y, color = gold) => '<g transform="translate(' + x + ' ' + y + ')">' +
  path('M0-3 1-1 3 0 1 1 0 3-1 1-3 0-1-1Z', color, color, 1) + '</g>';
const cross = path('M12 2v10M8.5 5.5h7');
const sun = dot(18, 6, 3.5);
const waves = path('M2 19q2.5 3 5 0 2.5 3 5 0 2.5 3 5 0 2.5 3 5 0', 'none', teal);
const heart = path('M12 21 3.8 12.5C-1 6 7 0 12 6.9 17 0 25 6 20.2 12.5Z', '#ffdee3', red);
const leaf = path('M12 21C9 21 5 20 4 15q6 0 8 6Zm0 0q1-6 8-7-1 6-8 7Z', aqua, teal);
const calendar = path('M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2Z', sky) +
  path('M3 9h18M8 3v4m8-4v4');
const groups = [
  ['Zile libere', [
    ['christmas', 'Crăciun', '25 26 decembrie brad prima a doua zi sarbatori de iarna stil vechi nasterea domnului',
      path('M12 4 5.8 12H9l-5 7h16l-5-7h3.2Z', '#b3efdf') + path('M12 19v3') +
      star(12, 4) + dot(10, 15, 1.35, red) + dot(14, 11, 1.2, teal) + dot(15, 17, 1.2)],
    ['new-year', 'Anul Nou', '1 2 ianuarie prima a doua zi artificii',
      path('M9 2v3M2 9h3m8 0h3M9 13v3M4 4l2 2m6 0 2-2m-8 8-2 2m8-2 2 2') +
      dot(9, 9, 1.9, teal) + star(18, 17) + dot(6, 20, 1.25, teal) + dot(20, 6, 1.4)],
    ['epiphany', 'Bobotează', '6 ianuarie botezul domnului apa sfintita', cross +
      path('M5 16q2-6 7-6t7 6M2 15q2.5 3 5 0 2.5 3 5 0 2.5 3 5 0 2.5 3 5 0', 'none', teal) + waves],
    ['john', 'Sf. Ioan', '7 ianuarie soborul sfantului proroc botezatorul ion',
      path('M12 2S5.2 10 5.2 14a6.8 6.8 0 0 0 13.6 0C18.8 10 12 2 12 2Z', sky) +
      path('M12 9v8m-3-5h6', 'none', teal)],
    ['union', 'Mica Unire', '24 ianuarie ziua unirii principatelor romane hora',
      path('M2 8l5-3 5 3 5-3 5 3v7l-4 3-2-1-3 3-7-5-4 1Z', sky) +
      path('M12 8 8 12q2 3 6-1l4 4m-2 2-4-3') + path('M2 8v8m20-8v7', 'none', teal, 2.6)],
    ['good-friday', 'Vinerea Mare', 'patimilor Paste rastignire',
      path('M12 3v16M6.5 8h11', 'none', blue, 2.2) + path('M2 21q10-6 20 0', 'none', teal) + dot(19, 4, 1.6)],
    ['easter', 'Paște', 'pasti pastele ortodox catolic invierea prima a doua zi ou incondeiat',
      path('M12 2C8 2 4.5 10 4.5 14a7.5 7.5 0 0 0 15 0C19.5 10 16 2 12 2Z', sky) +
      path('M7 8h10M6 17h12', 'none', teal) + path('M5 13l3-2 4 3 4-3 3 2', 'none', red) + dot(12, 5.5, 1.1)],
    ['labour', 'Ziua Muncii', '1 mai intai munca muncitor casca',
      path('M3 16v-2a9 9 0 0 1 18 0v2Z', '#ffde8a') +
      path('M10 12 9 4h6l-1 8', gold) + path('M2 16h20v2q0 2-2 2H4q-2 0-2-2Z', sky)],
    ['children', 'Ziua Copilului', '1 iunie copii baloane',
      path('M9 16q3 2 1 4l1 2M17 14q-1 4 1 6') + dot(16.5, 8, 5, gold, blue) +
      path('M9 17C0 13 1 4 8.5 4S17 13 9 17Z', aqua) + path('M6 9q0-2 2-2', 'none', white)],
    ['pentecost', 'Rusalii', 'pogorarea duhului sfant prima a doua zi cincizecimea',
      path('M12 2c1 6 5 6 5 10q2-1 2-4c6 10-2 14-7 14S1 18 5 10q0 3 3 3-1-5 4-11Z', '#ffe4a8') +
      path('M12 12q-6 7 0 9 6-2 0-9Z', gold, '#e58b19', 1.2)],
    ['assumption', 'Sf. Maria Mare', '15 august adormirea maicii domnului sfanta maria',
      path('M12 21V10') + leaf + path('M12 13Q4 10 5 4q4 0 7 4 3-4 7-4 1 6-7 9Z', sky) + star(12, 4)],
    ['andrew', 'Sf. Andrei', '30 noiembrie sfantul apostol ocrotitorul romaniei',
      path('m5 4 14 16M19 4 5 20', 'none', blue, 2.4) +
      path('M2 10q0 4 3 5m17-5q0 4-3 5', 'none', teal) + star(12, 4)],
    ['romania', 'Ziua Națională', '1 decembrie marea unire romania tricolor steag',
      path('M3 3v19') + path('M4 4q3-2 6-1v12q-3-1-6 1Z', blue, 'none') +
      path('M10 3l6 1.5v12L10 15Z', '#ffcc27', 'none') + path('M16 4.5q3 1 6-1v12q-3 2-6 1Z', red, 'none')],
  ]],
  ['Tradiții', [
    ['eve', 'Ajunul Crăciunului', '24 decembrie mos craciun colinde daruri cadou',
      path('M4 11h16v10H4Z', sky) + path('M2 8h20v4H2Z', aqua) +
      path('M12 8C-1 8 7-4 12 8c5-12 13 0 0 0Zm0 0v13', 'none', red)],
    ['revelion', 'Revelion', '31 decembrie an nou miezul noptii',
      dot(10.5, 13, 8.5, sky, blue) + path('M10.5 7v6l-4-2') + star(19, 5) + dot(20, 15, 1.2, teal)],
    ['basil', 'Sf. Vasile', 'sfantul vasile cel mare 1 ianuarie sorcova',
      path('M4 22 17 4M8 16l-2-5m6 0 6 1') + dot(6, 9, 2.7, gold) + dot(18, 12, 3, aqua, teal) + dot(17, 5, 3, '#ffdee3', red)],
    ['culture', 'Ziua Culturii', '15 ianuarie nationale mihai eminescu carte educatie scoala',
      path('M12 20q-4-3-10-2V5q6-1 10 2 4-3 10-2v13q-6-1-10 2ZM12 7v13', sky) +
      path('m5 9 4 1m-4 3 4 1m6-4 4-1m-4 5 4-1', 'none', teal)],
    ['hierarchs', 'Trei Ierarhi', '30 ianuarie sfintii vasile grigorie ioan',
      path('M4 13h3v7H4Zm6-4h4v11h-4Zm7 4h3v7h-3ZM2 21h20', sky) + dot(5.5, 9, 2) + dot(12, 5, 2) + dot(18.5, 9, 2)],
    ['presentation', 'Întâmpinarea Domnului', '2 februarie stretenie',
      path('M6 21V10a6 6 0 0 1 12 0v11M3 21h18M10 21V11a2 2 0 0 1 4 0v10', sky) + star(12, 5)],
    ['dragobete', 'Dragobete', '24 februarie indragostiti dragoste valentines day 14 inima',
      heart + path('m9 10 3 3 6-6', 'none', red)],
    ['martisor', 'Mărțișor', '1 martie primavara ghiocel snur',
      path('M12 9C-1 7 6-3 12 9c6-12 13-2 0 0ZM6 18l6-9 5 6', 'none', red) +
      path('m6 14-4 5 5 2 1-6Z', '#ffced8', red) + path('m15 15 1 6 5-2-4-5Z', white) + dot(12, 8, 1.6)],
    ['women', 'Ziua Femeii', '8 martie lalea flori',
      path('M12 21v-9') + leaf + path('M5 4l4 2 3-4 3 4 4-2v3a7 6 0 0 1-14 0Z', '#ffdae4', red)],
    ['mucenici', 'Mucenici', '9 martie sfintisori',
      path('M12 12C-5 0 29 0 12 12c-17 12 17 12 0 0Z', '#ffe2a5', blue, 2) + dot(12, 6, 1.3) + dot(12, 18, 1.3)],
    ['annunciation', 'Buna Vestire', '25 martie blagoslovenie inger veste',
      path('M11 18C2 18 2 9 2 6q8 1 9 12Zm2 0q10 0 9-12-8 1-9 12Z', sky) + dot(12, 6, 3, gold, blue)],
    ['palms', 'Florii', 'duminica floriilor intrarea in ierusalim salcie',
      path('M5 22 17 3') + path('M14 8Q1 8 8 3l6 5ZM9 15Q0 14 4 9l5 6ZM14 10q5-7 8-3 1 4-8 3Zm-4 6q6-6 9-2 0 4-9 2Z', aqua, teal, 1.4)],
    ['vigil', 'Sâmbăta Mare', 'noaptea de inviere lumina pascala',
      path('M7 22V12h10v10M5 12h14M3 4l2 2m16-2-2 2M2 9h3m14 0h3', sky) +
      path('M12 2q-6 8 0 8 6 0 0-8Z', gold, '#e58b19') + path('M12 15v5m-2-3h4', 'none', teal)],
    ['george', 'Sf. Gheorghe', '23 aprilie sfantul george scut',
      path('M12 2q4 3 9 3v6q0 6-9 11-9-5-9-11V5q5 0 9-3Z', sky) + path('M12 7v10M7 11h10', 'none', teal, 2)],
    ['mother', 'Ziua Mamei', 'mama mai familie',
      heart + dot(12, 10, 1.8, red) + path('M9 14q3-3 6 0', 'none', red)],
    ['father', 'Ziua Tatălui', 'tata mai familie cravata',
      path('m8 3 2 5-3 10 5 4 5-4-3-10 2-5Z', aqua) + path('M10 8h4M9 13l6-2m-7 6 8-3')],
    ['europe', 'Ziua Europei', '9 mai uniunea europeana',
      dot(12, 12, 10, blue) + Array.from({length: 12}, (_, i) =>
        dot(12 + Math.cos(i * Math.PI / 6) * 7, 12 + Math.sin(i * Math.PI / 6) * 7, 1.1)).join('')],
    ['royals', 'Constantin și Elena', '21 mai sfintii imparati coroana',
      path('M4 17 2 6l6 5 4-8 4 8 6-5-2 11ZM5 20h14', '#ffe09c') + dot(12, 13, 1.5, teal)],
    ['ascension', 'Înălțare', 'ziua eroilor inaltarea domnului',
      path('M12 15V2m-5 5 5-5 5 5') + path('M6 21a4 4 0 0 1-1-8q0-3 3-4m8 1q2 1 2 3a4 4 0 0 1 0 8H6', sky, teal)],
    ['midsummer', 'Sânziene', '24 iunie dragaica ia romaneasca nasterea sfantului ioan',
      path('m12 8 4-6 1 7 5 3-5 3-1 7-4-6-4 6-1-7-5-3 5-3 1-7Z', '#ffebb6', '#e39918') + dot(12, 12, 3, aqua, teal)],
    ['flag', 'Ziua Drapelului', '26 iunie national romania steag tricolor',
      path('M4 20 12 4l8 16Z', '#ffcc27', 'none') + path('M4 20 12 4 8 20Z', blue, 'none') +
      path('M16 20 12 4l8 16Z', red, 'none') + path('M2 21h20') + star(12, 4)],
    ['apostles', 'Petru și Pavel', '29 iunie sfintii apostoli cheie',
      path('M12 11 4 19l2 2h3v-3h3v-3l3-3', sky) + dot(16, 8, 5.5, '#ffe09c', blue) + dot(17, 7, 1.4, blue)],
    ['elijah', 'Sf. Ilie', '20 iulie sfantul fulger',
      path('M14 2 4 14h7l-1 8 10-12h-7Z', '#ffdd86')],
    ['anthem', 'Ziua Imnului', '29 iulie national note muzicale muzica',
      path('M8 18V6L21 3v12M8 10l13-3', sky) + dot(5, 18, 3, aqua, blue) + dot(18, 15, 3, aqua, blue)],
    ['transfiguration', 'Schimbarea la Față', '6 august a domnului',
      path('m2 21 5-7 2 3 4-6 8 10Z', sky) + star(12, 5) + path('M5 5l2 2M19 5l-2 2M3 10h3m12 0h3', 'none', teal)],
    ['nativity', 'Sf. Maria Mică', '8 septembrie nasterea maicii domnului sfanta',
      path('M3 11h18q-1 8-9 8t-9-8Z', sky) + path('M6 21q6-4 12 0M3 11q0-8 8-8v8Z', aqua) + star(18, 5)],
    ['holy-cross', 'Înălțarea Crucii', '14 septembrie sfintei cruci',
      path('M10 2h4v5h5v4h-5v11h-4V11H5V7h5Z', '#ffdf95') + path('M3 16h3m12 0h3', 'none', teal)],
    ['paraskeva', 'Sf. Parascheva', '14 octombrie sfanta cuvioasa paraschiva iasi',
      path('M12 22V9') + leaf + path('M12 11 5 7l1-4 4 2 2-3 2 3 4-2 1 4Z', '#ffdee3', red) + dot(12, 7, 1.5)],
    ['demetrius', 'Sf. Dumitru', '26 27 octombrie sfantul dimitrie izvoratorul de mir basarabov',
      path('M6 4h12M9 4v5q-5 2-5 6a8 7 0 0 0 16 0q0-4-5-6V4Z', sky) +
      path('M12 11q-5 7 0 7t0-7Z', gold, '#e58b19')],
    ['angels', 'Mihail și Gavriil', '8 noiembrie arhangheli gabriel',
      path('M10 19Q2 18 2 5q9 3 8 14Zm4 0q8-1 8-14-9 3-8 14Z', sky) + star(12, 5)],
    ['nicholas', 'Sf. Nicolae', '6 decembrie mos ghetuta cadouri',
      path('M10 7h9v12q0 2-2 2H5q-3 0-3-3 0-4 6-4h2Z', '#ffdae0', red) +
      path('M8 3h13v5H8Z', sky) + dot(14.5, 12, 1.25)],
  ]],
  ['Concedii', [
    ['beach', 'Concediu de vară', 'plaja mare soare umbrelă litoral vacanta odihna',
      sun + path('M7 20 11 10') + path('M2 7q13-10 18 7ZM8 9q2-6 7-5 2 3-1 7', aqua) +
      path('M2 21q6-3 12 0h8', 'none', teal)],
    ['palm', 'Palmier', 'tropical insula vacanta concediu vara',
      dot(5.5, 6, 3) + path('M8 20q4-5 4-12') +
      path('M12 9Q14-1 22 6q-5 0-7 3 6-1 6 6-4-4-9-5-5 0-9 5-1-8 9-6Z', aqua, teal) +
      path('M3 21q7-4 16 0')],
    ['suitcase', 'Bagaj de călătorie', 'valiza plecare concediu vacanta',
      path('M8 7V3h8v4M7 19v2m10-2v2') + path('M5 7h14q2 0 2 2v8q0 2-2 2H5q-2 0-2-2V9q0-2 2-2Z', sky) +
      path('M8 7v12m8-12v12', 'none', teal) + dot(12, 12, 1.65)],
    ['mountain', 'La munte', 'drumetie vacanta munti concediu',
      sun + path('M2 20 10 4l5 10 3-5 4 11Z', sky) + path('m7 11 3 2 3-2m2 3-2 4', 'none', teal)],
    ['winter', 'Vacanță de iarnă', 'concediu fulg zapada schi',
      path('M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7') +
      path('m9 4 3 3 3-3M9 20l3-3 3 3M4 11l4-1-1-4m10 12-1-4 4-1M4 13l4 1-1 4M17 6l-1 4 4 1', 'none', teal)],
    ['plane', 'Călătorie', 'avion zbor plecare concediu vacanta',
      path('m3 15 5 1L12 12 3 7l2-2 11 3 4-5q3-1 2 2l-5 5 2 10-2 2-4-9-5 5 1 4-2-1-4-4Z', sky)],
    ['camping', 'Camping', 'cort excursie vacanta tabara',
      sun + path('M2 20 12 5l10 15ZM10 2l2 3 2-3', aqua) + path('m8 20 4-8 4 8Z', white)],
    ['home', 'Acasă', 'pauza zi libera familie concediu',
      path('M3 11 12 3l9 8v10H3Z', sky) + path('M12 18c-9-6-2-9 0-6 2-3 9 0 0 6Z', red, red, 1)],
    ['leave', 'Concediu medical', 'sanatate spital',
      path('M5 6h14q2 0 2 2v11q0 2-2 2H5q-2 0-2-2V8q0-2 2-2ZM9 6V3h6v3', sky) +
      path('M12 10v7m-3.5-3.5h7', 'none', teal, 2.8)],
    ['coffee', 'Pauză', 'cafea masa pranz scurta',
      path('M4 9h13v6q0 6-6 6h-1q-6 0-6-6ZM17 10h2q5 3 0 6h-2', sky) + path('m7 6 1-3m4 3 1-3', 'none', teal)],
  ]],
  ['Altele', [
    ['calendar', 'Program special', 'calendar exceptie orar sarbatoare locala', calendar + star(12, 15, teal)],
    ['clock', 'Program scurt', 'timp redus ceas orar',
      dot(12, 12, 9.5, sky, blue) + path('M12 6v6l4 2') + dot(12, 12, 1.6, teal)],
    ['bell', 'Clopoțel', 'anunt sarbatoare clopot',
      path('M3 18q3-3 3-8a6 6 0 1 1 12 0q0 5 3 8ZM10 21h4M12 2v2', '#ffdf95')],
    ['candles', 'Pomenire', 'lumanare mosii de iarna vara ziua mortilor',
      path('M7 11h10v10H7ZM4 21h16', sky) + path('M12 2q-6 7 0 7 6 0 0-7Z', gold, '#e58b19')],
    ['church', 'Biserică', 'sarbatoare religioasa crestina ortodox catolic hram sfant',
      path('M12 2v6m-2-4h4M5 21v-8l7-5 7 5v8ZM2 21h20', sky) + path('M10 21v-4a2 2 0 1 1 4 0v4', aqua)],
    ['crescent', 'Semilună', 'musulman ramadan eid al fitr adha ramazan bayram kurban bairam',
      path('M11 3A9.5 9.5 0 1 0 21 15Q9 17 11 3Z', aqua) + star(17, 7)],
    ['star-david', 'Steaua lui David', 'iudaism evrei pesah hanuka rosh hashana yom kipur',
      path('M12 2 21 17H3ZM12 22 3 7h18Z', 'none', blue, 1.65) + dot(12, 12, 2, teal)],
    ['halloween', 'Halloween', 'dovleac 31 octombrie',
      path('M12 7q0-5 4-5') + path('M12 7C-2 1-1 24 12 20 25 24 26 1 12 7Z', '#ffcf77') +
      path('m7 11 2 1m6 0 2-1M9 16q3 2 6 0')],
    ['cake', 'Aniversare', 'zi de nastere onomastica tort',
      path('M4 11h16v9H4ZM2 20h20', sky) + path('M4 14q2 3 4 0 2 3 4 0 2 3 4 0 2 3 4 0', 'none', teal) +
      path('M8 11V8m4 3V7m4 4V8') + dot(8, 5, 1.15) + dot(12, 4, 1.15) + dot(16, 5, 1.15)],
    ['festival', 'Sărbătoare locală', 'festival ziua orasului eveniment targ fanioane',
      path('M2 4q10 6 20 0M3 5l1 8 5-6 3 9 3-9 5 6 1-8', sky) + star(6, 19, teal) + star(18, 19)],
  ]],
];

const fold = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\bsfant(ul|a|ului)?\b/g, 'sf');
const catalogue = new Map();
for (const [group, items] of groups) {
  for (const [id, name, terms, art] of items) {
    catalogue.set(id, { id, name, group, search: fold([name, terms, group].join(' ')), art });
  }
}
export const scheduleGroups = ['Toate', ...groups.map(([group]) => group)];
export function findScheduleIcons(query = '', group = 'Toate') {
  const tokens = fold(query).split(' ').map(token => /^\d+$/.test(token) ? ' ' + Number(token) + ' ' : token);
  return Array.from(catalogue.values()).filter(item => (group === 'Toate' || group === item.group) &&
    tokens.every(token => (' ' + item.search + ' ').includes(token))).map(({ id, name }) => ({ id, name }));
}

// Match names, not dates. A vacation can coincide with a holiday.
const aliases = [
  ['ajun', 'eve'], ['maria mica', 'nativity'], ['sf maria', 'assumption'], ['adormirea', 'assumption'],
  ['an nou', 'new-year'], ['pastele', 'easter'], ['pasti', 'easter'], ['floriile', 'palms'],
  ['ziua nationala', 'romania'], ['1 decembrie', 'romania'], ['24 ianuarie', 'union'],
  ['1 mai', 'labour'], ['1 iunie', 'children'], ['concediu medical', 'leave'], ['la mare', 'beach'],
  ['iarna', 'winter'], ['concediu', 'beach'], ['vacanta', 'suitcase'],
];
export function periodIcon({ icon, label }) {
  if (icon === 'none') return null;
  let item = catalogue.get(icon);
  if (!item) {
    const words = ' ' + fold(label || '') + ' ';
    const matches = term => words.includes(' ' + term + ' ');
    const alias = aliases.find(([term]) => matches(term));
    item = (alias && catalogue.get(alias[1])) ||
      Array.from(catalogue.values()).find(row => matches(fold(row.name))) || catalogue.get('calendar');
  }
  return { id: item.id, name: item.name };
}
export function scheduleIconSvg(id) {
  const item = catalogue.get(id);
  return item ? '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" ' +
    'stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">' + item.art + '</svg>' : '';
}
