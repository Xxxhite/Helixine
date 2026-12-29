const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const weekdays = "Sun Mon Tue Wed Thu Fri Sat".split(" ");
const two = (value: number) => String(value).padStart(2, "0");

const maxInteger = (1n << 127n) - 1n;

function changeInteger(text: string, amount: number) {
  if (
    !/^(?:0x[\da-fA-F_]+|0b[01_]+|0o[0-7_]+|[+-]?\d[\d_]*)$/.test(text) ||
    text.endsWith("_")
  )
    return;
  const prefix = text.match(/^0[xob]/)?.[0] ?? "";
  const base =
    prefix === "0x" ? 16 : prefix === "0o" ? 8 : prefix === "0b" ? 2 : 10;
  const groups = text.slice(prefix.length).split("_");
  const word = groups.join("");
  const digits = word.replace(/^[+-]/, "");
  if (digits.replace(/^0+/, "").length > 128) return text;
  const original = BigInt(prefix + word);
  const minimum = prefix ? 0n : -maxInteger - 1n;
  if (
    original < minimum ||
    original > (prefix ? 2n * maxInteger + 1n : maxInteger)
  )
    return text;
  const sum = BigInt.asIntN(128, original) + BigInt(amount);
  const value = sum < minimum ? minimum : sum > maxInteger ? maxInteger : sum;
  let result = (value < 0n ? -value : value).toString(base);
  if (
    base === 16 &&
    (digits.match(/[A-F]/g)?.length ?? 0) >
      (digits.match(/[a-f]/g)?.length ?? 0)
  )
    result = result.toUpperCase();
  if (prefix) result = result.padStart(digits.length, "0");
  else if (/^-?0/.test(word)) {
    const width = word.length - Number(original < 0n) - (groups.length - 1);
    result = result.padStart(width, "0");
  }
  if (value < 0n) result = "-" + result;
  if (groups.length > 1) {
    // Keep each existing group from the right, then repeat the first complete group.
    const chunks: string[] = [];
    let end = result.length;
    for (let i = groups.length - 1; end > 0; i--) {
      const width = i > 0 ? groups[i].length : groups[1].length || end;
      const start = Math.max(0, end - width);
      chunks.push(result.slice(start, end));
      end = start;
      if (i === 1 && result.length <= word.length) break;
    }
    if (end > 0) chunks.push(result.slice(0, end));
    result = chunks.reverse().join("_");
  }
  return prefix + result;
}

const dateForms = [
  /^(?<year>\d{4})(?<sep>[-/])(?<month>\d{2})\k<sep>(?<day>\d{2})(?: (?<time>\d{2}:\d{2}(?::\d{2})?))?$/,
  /^(?<weekday>[A-Z][a-z]{2}) (?<month>[A-Z][a-z]{2}) (?<day>\d{2}) (?<year>\d{4})$/,
  /^(?<day>\d{2})-(?<month>[A-Z][a-z]{2})-(?<year>\d{4})$/,
  /^(?<year>\d{4}) (?<month>[A-Z][a-z]{2}) (?<day>\d{2})$/,
  /^(?<month>[A-Z][a-z]{2}) (?<day>\d{2}), (?<year>\d{4})$/,
];

function changeCalendar(text: string, amount: number) {
  let fields: Record<string, string> | undefined;
  for (const pattern of dateForms) {
    fields = pattern.exec(text)?.groups;
    if (fields) break;
  }
  // Use UTC for wall-clock arithmetic so a local DST transition never skips an hour.
  const date = new Date(0);
  if (fields) {
    const year = Number(fields.year);
    const day = Number(fields.day);
    const month = fields.sep
      ? Number(fields.month) - 1
      : months.indexOf(fields.month);
    date.setUTCFullYear(year, month, day);
    if (date.getUTCMonth() !== month || date.getUTCDate() !== day) return text;
    if (fields.weekday && weekdays[date.getUTCDay()] !== fields.weekday)
      return text;
  }
  const time = fields ? fields.time : text;
  let clock = "";
  if (time) {
    const match = /^(\d{1,2}):([0-5]\d)(:[0-5]\d)?(?: (AM|PM|am|pm))?$/.exec(
      time,
    );
    if (!match) return text;
    const [, hours, minutes, seconds = "", suffix] = match;
    let hour = Number(hours);
    if (suffix) {
      if (hours.startsWith("0") || hour > 12) return text;
      hour = (hour % 12) + (suffix.toLowerCase() === "pm" ? 12 : 0);
    } else if (hours.length !== 2 || hour > 23) return text;
    date.setUTCHours(hour, Number(minutes) + amount);
    if (!Number.isFinite(date.getTime())) return text;
    hour = date.getUTCHours();
    const period = hour < 12 ? "am" : "pm";
    clock =
      (suffix ? String(hour % 12 || 12) : two(hour)) +
      ":" +
      two(date.getUTCMinutes()) +
      seconds;
    if (suffix)
      clock +=
        " " + (suffix === suffix.toUpperCase() ? period.toUpperCase() : period);
    if (!fields) return clock;
  } else date.setUTCDate(date.getUTCDate() + amount);
  if (!fields || !Number.isFinite(date.getTime())) return text;
  const fullYear = date.getUTCFullYear();
  const sign = fullYear < 0 ? "-" : fullYear > 9999 ? "+" : "";
  const year = sign + String(Math.abs(fullYear)).padStart(4, "0");
  const month = months[date.getUTCMonth()];
  const day = two(date.getUTCDate());
  if (fields.weekday)
    return weekdays[date.getUTCDay()] + " " + month + " " + day + " " + year;
  if (text[2] === "-") return [day, month, year].join("-");
  if (text[4] === " ") return [year, month, day].join(" ");
  if (!fields.sep) return month + " " + day + ", " + year;
  return (
    [year, two(date.getUTCMonth() + 1), day].join(fields.sep) +
    (clock ? " " + clock : "")
  );
}

export function increment(text: string, amount: number) {
  if (!Number.isSafeInteger(amount) || !text || /[\r\n]/.test(text))
    return text;
  return changeInteger(text, amount) ?? changeCalendar(text, amount);
}
