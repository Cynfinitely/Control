/** Pure strength-training helpers: grouping, e1RM, volume and PRs. */

/** Grouping key for an exercise name: trimmed, single-spaced, case-folded. */
export function normalizeExerciseName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Display form of a name: trimmed and single-spaced, original casing. */
export function cleanExerciseName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

/**
 * Estimated one-rep max (Epley). Only meaningful for loaded sets of 1–12
 * reps; returns null otherwise. A single rep is the weight itself.
 */
export function estimate1RM(
  weightKg: number | null | undefined,
  reps: number | null | undefined
): number | null {
  if (!weightKg || weightKg <= 0 || !reps || reps <= 0 || reps > 12) {
    return null;
  }
  if (reps === 1) return round1(weightKg);
  return round1(weightKg * (1 + reps / 30));
}

export type StrengthSet = {
  id: string;
  reps: number | null;
  weightKg: number | null;
};

/** Total load moved: Σ reps × kg over sets that have both. */
export function sessionVolume(sets: readonly StrengthSet[]): number {
  let total = 0;
  for (const s of sets) {
    if (s.reps && s.weightKg && s.reps > 0 && s.weightKg > 0) {
      total += s.reps * s.weightKg;
    }
  }
  return round1(total);
}

/**
 * The strongest set: highest e1RM, then heaviest weight, then most reps.
 * Returns null when no set has a weight or reps.
 */
export function bestSet<T extends StrengthSet>(sets: readonly T[]): T | null {
  let best: T | null = null;
  for (const s of sets) {
    if (!s.reps && !s.weightKg) continue;
    if (!best || compareSets(s, best) > 0) best = s;
  }
  return best;
}

function compareSets(a: StrengthSet, b: StrengthSet): number {
  const ea = estimate1RM(a.weightKg, a.reps) ?? 0;
  const eb = estimate1RM(b.weightKg, b.reps) ?? 0;
  if (ea !== eb) return ea - eb;
  const wa = a.weightKg ?? 0;
  const wb = b.weightKg ?? 0;
  if (wa !== wb) return wa - wb;
  return (a.reps ?? 0) - (b.reps ?? 0);
}

export type PrKind = "e1rm" | "weight" | "reps";

export type PrRecord = { setId: string; kinds: PrKind[] };

export const PR_LABELS: Record<PrKind, string> = {
  e1rm: "Best e1RM",
  weight: "Heaviest",
  reps: "Most reps",
};

/**
 * Sets in `session` that beat everything in `history` (earlier sessions of
 * the same exercise). Within the session a set only counts if it also beats
 * the sets before it, so repeating a record weight earns one badge, not three.
 * Nothing counts as a PR when there is no history to beat.
 */
export function detectPRs(
  history: readonly StrengthSet[],
  session: readonly StrengthSet[]
): PrRecord[] {
  if (history.length === 0) return [];
  let maxE1rm = 0;
  let maxWeight = 0;
  let maxReps = 0;
  for (const s of history) {
    maxE1rm = Math.max(maxE1rm, estimate1RM(s.weightKg, s.reps) ?? 0);
    maxWeight = Math.max(maxWeight, s.weightKg ?? 0);
    if (!s.weightKg) maxReps = Math.max(maxReps, s.reps ?? 0);
  }
  const out: PrRecord[] = [];
  for (const s of session) {
    const kinds: PrKind[] = [];
    const e = estimate1RM(s.weightKg, s.reps) ?? 0;
    if (e > 0 && maxE1rm > 0 && e > maxE1rm) kinds.push("e1rm");
    if (s.weightKg && maxWeight > 0 && s.weightKg > maxWeight) {
      kinds.push("weight");
    }
    // Rep records only for bodyweight work (no load), e.g. pull-ups.
    if (!s.weightKg && s.reps && maxReps > 0 && s.reps > maxReps) {
      kinds.push("reps");
    }
    maxE1rm = Math.max(maxE1rm, e);
    maxWeight = Math.max(maxWeight, s.weightKg ?? 0);
    if (!s.weightKg) maxReps = Math.max(maxReps, s.reps ?? 0);
    if (kinds.length > 0) out.push({ setId: s.id, kinds });
  }
  return out;
}

export type HistoryRow = {
  workoutId: string;
  date: Date;
  name: string;
  sets: readonly StrengthSet[];
};

export type ExerciseSessionPoint = {
  workoutId: string;
  date: Date;
  bestE1rm: number | null;
  topWeight: number | null;
  maxReps: number | null;
  volume: number;
  sets: number;
};

export type ExerciseSummary = {
  key: string;
  name: string;
  sessions: ExerciseSessionPoint[];
  bestE1rm: number | null;
  bestSet: StrengthSet | null;
  lastDate: Date;
};

