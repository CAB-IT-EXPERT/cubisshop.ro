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
