/**
 * ToTT calendar arithmetic. Pure functions with no Foundry dependency.
 *
 * A year has 18 months (Early, Mid and Late of each of the six seasons: Spring, Summer, Monsoon, Autumn, Fall, Winter),
 * each of 30 days: 540 days. A day has 24 hours of 60 minutes of 60 seconds. World time 0 is the first second of
 * day 1 of Early Spring of the "year zero" (a world setting).
 */

export const SEASONS = ["Spring", "Summer", "Monsoon", "Autumn", "Fall", "Winter"];
export const PARTS = ["Early", "Mid", "Late"];
export const MONTHS = SEASONS.flatMap(s => PARTS.map(p => `${p} ${s}`));

export const SECONDS_PER_MINUTE = 60;
export const MINUTES_PER_HOUR = 60;
export const HOURS_PER_DAY = 24;
export const DAYS_PER_MONTH = 30;
export const MONTHS_PER_YEAR = MONTHS.length;
export const DAYS_PER_YEAR = DAYS_PER_MONTH * MONTHS_PER_YEAR;
export const SECONDS_PER_HOUR = SECONDS_PER_MINUTE * MINUTES_PER_HOUR;
export const SECONDS_PER_DAY = SECONDS_PER_HOUR * HOURS_PER_DAY;
export const SECONDS_PER_MONTH = SECONDS_PER_DAY * DAYS_PER_MONTH;
export const SECONDS_PER_YEAR = SECONDS_PER_DAY * DAYS_PER_YEAR;

const floorDiv = (a, b) => Math.floor(a / b);
const mod = (a, b) => ((a % b) + b) % b;

/**
 * World time (seconds) → calendar date.
 * @param {number} time
 * @param {number} [yearZero=0]  The year at world time 0.
 */
export function toDate(time, yearZero = 0) {
  const t = Math.floor(Number(time) || 0);
  const yearIndex = floorDiv(t, SECONDS_PER_YEAR);
  let rest = t - yearIndex * SECONDS_PER_YEAR;
  const dayOfYear = floorDiv(rest, SECONDS_PER_DAY);
  rest -= dayOfYear * SECONDS_PER_DAY;
  const hour = floorDiv(rest, SECONDS_PER_HOUR);
  rest -= hour * SECONDS_PER_HOUR;
  const minute = floorDiv(rest, SECONDS_PER_MINUTE);
  const second = rest - minute * SECONDS_PER_MINUTE;
  const monthIndex = floorDiv(dayOfYear, DAYS_PER_MONTH);
  const seasonIndex = floorDiv(monthIndex, PARTS.length);
  return {
    year: yearIndex + (Number(yearZero) || 0),
    month: monthIndex + 1,
    day: dayOfYear - monthIndex * DAYS_PER_MONTH + 1,
    hour, minute, second,
    dayOfYear,
    season: seasonIndex,
    seasonName: SEASONS[seasonIndex],
    part: PARTS[monthIndex % PARTS.length],
    monthName: MONTHS[monthIndex]
  };
}

/**
 * Calendar date → world time (seconds). Months and days count from 1; out-of-range values roll over.
 */
export function fromDate({ year = 0, month = 1, day = 1, hour = 0, minute = 0, second = 0 } = {}, yearZero = 0) {
  return (Number(year) - (Number(yearZero) || 0)) * SECONDS_PER_YEAR
    + (Number(month) - 1) * SECONDS_PER_MONTH
    + (Number(day) - 1) * SECONDS_PER_DAY
    + Number(hour) * SECONDS_PER_HOUR + Number(minute) * SECONDS_PER_MINUTE + Number(second);
}

/** The world time of the start of the day containing `time`. */
export function startOfDay(time) {
  return floorDiv(Math.floor(Number(time) || 0), SECONDS_PER_DAY) * SECONDS_PER_DAY;
}

/**
 * How many times a yearly date (month 1–18, day 1–30, at the start of the day) falls in the interval (t0, t1].
 * When t1 < t0 the result is negative: the number of such dates in (t1, t0], with the sign reversed.
 */
export function yearlyCrossings(t0, t1, month, day) {
  if (!month || !day) return 0;
  const offset = ((month - 1) * DAYS_PER_MONTH + (day - 1)) * SECONDS_PER_DAY;
  return floorDiv(Math.floor(t1) - offset, SECONDS_PER_YEAR) - floorDiv(Math.floor(t0) - offset, SECONDS_PER_YEAR);
}

/** Age in whole years on `date` of someone born on `birth` ({year, month, day}); null without a birth year. */
export function ageOn(date, birth) {
  if (!birth?.year && birth?.year !== 0) return null;
  let age = date.year - birth.year;
  const m = birth.month ?? 1, d = birth.day ?? 1;
  if (date.month < m || (date.month === m && date.day < d)) age -= 1;
  return age;
}

/** The birth year that gives someone of `age` on `date` their age, for a birthday on month/day. */
export function birthYearFor(date, age, month, day) {
  const hadBirthday = date.month > month || (date.month === month && date.day >= day);
  return date.year - age - (hadBirthday ? 0 : 1);
}

/** Days from `date` until the next occurrence of month/day (0 when it is today). */
export function daysUntil(date, month, day) {
  if (!month || !day) return null;
  const today = (date.month - 1) * DAYS_PER_MONTH + (date.day - 1);
  const target = (month - 1) * DAYS_PER_MONTH + (day - 1);
  return mod(target - today, DAYS_PER_YEAR);
}

