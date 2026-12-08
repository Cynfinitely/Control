import { cleanExerciseName, normalizeExerciseName } from "./strength";

/** Common lifts offered before the user has any history. */
export const COMMON_EXERCISES = [
  "Bench press",
  "Squat",
  "Deadlift",
  "Overhead press",
  "Barbell row",
  "Pull-up",
  "Lat pulldown",
  "Incline dumbbell press",
  "Romanian deadlift",
  "Leg press",
  "Lunge",
  "Dumbbell curl",
  "Triceps pushdown",
  "Lateral raise",
  "Plank",
  "Push-up",
];

export type NameUse = { name: string; date: Date };

/**
 * Exercise names ranked for a picker: names used in the last few weeks first
 * (by frequency, then recency), then older history, then the common list.
 * Case/spacing variants are merged; the most recent casing wins.
 */
export function rankExerciseNames(
  uses: readonly NameUse[],
  now: Date,
  extra: readonly string[] = COMMON_EXERCISES
): string[] {
  const recentCutoff = now.getTime() - 42 * 86_400_000;
  const stats = new Map<
    string,
    { name: string; last: number; recent: number; total: number }
  >();
  for (const u of uses) {
    const key = normalizeExerciseName(u.name);
    if (!key) continue;
    const t = u.date.getTime();
    const s = stats.get(key) ?? { name: u.name, last: 0, recent: 0, total: 0 };
    if (t >= s.last) {
      s.last = t;
      s.name = cleanExerciseName(u.name);
    }
    s.total++;
    if (t >= recentCutoff) s.recent++;
    stats.set(key, s);
  }
  const ranked = [...stats.values()].sort(
    (a, b) =>
      Number(b.recent > 0) - Number(a.recent > 0) ||
      b.recent - a.recent ||
      b.total - a.total ||
      b.last - a.last
  );
  const out = ranked.map(s => s.name);
  const seen = new Set(stats.keys());
  for (const name of extra) {
    const key = normalizeExerciseName(name);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(name);
    }
  }
  return out;
}

/** Case-insensitive filter that ranks prefix matches above substring ones. */
export function filterNames(names: readonly string[], query: string): string[] {
  const q = normalizeExerciseName(query);
  if (!q) return [...names];
  const prefix: string[] = [];
  const word: string[] = [];
  const rest: string[] = [];
  for (const n of names) {
    const key = normalizeExerciseName(n);
    if (key === q) continue;
    if (key.startsWith(q)) prefix.push(n);
    else if (key.split(/[\s-]/).some(w => w.startsWith(q))) word.push(n);
    else if (key.includes(q)) rest.push(n);
  }
  return [...prefix, ...word, ...rest];
}
