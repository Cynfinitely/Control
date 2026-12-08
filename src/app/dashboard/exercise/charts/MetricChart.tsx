"use client";

import dynamic from "next/dynamic";
import ChartFrame, {
  type ChartTable,
  type LegendItem,
} from "@/components/charts/ChartFrame";
import { seriesColor } from "@/components/charts/format";
import type { LineSeries, Row } from "@/components/charts/RechartsCharts";
import type { MetricFormat } from "@/lib/reports/metrics";

function ChartSkeleton() {
  return (
    <div
      className="h-[200px] animate-pulse rounded-lg bg-slate-100 dark:bg-slate-700/40"
      aria-hidden="true"
    />
  );
}

const LinesChart = dynamic(
  () => import("@/components/charts/RechartsCharts").then(m => m.LinesChart),
  { ssr: false, loading: ChartSkeleton }
);

/** A framed line chart with legend and a table view of the same numbers. */
export default function MetricChart({
  title,
  subtitle,
  rows,
  series,
  format,
  target,
  targetLabel,
  zeroBased,
  table,
}: {
  title: string;
  subtitle?: string;
  rows: Row[];
  series: LineSeries[];
  format: MetricFormat;
  target?: number | null;
  targetLabel?: string;
  zeroBased?: boolean;
  table: ChartTable;
}) {
  const legend: LegendItem[] = series.map(s => ({
    name: s.name,
    color: seriesColor(s.color),
    mark: s.kind === "line" ? "line" : "swatch",
  }));
  return (
    <ChartFrame title={title} subtitle={subtitle} legend={legend} table={table}>
      <LinesChart
        rows={rows}
        series={series}
        format={format}
        target={target}
        targetLabel={targetLabel}
        zeroBased={zeroBased}
      />
    </ChartFrame>
  );
}
