/** Pure period helpers for the exercise Progress tab (no Prisma / React). */

import { addDays, startOfMonth, startOfWeek } from "@/lib/date";

export const PROGRESS_RANGES = [
  { value: "4w", label: "4W", unit: "week", count: 4 },
  { value: "12w", label: "12W", unit: "week", count: 12 },
  { value: "6m", label: "6M", unit: "month", count: 6 },
  { value: "1y", label: "1Y", unit: "month", count: 12 },
] as const;

export type ProgressRange = (typeof PROGRESS_RANGES)[number]["value"];

export function parseProgressRange(value: string | undefined): ProgressRange {
  return PROGRESS_RANGES.some(r => r.value === value)
    ? (value as ProgressRange)
    : "12w";
}

export type Period = { start: Date; end: Date; label: string };

function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
}

/**
 * Buckets ending with the current week/month, oldest first. `end` is
 * exclusive.
 */
export function periodsFor(range: ProgressRange, now: Date): Period[] {
  const spec = PROGRESS_RANGES.find(r => r.value === range)!;
  const out: Period[] = [];
  for (let i = spec.count - 1; i >= 0; i--) {
    if (spec.unit === "week") {
      const start = addDays(startOfWeek(now), -7 * i);
      out.push({
        start,
        end: addDays(start, 7),
        label: start.toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
        }),
      });
    } else {
      const start = addMonths(startOfMonth(now), -i);
      out.push({
        start,
        end: addMonths(start, 1),
        label: start.toLocaleDateString("en-GB", { month: "short" }),
      });
    }
  }
  return out;
}

/** The span of the same length right before `periods`. */
export function previousSpan(periods: readonly Period[]): {
  start: Date;
  end: Date;
} {
  const start = periods[0].start;
  const end = periods[periods.length - 1].end;
  return {
    start: new Date(start.getTime() - (end.getTime() - start.getTime())),
    end: start,
  };
}

export function periodIndex(periods: readonly Period[], date: Date): number {
  return periods.findIndex(p => date >= p.start && date < p.end);
}

/** Cardio types grouped for stacked bars. */
export function activityGroup(
  activityType: string
): "Gym" | "Cardio" | "Other" {
  if (activityType === "gym") return "Gym";
  if (activityType === "other") return "Other";
  return "Cardio";
}

/** Seconds per km for a run/walk, or null when it can't be computed. */
export function paceSecPerKm(
  distanceM: number | null,
  durationMin: number | null
): number | null {
  if (!distanceM || !durationMin || distanceM <= 0 || durationMin <= 0) {
    return null;
  }
  return Math.round((durationMin * 60) / (distanceM / 1000));
}

export function formatPaceSec(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")} /km`;
}
