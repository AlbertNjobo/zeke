/**
 * Calendar arithmetic in the buyer's timezone (Dubai, UTC+4, no DST). Pure and dependency-free, so the
 * quote comparison in logic.ts and the timeline views can both use it.
 */

export const DAY = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** End of a calendar day in Dubai (UTC+4, no DST), as a timestamp. */
export function endOfDubaiDay(year: number, month: number, day: number) {
  return Date.UTC(year, month, day, 23, 59, 59) - 4 * 60 * 60 * 1000;
}

/** Calendar parts of a moment, in Dubai time. */
export function dubaiParts(ms: number) {
  const d = new Date(ms + 4 * 60 * 60 * 1000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate(), weekday: d.getUTCDay() };
}

/**
 * Turn a deadline in the buyer's words into the end of that day: "Thursday" (the next one on or after
 * the day the purchase started), "2026-12-15", "15 December", "Dec 15", "today", "tomorrow".
 * Returns undefined for anything vaguer ("next month", "ASAP"), which is then never called at risk.
 */
export function resolveDeadline(words: string, from: string | number): number | undefined {
  const text = words.trim().toLowerCase();
  const start = typeof from === "number" ? from : Date.parse(from);
  if (!Number.isFinite(start)) return undefined;
  const base = dubaiParts(start);

  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return endOfDubaiDay(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));

  if (text === "today") return endOfDubaiDay(base.year, base.month, base.day);
  if (text === "tomorrow") return endOfDubaiDay(base.year, base.month, base.day + 1);

  const weekday = WEEKDAYS.findIndex((w) => text === w || text === w.slice(0, 3) || text.startsWith(`${w} `) || text === `next ${w}`);
  if (weekday >= 0) {
    let ahead = (weekday - base.weekday + 7) % 7;
    if (text.startsWith("next ")) ahead += ahead === 0 ? 7 : 0;
    return endOfDubaiDay(base.year, base.month, base.day + ahead);
  }

  const dayMonth = text.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*(?:\s+(\d{4}))?$/) ?? null;
  const monthDay = text.match(/^([a-z]{3})[a-z]*\s+(\d{1,2})(?:,?\s+(\d{4}))?$/) ?? null;
  const parts = dayMonth
    ? { day: Number(dayMonth[1]), month: MONTHS.indexOf(dayMonth[2]), year: dayMonth[3] }
    : monthDay
      ? { day: Number(monthDay[2]), month: MONTHS.indexOf(monthDay[1]), year: monthDay[3] }
      : undefined;
  if (parts && parts.month >= 0) {
    let year = parts.year ? Number(parts.year) : base.year;
    // "5 January" said in December means next year.
    if (!parts.year && endOfDubaiDay(year, parts.month, parts.day) < start - DAY) year += 1;
    return endOfDubaiDay(year, parts.month, parts.day);
  }
  return undefined;
}

/** "Fri 5 Dec 2026" in the buyer's timezone. */
export function formatDay(ms: number): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(ms));
}

/** "2026-12-14": the Dubai calendar date of a moment. */
export function isoDay(ms: number): string {
  const { year, month, day } = dubaiParts(ms);
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * The day `n` working days after `from`, skipping the UAE weekend (Saturday and Sunday), as a Dubai
 * ISO date. Lead times like "3 working days from the PO" become a date the deadline can be checked against.
 */
export function addWorkingDays(from: number, n: number): string {
  const { year, month, day } = dubaiParts(from);
  let cursor = Date.UTC(year, month, day, 12);
  let left = Math.max(0, Math.round(n));
  while (left > 0) {
    cursor += DAY;
    const weekday = new Date(cursor).getUTCDay();
    if (weekday !== 0 && weekday !== 6) left -= 1;
  }
  return new Date(cursor).toISOString().slice(0, 10);
}

/** End of a Dubai ISO date ("2026-12-14") as a timestamp, or undefined if it isn't one. */
export function endOfIsoDay(iso: string): number | undefined {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? endOfDubaiDay(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
}
