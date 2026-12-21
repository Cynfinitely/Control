/** Pure helpers for logging a workout session (no Prisma / React). */

export const ACTIVITY_LABELS: Record<string, string> = {
  run: "Run",
  swim: "Swim",
  walk: "Walk",
  gym: "Gym",
  other: "Other",
};

/** Icon name (components/Icon) per activity type. */
export const ACTIVITY_ICONS: Record<string, string> = {
  gym: "dumbbell",
  run: "activity",
  walk: "footprints",
  swim: "waves",
  other: "sparkles",
};

export function activityIcon(activityType: string): string {
  return ACTIVITY_ICONS[activityType] ?? "dumbbell";
}

export function activityLabel(activityType: string): string {
  return ACTIVITY_LABELS[activityType] ?? activityType;
}

type SetLike = {
  reps: number | null;
  weightKg: number | null;
  durationSec: number | null;
  side?: string | null;
};

export type SetSide = "left" | "right";

export function isSetSide(value: unknown): value is SetSide {
  return value === "left" || value === "right";
}

export type SetPrefill = {
  reps: string;
  weightKg: string;
  durationSec: string;
  /** Per-side exercises only: the side still owed in the current set. */
  side?: SetSide;
};

/**
 * Default values for the next set: repeat the previous set when there is one,
 * otherwise fall back to the planned reps or seconds copied from the program.
 * Weight is only ever repeated from a logged set, never assumed.
 */
export function nextSetPrefill(
  sets: readonly SetLike[],
  plannedReps: number | null | undefined,
  plannedSeconds?: number | null,
  perSide = false
): SetPrefill {
  const last = sets[sets.length - 1];
  const reps = last?.reps ?? plannedReps ?? null;
  const seconds = last?.durationSec ?? plannedSeconds ?? null;
  const prefill: SetPrefill = {
    reps: reps != null ? String(reps) : "",
    weightKg: last?.weightKg != null ? String(last.weightKg) : "",
    durationSec: seconds != null ? String(seconds) : "",
  };
  if (perSide) prefill.side = last?.side === "left" ? "right" : "left";
  return prefill;
}

/** "3 × 10", "3 × 20 s per side" or "3 sets"; null when nothing was planned. */
export function formatPlan(
  plannedSets: number | null | undefined,
  plannedReps: number | null | undefined,
  plannedSeconds?: number | null,
  perSide = false
): string | null {
  const unit = [
    plannedReps ? String(plannedReps) : null,
    plannedSeconds ? `${plannedSeconds} s` : null,
  ]
    .filter(Boolean)
    .join(" / ");
  const suffix = perSide ? " per side" : "";
  if (!plannedSets)
    return unit
      ? `${unit}${unit === String(plannedReps) ? " reps" : ""}${suffix}`
      : null;
  if (unit) return `${plannedSets} × ${unit}${suffix}`;
  return plannedSets === 1 ? "1 set" : `${plannedSets} sets`;
}

/**
 * Completed sets. For per-side work a set counts once both sides are logged;
 * a set logged without a side counts on its own.
 */
export function completedSets(
  sets: readonly Pick<SetLike, "side">[],
  perSide = false
): number {
  if (!perSide) return sets.length;
  let left = 0;
  let right = 0;
  let both = 0;
  for (const s of sets) {
    if (s.side === "left") left++;
    else if (s.side === "right") right++;
    else both++;
  }
  return both + Math.min(left, right);
}

/** Rounds finished: every exercise has at least this many completed sets. */
export function completedRounds(
  exercises: readonly {
    sets: readonly Pick<SetLike, "side">[];
    perSide: boolean;
  }[]
): number {
  if (exercises.length === 0) return 0;
  return Math.min(...exercises.map(e => completedSets(e.sets, e.perSide)));
}

export type SetProgress = {
  done: number;
  planned: number;
  complete: boolean;
  label: string;
};

/** Progress toward the planned set count, or null when no sets were planned. */
export function setProgress(
  doneSets: number,
  plannedSets: number | null | undefined
): SetProgress | null {
  if (!plannedSets) return null;
  return {
    done: doneSets,
    planned: plannedSets,
    complete: doneSets >= plannedSets,
    label: `${doneSets} of ${plannedSets} sets`,
  };
}

/** One-line summary for a logged workout, e.g. "5.0 km · 28 min". */
export function formatWorkoutSummary(w: {
  activityType: string;
  walkKind?: string | null;
  distanceM: number | null;
  durationMin: number | null;
  exerciseCount?: number;
}): string {
  const parts: string[] = [];
  if (w.activityType === "walk" && w.walkKind) {
    parts.push(w.walkKind === "indoor" ? "Indoor" : "Outdoor");
  }
  if (w.distanceM) parts.push(formatDistance(w.activityType, w.distanceM));
  if (w.durationMin) parts.push(`${w.durationMin} min`);
  if (w.activityType === "gym" && w.exerciseCount !== undefined) {
    parts.push(
      w.exerciseCount === 1 ? "1 exercise" : `${w.exerciseCount} exercises`
    );
  }
  return parts.join(" · ") || activityLabel(w.activityType);
}

export function formatDistance(
  activityType: string,
  distanceM: number
): string {
  return activityType === "run" || activityType === "walk"
    ? `${(distanceM / 1000).toFixed(1)} km`
    : `${distanceM} m`;
}

/** Average pace for runs/walks ("5:36 /km"), or null when it can't be computed. */
export function formatPace(
  distanceM: number | null,
  durationMin: number | null
): string | null {
  if (!distanceM || !durationMin || distanceM <= 0 || durationMin <= 0)
    return null;
  const secPerKm = Math.round((durationMin * 60) / (distanceM / 1000));
  const min = Math.floor(secPerKm / 60);
  const sec = secPerKm % 60;
  return `${min}:${String(sec).padStart(2, "0")} /km`;
}
