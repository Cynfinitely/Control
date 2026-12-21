import { DateTime } from "luxon";

/**
 * Timezone-aware calendar helpers. Everything that has to know "what day is it
 * for this user" goes through here, so a user in Helsinki and a server in UTC
 * agree on the local date, weekday and clock time, including across DST.
 *
 * Dates are passed around as ISO date keys ("2026-03-29"). `planDateFromKey`
 * turns a key into the value the existing date columns store (midnight of the
 * key in the server's zone, the same as `startOfDay(new Date(key + "T00:00"))`).
 */

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const FALLBACK_TIMEZONE = "UTC";

export function isDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_KEY_RE.test(value)) return false;
  return DateTime.fromISO(value, { zone: "utc" }).isValid;
}

/** True for any IANA zone luxon (ICU) knows, e.g. "Europe/Helsinki". */
export function isValidIanaZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || zone.trim() === "") return false;
  return DateTime.now().setZone(zone).isValid;
}

/** The user's zone if it is valid, otherwise UTC (never throws). */
export function safeZone(zone: string | null | undefined): string {
  return isValidIanaZone(zone) ? zone : FALLBACK_TIMEZONE;
}

function local(now: Date, zone: string): DateTime {
  return DateTime.fromJSDate(now).setZone(safeZone(zone));
}

/** Local calendar date of `now` in `zone`, as "YYYY-MM-DD". */
export function localDateKey(now: Date, zone: string): string {
  return local(now, zone).toISODate()!;
}

/** Local weekday of `now` in `zone`: 0 = Sunday … 6 = Saturday (JS convention). */
export function localWeekday(now: Date, zone: string): number {
  return local(now, zone).weekday % 7;
}

/** Minutes since local midnight of `now` in `zone` (0–1439). */
export function localMinutes(now: Date, zone: string): number {
  const dt = local(now, zone);
  return dt.hour * 60 + dt.minute;
}

/** Weekday of a date key: 0 = Sunday … 6 = Saturday. */
export function weekdayOfKey(key: string): number {
  return DateTime.fromISO(key, { zone: "utc" }).weekday % 7;
}

export function addDaysToKey(key: string, days: number): string {
  return DateTime.fromISO(key, { zone: "utc" }).plus({ days }).toISODate()!;
}

/** Monday of the ISO week containing `key`. */
export function mondayOf(key: string): string {
  return DateTime.fromISO(key, { zone: "utc" }).startOf("week").toISODate()!;
}

/** Monday–Sunday date keys of the week containing `key`. */
export function weekBounds(key: string): { start: string; end: string } {
  const start = mondayOf(key);
  return { start, end: addDaysToKey(start, 6) };
}

/** Every date key from `start` to `end`, inclusive. */
export function eachDateKey(start: string, end: string): string[] {
  const out: string[] = [];
  let cur = start;
  while (cur <= end) {
    out.push(cur);
    cur = addDaysToKey(cur, 1);
  }
  return out;
}

/** Whole days from `a` to `b` (negative when b is before a). */
export function daysBetween(a: string, b: string): number {
  const da = DateTime.fromISO(a, { zone: "utc" });
  const db = DateTime.fromISO(b, { zone: "utc" });
  return Math.round(db.diff(da, "days").days);
}

/**
 * Number of calendar (Monday-based) weeks from the week of `a` to the week of
 * `b`. Pure date arithmetic, so New Year and DST changes don't shift it.
 */
export function calendarWeekDistance(a: string, b: string): number {
  return Math.round(daysBetween(mondayOf(a), mondayOf(b)) / 7);
}

/** ISO week key like "2026-W05" for a date key. */
export function isoWeekKey(key: string): string {
  const dt = DateTime.fromISO(key, { zone: "utc" });
  return `${dt.weekYear}-W${String(dt.weekNumber).padStart(2, "0")}`;
}

/** Monday date key of an ISO week key like "2026-W05". */
export function mondayOfWeekKey(weekKey: string): string | null {
  const m = /^(\d{4})-W(\d{2})$/.exec(weekKey);
  if (!m) return null;
  const dt = DateTime.fromObject(
    { weekYear: Number(m[1]), weekNumber: Number(m[2]), weekday: 1 },
    { zone: "utc" }
  );
  return dt.isValid ? dt.toISODate() : null;
}

/** The stored value for a date column (server-local midnight of the key). */
export function planDateFromKey(key: string): Date {
  return new Date(`${key}T00:00:00`);
}

/** Inverse of planDateFromKey for values read back from the database. */
export function keyFromPlanDate(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** [start, end) of a date key, as stored-value bounds for range queries. */
export function storedDayRange(key: string): { gte: Date; lt: Date } {
  return {
    gte: planDateFromKey(key),
    lt: planDateFromKey(addDaysToKey(key, 1)),
  };
}

/** UTC instant bounds of a local calendar day in `zone` ([start, end)). */
export function localDayInstantRange(
  key: string,
  zone: string
): { gte: Date; lt: Date } {
  const start = DateTime.fromISO(key, { zone: safeZone(zone) }).startOf("day");
  return { gte: start.toJSDate(), lt: start.plus({ days: 1 }).toJSDate() };
}

/** "HH:mm" → minutes, or null when malformed. */
export function hhmmToMinutes(value: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
