/**
 * Daily habits (#15). Every habit has exactly three states per local date:
 * yes, no, or unlogged (no answer). Unlogged is never treated as "no", and
 * nothing is inferred from free text: answers come from the user, or — for
 * habits backed by another module — from that module's own records.
 */

export type HabitValue = "yes" | "no";
export type HabitState = HabitValue | "unlogged";
export type HabitSource = "exercise" | "prayer";

export function isHabitValue(value: unknown): value is HabitValue {
  return value === "yes" || value === "no";
}

export function isHabitSource(value: unknown): value is HabitSource {
  return value === "exercise" || value === "prayer";
}

export const HABIT_SOURCE_LABELS: Record<HabitSource, string> = {
  exercise: "Exercised (from Exercise)",
  prayer: "All five prayers on time (from Religious)",
};

/** Optional starters; nothing is created until the user picks them. */
export const EXAMPLE_HABITS: readonly {
  name: string;
  source?: HabitSource;
}[] = [
  { name: "Bread-free day" },
  { name: "No added sugar" },
  { name: "Family time" },
  { name: "Creative output" },
  { name: "Exercised", source: "exercise" },
  { name: "Prayed on time", source: "prayer" },
];

export type PrayerDay = { onTime: number; missed: number };

const DAILY_PRAYERS = 5;

/**
 * State of a module-backed habit on one date. Exercise: yes when a workout
 * was logged, otherwise unlogged (a rest day isn't a "no"). Prayer: yes when
 * all five were on time, no when any was missed, otherwise unlogged.
 */
export function derivedState(
  source: HabitSource,
  dateKey: string,
  data: {
    workoutDays: ReadonlySet<string>;
    prayerDays: ReadonlyMap<string, PrayerDay>;
  }
): HabitState {
  if (source === "exercise")
    return data.workoutDays.has(dateKey) ? "yes" : "unlogged";
  const p = data.prayerDays.get(dateKey);
  if (!p) return "unlogged";
  if (p.missed > 0) return "no";
  return p.onTime >= DAILY_PRAYERS ? "yes" : "unlogged";
}

export type WeeklyCounts = { yes: number; no: number; unlogged: number };

/** Counts over the given dates, e.g. 4 yes, 1 no, 2 unlogged. */
export function weeklyCounts(
  dateKeys: readonly string[],
  stateOf: (dateKey: string) => HabitState
): WeeklyCounts {
  const counts: WeeklyCounts = { yes: 0, no: 0, unlogged: 0 };
  for (const key of dateKeys) counts[stateOf(key)]++;
  return counts;
}

export function formatCounts(c: WeeklyCounts): string {
  return `${c.yes} yes, ${c.no} no, ${c.unlogged} unlogged`;
}

/** Share of days with an answer (yes or no), 0–100. */
export function coveragePct(c: WeeklyCounts): number {
  const total = c.yes + c.no + c.unlogged;
  return total === 0 ? 0 : Math.round(((c.yes + c.no) / total) * 100);
}