/** The next world time at or after `time` whose hour of day is `hour` (strictly after when `strict`). */
export function nextHour(time, hour, strict = true) {
  const sod = startOfDay(time);
  let t = sod + hour * SECONDS_PER_HOUR;
  if (t < time || (strict && t === time)) t += SECONDS_PER_DAY;
  return t;
}

/** Time of day key for an hour (and minute). */
export function timeOfDay(hour) {
  if (hour < 5) return "night";
  if (hour < 7) return "dawn";
  if (hour < 12) return "morning";
  if (hour < 14) return "midday";
  if (hour < 18) return "afternoon";
  if (hour < 20) return "dusk";
  if (hour < 22) return "evening";
  return "night";
}

/**
 * Scene darkness (0–1) for a time of day: full daylight from 07:00 to 17:00, full dark from 20:00 to 04:00,
 * with dawn and dusk fading between.
 */
export function darknessAt(hour, minute = 0) {
  const h = hour + minute / 60;
  const ramp = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  if (h >= 7 && h <= 17) return 0;
  if (h > 17 && h < 20) return Math.round(ramp(h, 17, 20) * 100) / 100;
  if (h > 4 && h < 7) return Math.round((1 - ramp(h, 4, 7)) * 100) / 100;
  return 1;
}

const pad = (n) => String(n).padStart(2, "0");
export const formatTime = (date, seconds = false) => `${pad(date.hour)}:${pad(date.minute)}${seconds ? `:${pad(date.second)}` : ""}`;
export const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/* -------------------------------------------- */
/*  Moons                                       */
/* -------------------------------------------- */

/**
 * The three moons and the days between their full moons: Tarn every 38 days, Heth every 162 days,
 * Larot every 3 years and 4 days (3 × 540 + 4 = 1624 days).
 */
export const MOONS = [
  { key: "tarn", name: "Tarn", period: 38, color: "#e9e4d4" },
  { key: "heth", name: "Heth", period: 162, color: "#a9c8ee" },
  { key: "larot", name: "Larot", period: DAYS_PER_YEAR * 3 + 4, color: "#e8b27a" }
];
export const MOON_PHASES = ["new", "waxingCrescent", "firstQuarter", "waxingGibbous", "full", "waningGibbous", "lastQuarter", "waningCrescent"];

/**
 * The phase of a moon at a world time.
 * @param {number} time            World time in seconds.
 * @param {object} moon            An entry of MOONS (period in days).
 * @param {number} [fullDay=0]     A day number (days since world time 0) on which the moon is full.
 * @returns {{age:number, cycle:number, illumination:number, waxing:boolean, phase:string, light:string, daysToFull:number, daysToNew:number}}
 *   cycle: 0 = new, 0.5 = full; illumination 0–1; light "full", "half" or "dark" (for vision).
 */
export function moonPhase(time, moon, fullDay = 0) {
  const days = (Number(time) || 0) / SECONDS_PER_DAY;
  const sinceFull = mod(days - (Number(fullDay) || 0), moon.period);
  const cycle = mod(sinceFull / moon.period + 0.5, 1);
  const illumination = (1 - Math.cos(2 * Math.PI * cycle)) / 2;
  const phase = MOON_PHASES[Math.round(cycle * 8) % 8];
  const light = illumination >= 0.85 ? "full" : illumination >= 0.3 ? "half" : "dark";
  return {
    age: sinceFull, cycle, illumination, waxing: cycle < 0.5, phase, light,
    daysToFull: mod(moon.period - sinceFull, moon.period),
    daysToNew: mod(moon.period / 2 - sinceFull, moon.period)
  };
}

/** Is the moon full on the given calendar day (its full moon falls within that day)? */
export function fullMoonOnDay(dayStartTime, moon, fullDay = 0) {
  const d0 = dayStartTime / SECONDS_PER_DAY - (Number(fullDay) || 0);
  const next = Math.ceil(d0 / moon.period - 1e-9) * moon.period;
  return next < d0 + 1 - 1e-9;
}

/** Is the moon new on the given calendar day? */
export function newMoonOnDay(dayStartTime, moon, fullDay = 0) {
  return fullMoonOnDay(dayStartTime, moon, (Number(fullDay) || 0) + moon.period / 2);
}

/**
 * An SVG moon: dark disc with the lit part drawn from the phase (lit on the right while waxing).
 * @param {number} cycle   0 = new, 0.5 = full.
 */
export function moonSVG(cycle, color = "#eee", size = 16, title = "") {
  const r = 9;
  const k = Math.cos(2 * Math.PI * cycle);
  const rx = Math.abs(k) * r;
  const waxing = cycle < 0.5;
  let lit;
  if (cycle < 0.01 || cycle > 0.99) lit = "";
  else if (Math.abs(cycle - 0.5) < 0.01) lit = `<circle r="${r}" fill="${color}"/>`;
  else {
    const outer = waxing ? 1 : 0;
    const term = waxing ? (k > 0 ? 0 : 1) : (k < 0 ? 0 : 1);
    lit = `<path d="M0,${-r} A${r},${r} 0 0 ${outer} 0,${r} A${rx.toFixed(2)},${r} 0 0 ${term} 0,${-r} Z" fill="${color}"/>`;
  }
  return `<svg class="tott-moon" viewBox="-10 -10 20 20" width="${size}" height="${size}" role="img"${title ? ` aria-label="${title}"` : ""}>`
    + `<circle r="${r}" fill="#23232e" stroke="${color}" stroke-width="0.8" stroke-opacity="0.6"/>${lit}</svg>`;
}
