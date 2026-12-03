export type ScorePart = { ratio: number | null; weight: number };

/** Weighted mean of 0–1 ratios as a 0–100 score. Null parts are skipped. */
export function scoreFrom(parts: ScorePart[]): number | null {
  let total = 0;
  let weights = 0;
  for (const p of parts) {
    if (p.ratio === null || !Number.isFinite(p.ratio)) continue;
    total += Math.min(1, Math.max(0, p.ratio)) * p.weight;
    weights += p.weight;
  }
  return weights > 0 ? Math.round((total / weights) * 100) : null;
}

/** Mean of the module scores that exist. */
export function overallScore(scores: (number | null)[]): number | null {
  const known = scores.filter((s): s is number => s !== null);
  if (!known.length) return null;
  return Math.round(known.reduce((a, b) => a + b, 0) / known.length);
}

export type ScoreBand = "strong" | "steady" | "low";

export function scoreBand(score: number): ScoreBand {
  if (score >= 75) return "strong";
  if (score >= 45) return "steady";
  return "low";
}

export const SCORE_BAND_LABEL: Record<ScoreBand, string> = {
  strong: "Strong",
  steady: "Steady",
  low: "Needs work",
};

/** Ratio of active days against a weekly aim (e.g. 4 workout days a week). */
export function weeklyAimRatio(
  activeDays: number,
  days: number,
  perWeek: number
): number | null {
  if (days <= 0) return null;
  return activeDays / Math.max(1, (days * perWeek) / 7);
}
