import type { ModuleId } from "@/lib/modules";
import {
  compareMetric,
  formatMetricValue,
  type Metric,
} from "@/lib/reports/metrics";
import type { Insight, InsightKind } from "@/lib/reports/types";
import { addDays, startOfDay } from "@/lib/date";
import { dayKey } from "@/lib/reports/series";

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

type ChangeOptions = {
  /** Ignore changes smaller than this many percent. */
  minPct?: number;
  /** Ignore when both values are below this (tiny numbers swing wildly). */
  minValue?: number;
};

/** "Workouts up 40% (5 → 7)" as a win or watch item, depending on polarity. */
export function changeInsight(
  module: ModuleId,
  metric: Metric,
  { minPct = 20, minValue = 3 }: ChangeOptions = {}
): Insight | null {
  const c = compareMetric(metric);
  if (!c || c.tone === "neutral" || c.delta === null) return null;
  const value = metric.value ?? 0;
  const previous = metric.previous ?? 0;
  if (Math.max(Math.abs(value), Math.abs(previous)) < minValue) return null;
  const isPoints = metric.format === "percent";
  const size = isPoints ? Math.abs(c.delta) : Math.abs(c.pct ?? 100);
  if (size < (isPoints ? 5 : minPct)) return null;
  const amount = isPoints
    ? `${Math.round(Math.abs(c.delta))} pts`
    : c.pct === null
      ? `from ${formatMetricValue(previous, metric.format)}`
      : `${Math.round(Math.abs(c.pct))}%`;
  return {
    id: `${module}:${metric.id}:change`,
    module,
    kind: c.tone === "good" ? "win" : "watch",
    title: `${metric.label} ${c.direction === "up" ? "up" : "down"} ${amount}`,
    detail: `${formatMetricValue(previous, metric.format)} → ${formatMetricValue(value, metric.format)} vs the previous period`,
    href: metric.href,
    weight: 1 + Math.min(size, 200) / 100,
  };
}

export function insight(
  module: ModuleId,
  id: string,
  kind: InsightKind,
  title: string,
  opts: { detail?: string; href?: string; weight?: number } = {}
): Insight {
  return {
    id: `${module}:${id}`,
    module,
    kind,
    title,
    detail: opts.detail,
    href: opts.href,
    weight: opts.weight ?? 1,
  };
}

/** The weekday with the most events, when the pattern is meaningful. */
export function busiestWeekday(
  dates: readonly Date[],
  minEvents = 5
): { day: string; count: number; share: number } | null {
  if (dates.length < minEvents) return null;
  const counts = new Array(7).fill(0) as number[];
  for (const d of dates) counts[d.getDay()]++;
  const max = Math.max(...counts);
  const idx = counts.indexOf(max);
  const share = max / dates.length;
  // Uniform spread is ~14%; only call out a real lean.
  if (share < 0.25) return null;
  return { day: WEEKDAYS[idx], count: max, share };
}

/** Longest run of consecutive days in [from, end] without any active day. */
export function longestGap(active: Set<string>, from: Date, end: Date): number {
  let longest = 0;
  let run = 0;
  for (let d = startOfDay(from); d <= end; d = addDays(d, 1)) {
    if (active.has(dayKey(d))) run = 0;
    else longest = Math.max(longest, ++run);
  }
  return longest;
}

/** Longest run of consecutive active days in [from, end]. */
export function longestStreak(
  active: Set<string>,
  from: Date,
  end: Date
): number {
  let longest = 0;
  let run = 0;
  for (let d = startOfDay(from); d <= end; d = addDays(d, 1)) {
    if (active.has(dayKey(d))) longest = Math.max(longest, ++run);
    else run = 0;
  }
  return longest;
}

/** Top `limit` insights of one kind, strongest first, one per module first. */
export function rankInsights(
  insights: readonly Insight[],
  kind: InsightKind,
  limit = 4
): Insight[] {
  const sorted = insights
    .filter(i => i.kind === kind)
    .sort((a, b) => b.weight - a.weight);
  const picked: Insight[] = [];
  const seen = new Set<string>();
  for (const i of sorted) {
    if (picked.length >= limit) break;
    if (seen.has(i.module)) continue;
    picked.push(i);
    seen.add(i.module);
  }
  for (const i of sorted) {
    if (picked.length >= limit) break;
    if (!picked.includes(i)) picked.push(i);
  }
  return picked;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
