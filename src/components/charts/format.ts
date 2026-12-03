import { formatMetricValue, type MetricFormat } from "@/lib/reports/metrics";

/** Categorical colour roles, in fixed order (see `.viz` in globals.css). */
export const SERIES_COLORS = [
  "var(--viz-1)",
  "var(--viz-2)",
  "var(--viz-3)",
  "var(--viz-4)",
] as const;

export function seriesColor(index: number): string {
  return SERIES_COLORS[index] ?? "var(--viz-muted)";
}

const COMPACT = new Intl.NumberFormat("en-GB", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Short tick labels: "€1.2K", "90", "2h". */
export function formatAxisValue(value: number, format: MetricFormat): string {
  if (format === "euro") return `€${COMPACT.format(value / 100)}`;
  if (format === "minutes")
    return value >= 60 ? `${COMPACT.format(value / 60)}h` : `${value}m`;
  if (format === "percent") return `${COMPACT.format(value)}%`;
  return COMPACT.format(value);
}

export function formatValue(
  value: number | null | undefined,
  format: MetricFormat
): string {
  return formatMetricValue(value ?? null, format);
}

function niceStep(raw: number): number {
  const exp = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}

/** Round axis ticks (0 / 500 / 1,000…) covering [min, max] in about `count` steps. */
export function niceTicks(
  min: number,
  max: number,
  count = 4,
  integer = false
): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (max === min) max = min + (integer ? count : 1);
  let step = niceStep((max - min) / count);
  if (integer) step = Math.max(1, Math.floor(step));
  const start = Math.floor(min / step) * step;
  const ticks = [start];
  // Keep going until the top tick covers the maximum.
  while (ticks[ticks.length - 1] < max)
    ticks.push(Math.round((ticks[ticks.length - 1] + step) * 1e6) / 1e6);
  if (ticks.length < 2) ticks.push(start + step);
  return ticks;
}
