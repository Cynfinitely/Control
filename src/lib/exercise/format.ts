export function formatProgramExerciseLabel(ex: {
  name: string;
  plannedSets: number;
  plannedReps: number | null;
}): string {
  if (ex.plannedReps != null)
    return `${ex.name} — ${ex.plannedSets} × ${ex.plannedReps}`;
  return `${ex.name} — ${ex.plannedSets} sets`;
}

/** "8 Dec": compact date for chart axes and dense lists. */
export function shortDate(d: Date): string {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** Chart tables key rows by their first cell, so number repeated labels. */
export function uniqueLabels(labels: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return labels.map(l => {
    const n = (seen.get(l) ?? 0) + 1;
    seen.set(l, n);
    return n === 1 ? l : `${l} (${n})`;
  });
}
