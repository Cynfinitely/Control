import {
  addDays,
  endOfDay,
  startOfDay,
  startOfWeek,
  toDateInputValue,
} from "@/lib/date";
import type { Granularity, ReportRange } from "@/lib/reports/range";

export type Bucket = {
  key: string;
  label: string;
  from: Date;
  to: Date;
  /** Starts after the data cut-off: charted as a gap, not a zero. */
  future: boolean;
};

/** Everything a module summary needs to split and bucket its rows. */
export type ReportWindow = {
  from: Date;
  /** Data cut-off of the current span. */
  end: Date;
  prevFrom: Date;
  prevTo: Date;
  days: number;
  prevDays: number;
  granularity: Granularity;
  buckets: Bucket[];
  prevBuckets: Bucket[];
  now: Date;
};

export function windowFor(range: ReportRange, now = new Date()): ReportWindow {
  return {
    from: range.from,
    end: range.end,
    prevFrom: range.previous.from,
    prevTo: range.previous.to,
    days: range.days,
    prevDays: range.previous.days,
    granularity: range.granularity,
    buckets: buildBuckets(range.from, range.to, range.granularity, range.end),
    prevBuckets: buildBuckets(
      range.previous.from,
      range.previous.to,
      range.granularity,
      range.previous.to
    ),
    now,
  };
}

const DAY_LABEL: Intl.DateTimeFormatOptions = {
  day: "2-digit",
  month: "short",
};
const MONTH_LABEL: Intl.DateTimeFormatOptions = {
  month: "short",
  year: "2-digit",
};

export function buildBuckets(
  from: Date,
  to: Date,
  granularity: Granularity,
  cutoff: Date = to
): Bucket[] {
  const out: Bucket[] = [];
  let cursor = startOfDay(from);
  const last = endOfDay(to);
  while (cursor <= last) {
    let next: Date;
    if (granularity === "day") next = addDays(cursor, 1);
    else if (granularity === "week") next = addDays(startOfWeek(cursor), 7);
    else next = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    const bucketTo = endOfDay(addDays(next, -1));
    out.push({
      key: toDateInputValue(cursor),
      label: cursor.toLocaleDateString(
        "en-GB",
        granularity === "month" ? MONTH_LABEL : DAY_LABEL
      ),
      from: cursor,
      to: bucketTo > last ? last : bucketTo,
      future: cursor > cutoff,
    });
    cursor = next;
  }
  return out;
}

function indexOf(buckets: Bucket[], d: Date): number {
  const t = d.getTime();
  let lo = 0;
  let hi = buckets.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const b = buckets[mid];
    if (t < b.from.getTime()) hi = mid - 1;
    else if (t > b.to.getTime()) lo = mid + 1;
    else return mid;
  }
  return -1;
}

export type Aggregate = "sum" | "avg" | "count";

/**
 * One value per bucket. `sum` and `count` give 0 for empty past buckets,
 * `avg` gives null (no data is not zero); future buckets are always null.
 */
export function seriesOf<T>(
  rows: readonly T[],
  buckets: Bucket[],
  getDate: (row: T) => Date,
  getValue: (row: T) => number = () => 1,
  aggregate: Aggregate = "sum"
): (number | null)[] {
  const sums = buckets.map(() => 0);
  const counts = buckets.map(() => 0);
  for (const row of rows) {
    const i = indexOf(buckets, getDate(row));
    if (i < 0) continue;
    sums[i] += aggregate === "count" ? 1 : getValue(row);
    counts[i] += 1;
  }
  return buckets.map((b, i) => {
    if (b.future) return null;
    if (aggregate === "avg") return counts[i] ? sums[i] / counts[i] : null;
    return sums[i];
  });
}

/** Running total; gaps (future buckets) stay null. */
export function cumulative(values: (number | null)[]): (number | null)[] {
  let total = 0;
  return values.map(v => {
    if (v === null) return null;
    total += v;
    return total;
  });
}

export function inSpan(d: Date, from: Date, to: Date): boolean {
  const t = d.getTime();
  return t >= from.getTime() && t <= to.getTime();
}

/** Rows of the combined query split into the current and previous span. */
export function splitRows<T>(
  rows: readonly T[],
  getDate: (row: T) => Date | null,
  w: ReportWindow
): { cur: T[]; prev: T[] } {
  const cur: T[] = [];
  const prev: T[] = [];
  for (const row of rows) {
    const d = getDate(row);
    if (!d) continue;
    if (inSpan(d, w.from, w.end)) cur.push(row);
    else if (inSpan(d, w.prevFrom, w.prevTo)) prev.push(row);
  }
  return { cur, prev };
}

export const dayKey = (d: Date) => toDateInputValue(d);

export function distinctDays<T>(
  rows: readonly T[],
  getDate: (row: T) => Date
): Set<string> {
  return new Set(rows.map(r => dayKey(getDate(r))));
}

export function sum<T>(rows: readonly T[], get: (row: T) => number): number {
  return rows.reduce((s, r) => s + get(r), 0);
}

/** Divide or null, never NaN/Infinity. */
export function ratio(a: number, b: number): number | null {
  return b > 0 ? a / b : null;
}