/**
 * Groups logged exercises by normalized name into per-session points, oldest
 * first. The display name is the casing of the most recent use. Summaries are
 * sorted by number of sessions, then recency.
 */
export function exerciseHistory(
  rows: readonly HistoryRow[]
): ExerciseSummary[] {
  const groups = new Map<string, HistoryRow[]>();
  for (const r of rows) {
    if (r.sets.length === 0) continue;
    const key = normalizeExerciseName(r.name);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(r);
    groups.set(key, list);
  }
  const out: ExerciseSummary[] = [];
  for (const [key, list] of groups) {
    list.sort((a, b) => a.date.getTime() - b.date.getTime());
    // Several entries of one exercise in the same workout form one session.
    const byWorkout = new Map<string, { date: Date; sets: StrengthSet[] }>();
    for (const r of list) {
      const entry = byWorkout.get(r.workoutId) ?? { date: r.date, sets: [] };
      entry.sets.push(...r.sets);
      byWorkout.set(r.workoutId, entry);
    }
    const sessions: ExerciseSessionPoint[] = [];
    for (const [workoutId, { date, sets }] of byWorkout) {
      const best = bestSet(sets);
      const e1rms = sets
        .map(s => estimate1RM(s.weightKg, s.reps))
        .filter((v): v is number => v !== null);
      const weights = sets.map(s => s.weightKg ?? 0).filter(w => w > 0);
      const reps = sets.map(s => s.reps ?? 0).filter(r => r > 0);
      sessions.push({
        workoutId,
        date,
        bestE1rm: e1rms.length ? Math.max(...e1rms) : null,
        topWeight: weights.length ? Math.max(...weights) : null,
        maxReps: reps.length ? Math.max(...reps) : (best?.reps ?? null),
        volume: sessionVolume(sets),
        sets: sets.length,
      });
    }
    const allSets = list.flatMap(r => r.sets);
    const e1rmValues = sessions
      .map(s => s.bestE1rm)
      .filter((v): v is number => v !== null);
    out.push({
      key,
      name: cleanExerciseName(list[list.length - 1].name),
      sessions,
      bestE1rm: e1rmValues.length ? Math.max(...e1rmValues) : null,
      bestSet: bestSet(allSets),
      lastDate: list[list.length - 1].date,
    });
  }
  return out.sort(
    (a, b) =>
      b.sessions.length - a.sessions.length ||
      b.lastDate.getTime() - a.lastDate.getTime()
  );
}

/** "3 × 8 @ 60 kg" style summary of a session's sets, or null when empty. */
export function formatSetsSummary(sets: readonly StrengthSet[]): string | null {
  if (sets.length === 0) return null;
  const best = bestSet(sets) ?? sets[sets.length - 1];
  const reps = best.reps
    ? `${sets.length} × ${best.reps}`
    : `${sets.length} sets`;
  return best.weightKg ? `${reps} @ ${formatKg(best.weightKg)}` : reps;
}

export function formatKg(kg: number): string {
  return `${Number.isInteger(kg) ? kg : kg.toFixed(1)} kg`;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export type PrEvent = {
  workoutId: string;
  date: Date;
  name: string;
  set: StrengthSet;
  kinds: PrKind[];
};

/**
 * Every record set across all exercises, newest first. Each session is
 * compared with all earlier sessions of the same (normalized) exercise.
 */
export function prTimeline(rows: readonly HistoryRow[]): PrEvent[] {
  const sorted = [...rows].sort((a, b) => a.date.getTime() - b.date.getTime());
  const history = new Map<string, StrengthSet[]>();
  const events: PrEvent[] = [];
  // Group one workout's entries of an exercise into a single session first.
  const sessions = new Map<string, HistoryRow & { key: string }>();
  for (const r of sorted) {
    const key = normalizeExerciseName(r.name);
    if (!key) continue;
    const id = `${r.workoutId}:${key}`;
    const s = sessions.get(id);
    if (s) s.sets = [...s.sets, ...r.sets];
    else sessions.set(id, { ...r, key, sets: [...r.sets] });
  }
  for (const s of sessions.values()) {
    const past = history.get(s.key) ?? [];
    for (const pr of detectPRs(past, s.sets)) {
      const set = s.sets.find(x => x.id === pr.setId);
      if (set) {
        events.push({
          workoutId: s.workoutId,
          date: s.date,
          name: cleanExerciseName(s.name),
          set,
          kinds: pr.kinds,
        });
      }
    }
    history.set(s.key, [...past, ...s.sets]);
  }
  return events.reverse();
}
