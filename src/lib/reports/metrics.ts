import { formatEuro } from "@/lib/budget";

export type MetricFormat =
  | "count"
  | "decimal"
  | "percent"
  | "euro"
  | "kg"
  | "cm"
  | "km"
  | "minutes"
  | "hours"
  | "kcal"
  | "grams";

/** Which direction is good news. */
export type Polarity = "up" | "down" | "neutral";

export type Metric = {
  id: string;
  label: string;
  value: number | null;
  /** Same metric over the previous span; omitted for point-in-time snapshots. */
  previous?: number | null;
  format: MetricFormat;
  polarity: Polarity;
  href?: string;
  hint?: string;
  /** Goal for the value; drawn as a progress bar. */
  target?: number | null;
  /** Show a leading "+" on positive values (changes such as weight change). */
  signed?: boolean;
  /** One value per bucket, for the sparkline. */
  series?: (number | null)[];
};

export type Direction = "up" | "down" | "same";
export type DeltaTone = "good" | "bad" | "neutral";

export type Comparison = {
  delta: number | null;
  /** Percent change; null when the previous value is 0 or missing. */
  pct: number | null;
  direction: Direction;
  tone: DeltaTone;
};

/** Changes smaller than this share of the previous value read as "same". */
const FLAT_PCT = 3;

export function compareMetric(
  m: Pick<Metric, "value" | "previous" | "polarity" | "format">
): Comparison | null {
  if (m.previous === undefined) return null;
  if (m.value === null || m.previous === null)
    return { delta: null, pct: null, direction: "same", tone: "neutral" };
  const delta = m.value - m.previous;
  // Percent metrics change in points; a percent of a percent misleads.
  const pct =
    m.format === "percent" || m.previous === 0
      ? null
      : (delta / Math.abs(m.previous)) * 100;
  const flat =
    delta === 0 ||
    (pct !== null && Math.abs(pct) < FLAT_PCT) ||
    (m.format === "percent" && Math.abs(delta) < 1);
  const direction: Direction = flat ? "same" : delta > 0 ? "up" : "down";
  const tone: DeltaTone =
    direction === "same" || m.polarity === "neutral"
      ? "neutral"
      : (direction === "up") === (m.polarity === "up")
        ? "good"
        : "bad";
  return { delta, pct, direction, tone };
}

const INT = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const ONE_DP = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });

function formatMinutes(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h}h ${String(rest).padStart(2, "0")}m` : `${h}h`;
}

export function formatMetricValue(
  value: number | null,
  format: MetricFormat,
  signed = false
): string {
  if (value === null || !Number.isFinite(value)) return "–";
  if (signed && value !== 0)
    return `${value > 0 ? "+" : "−"}${formatMetricValue(Math.abs(value), format)}`;
  switch (format) {
    case "count":
      return INT.format(value);
    case "decimal":
      return ONE_DP.format(value);
    case "percent":
      return `${INT.format(value)}%`;
    case "euro":
      return formatEuro(Math.round(value));
    case "kg":
      return `${ONE_DP.format(value)} kg`;
    case "cm":
      return `${ONE_DP.format(value)} cm`;
    case "km":
      return `${ONE_DP.format(value)} km`;
    case "minutes":
      return formatMinutes(value);
    case "hours":
      return `${ONE_DP.format(value)} h`;
    case "kcal":
      return `${INT.format(value)} kcal`;
    case "grams":
      return `${INT.format(value)} g`;
  }
}

/** "+3", "−12%", "+4 pts". Uses the true minus sign. */
export function formatDelta(c: Comparison, format: MetricFormat): string {
  if (c.delta === null) return "–";
  if (c.direction === "same") return "No change";
  const sign = c.delta > 0 ? "+" : "−";
  if (format === "percent")
    return `${sign}${INT.format(Math.abs(c.delta))} pts`;
  if (c.pct !== null && Math.abs(c.pct) >= 1 && format !== "kg")
    return `${sign}${INT.format(Math.abs(c.pct))}%`;
  return `${sign}${formatMetricValue(Math.abs(c.delta), format)}`;
}
