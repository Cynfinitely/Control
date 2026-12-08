/** Pure weekly roll-ups for the exercise overview (no Prisma / React). */

import { addDays, startOfWeek } from "@/lib/date";

export const WEEKLY_WORKOUT_GOAL = 3;

export type WorkoutLite = {
  date: Date;
  durationMin: number | null;
  distanceM?: number | null;
  activityType?: string;
};

export type WeekBucket = {
  start: Date;
  count: number;
  minutes: number;
  distanceKm: number;
  activeDays: number;
};

/**
 * `weeks` Monday-start buckets ending with the week containing `now`, oldest
 * first.
 */
export function weeklyBuckets(
  workouts: readonly WorkoutLite[],
  now: Date,
  weeks: number
): WeekBucket[] {
  const current = startOfWeek(now);
  const buckets: WeekBucket[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    buckets.push({
      start: addDays(current, -7 * i),
      count: 0,
      minutes: 0,
      distanceKm: 0,
      activeDays: 0,
    });
  }
  const days = buckets.map(() => new Set<string>());
  for (const w of workouts) {
    const idx = buckets.findIndex(
      (b, i) =>
        w.date >= b.start &&
        (i === buckets.length - 1 || w.date < buckets[i + 1].start)
    );
    if (idx === -1 || w.date >= addDays(current, 7)) continue;
    const b = buckets[idx];
    b.count++;
    b.minutes += w.durationMin ?? 0;
    if (w.distanceM && w.activityType !== "swim") {
      b.distanceKm += w.distanceM / 1000;
    }
    days[idx].add(w.date.toDateString());
  }
  buckets.forEach((b, i) => {
    b.activeDays = days[i].size;
    b.distanceKm = Math.round(b.distanceKm * 10) / 10;
  });
  return buckets;
}

/**
 * Consecutive weeks (ending now) with at least `min` workouts. The current
 * week counts if it already qualifies; otherwise the streak is measured up to
 * last week, so an unfinished week never breaks it.
 */
export function weekStreak(buckets: readonly WeekBucket[], min = 1): number {
  let streak = 0;
  for (let i = buckets.length - 1; i >= 0; i--) {
    if (buckets[i].count >= min) streak++;
    else if (i === buckets.length - 1) continue;
    else break;
  }
  return streak;
}

export type WeekGroup<T> = {
  start: Date;
  items: T[];
  count: number;
  minutes: number;
};

/** Groups date-sorted (newest first) items by Monday-start week. */
export function groupByWeek<T extends WorkoutLite>(
  items: readonly T[]
): WeekGroup<T>[] {
  const out: WeekGroup<T>[] = [];
  for (const item of items) {
    const start = startOfWeek(item.date);
    let group = out[out.length - 1];
    if (!group || group.start.getTime() !== start.getTime()) {
      group = { start, items: [], count: 0, minutes: 0 };
      out.push(group);
    }
    group.items.push(item);
    group.count++;
    group.minutes += item.durationMin ?? 0;
  }
  return out;
}

export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
