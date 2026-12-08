/** Pure helpers for body weight and measurements (no Prisma / React). */

const DAY_MS = 86_400_000;

export type WeightPoint = { date: Date; weightKg: number };

/**
 * Trailing average over `days` calendar days for each point (inclusive of the
 * point itself). Smooths day-to-day water swings.
 */
export function movingAverage(
  points: readonly WeightPoint[],
  days = 7
): WeightPoint[] {
  const sorted = [...points].sort(
    (a, b) => a.date.getTime() - b.date.getTime()
  );
  const out: WeightPoint[] = [];
  let start = 0;
  let sum = 0;
  for (let i = 0; i < sorted.length; i++) {
    sum += sorted[i].weightKg;
    // Entries are date-only (midnight), so a window of `days` days back
    // includes the point itself and the `days - 1` days before it.
    const cutoff = sorted[i].date.getTime() - (days - 0.5) * DAY_MS;
    while (sorted[start].date.getTime() < cutoff) {
      sum -= sorted[start].weightKg;
      start++;
    }
    out.push({ date: sorted[i].date, weightKg: round2(sum / (i - start + 1)) });
  }
  return out;
}

/**
 * Least-squares slope in kg per week. Null with fewer than two points, or
 * when the points span less than `minSpanDays` (a day-to-day swing is not a
 * trend).
 */
export function trendPerWeek(
  points: readonly WeightPoint[],
  minSpanDays = 0
): number | null {
  if (points.length < 2) return null;
  const times = points.map(p => p.date.getTime());
  const span = (Math.max(...times) - Math.min(...times)) / DAY_MS;
  if (span < minSpanDays) return null;
  const xs = points.map(p => p.date.getTime() / (7 * DAY_MS));
  const ys = points.map(p => p.weightKg);
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  if (den === 0) return null;
  return round2(num / den);
}

/**
 * Estimated date the goal is reached at the current weekly rate, or null when
 * already there, there is no trend, or the trend points away from the goal.
 */
export function etaToGoal(
  currentKg: number,
  goalKg: number,
  perWeek: number | null,
  from: Date
): Date | null {
  const remaining = goalKg - currentKg;
  if (Math.abs(remaining) < 0.05) return null;
  if (!perWeek || Math.sign(perWeek) !== Math.sign(remaining)) return null;
  const weeks = remaining / perWeek;
  if (weeks > 520) return null;
  return new Date(from.getTime() + weeks * 7 * DAY_MS);
}

/** Progress from a starting weight toward the goal, 0–100. */
export function goalProgress(
  startKg: number,
  currentKg: number,
  goalKg: number
): number {
  const total = goalKg - startKg;
  if (total === 0) return 100;
  const pct = ((currentKg - startKg) / total) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

/**
 * Whether a change is good, bad or neutral given the goal. Without a goal
 * nothing is judged.
 */
export function changeTone(
  delta: number,
  currentKg: number,
  goalKg: number | null | undefined
): "good" | "bad" | "neutral" {
  if (goalKg == null || Math.abs(delta) < 0.05) return "neutral";
  const wantDown = goalKg < currentKg - 0.05;
  const wantUp = goalKg > currentKg + 0.05;
  if (!wantDown && !wantUp) return Math.abs(delta) <= 0.5 ? "good" : "bad";
  return delta < 0 === wantDown ? "good" : "bad";
}

export function bmi(weightKg: number, heightCm: number | null | undefined) {
  if (!heightCm || heightCm <= 0 || weightKg <= 0) return null;
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

export function bmiCategory(value: number): string {
  if (value < 18.5) return "Underweight";
  if (value < 25) return "Healthy";
  if (value < 30) return "Overweight";
  return "Obese";
}

/** Weight `days` ago: the latest point on or before that day, if any. */
export function weightAt(
  points: readonly WeightPoint[],
  daysAgo: number,
  now: Date
): WeightPoint | null {
  const cutoff = now.getTime() - daysAgo * DAY_MS;
  let found: WeightPoint | null = null;
  for (const p of points) {
    if (p.date.getTime() <= cutoff && (!found || p.date > found.date))
      found = p;
  }
  return found;
}

export const MEASUREMENT_SITES = [
  { value: "waist", label: "Waist" },
  { value: "chest", label: "Chest" },
  { value: "hips", label: "Hips" },
  { value: "neck", label: "Neck" },
  { value: "shoulders", label: "Shoulders" },
  { value: "arm left", label: "Arm (L)" },
  { value: "arm right", label: "Arm (R)" },
  { value: "thigh left", label: "Thigh (L)" },
  { value: "thigh right", label: "Thigh (R)" },
  { value: "calf", label: "Calf" },
] as const;

const SITE_ALIASES: Record<string, string> = {
  belly: "waist",
  stomach: "waist",
  hip: "hips",
  bicep: "arm",
  biceps: "arm",
  arms: "arm",
  thighs: "thigh",
  calves: "calf",
  shoulder: "shoulders",
};

/**
 * Canonical key for a measurement label: lower-case, "cm" stripped, common
 * aliases folded, and l/r sides spelled out ("Left bicep" → "arm left").
 */
export function normalizeSite(label: string): string {
  let s = label
    .toLowerCase()
    .replace(/\bcm\b/g, "")
    .replace(/[()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  let side = "";
  const sideMatch = s.match(/\b(left|right|l|r)\b/);
  if (sideMatch) {
    side = sideMatch[1].startsWith("l") ? "left" : "right";
    const at = sideMatch.index ?? 0;
    s = `${s.slice(0, at)} ${s.slice(at + sideMatch[0].length)}`
      .replace(/\s+/g, " ")
      .trim();
  }
  s = SITE_ALIASES[s] ?? s;
  return side ? `${s} ${side}` : s;
}

export function siteLabel(key: string): string {
  const preset = MEASUREMENT_SITES.find(s => s.value === key);
  if (preset) return preset.label;
  return key.charAt(0).toUpperCase() + key.slice(1);
}

export type MeasurementRow = {
  id: string;
  label: string;
  valueCm: number;
  date: Date;
};

export type SiteSummary = {
  key: string;
  label: string;
  latest: MeasurementRow;
  previous: MeasurementRow | null;
  first: MeasurementRow;
  series: number[];
  count: number;
};

/** Latest, previous and first entry per site, ordered by the preset list. */
export function latestBySite(rows: readonly MeasurementRow[]): SiteSummary[] {
  const groups = new Map<string, MeasurementRow[]>();
  for (const r of rows) {
    const key = normalizeSite(r.label);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(r);
    groups.set(key, list);
  }
  const order = MEASUREMENT_SITES.map(s => s.value as string);
  return [...groups.entries()]
    .map(([key, list]) => {
      list.sort((a, b) => a.date.getTime() - b.date.getTime());
      return {
        key,
        label: siteLabel(key),
        latest: list[list.length - 1],
        previous: list.length > 1 ? list[list.length - 2] : null,
        first: list[0],
        series: list.map(r => r.valueCm),
        count: list.length,
      };
    })
    .sort((a, b) => {
      const ia = order.indexOf(a.key);
      const ib = order.indexOf(b.key);
      if (ia !== -1 || ib !== -1) {
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      }
      return a.label.localeCompare(b.label);
    });
}

export function formatSigned(n: number, unit: string, digits = 1): string {
  if (Math.abs(n) < 10 ** -digits / 2) return `±0 ${unit}`;
  return `${n > 0 ? "+" : "−"}${Math.abs(n).toFixed(digits)} ${unit}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
