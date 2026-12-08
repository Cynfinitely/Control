"use client";

import dynamic from "next/dynamic";
import ChartFrame, { type ChartTable } from "@/components/charts/ChartFrame";
import { seriesColor } from "@/components/charts/format";
import type { Row } from "@/components/charts/RechartsCharts";
import type { MetricFormat } from "@/lib/reports/metrics";

function ChartSkeleton() {
  return (
    <div
      className="h-[200px] animate-pulse rounded-lg bg-slate-100 dark:bg-slate-700/40"
      aria-hidden="true"
    />
  );
}

const BarsChart = dynamic(
  () => import("@/components/charts/RechartsCharts").then(m => m.BarsChart),
  { ssr: false, loading: ChartSkeleton }
);

/** Framed (optionally stacked) bar chart with a table view. */
export default function BarsCard({
  title,
  subtitle,
  rows,
  series,
  format,
  stacked,
}: {
  title: string;
  subtitle?: string;
  rows: Row[];
  series: string[];
  format: MetricFormat;
  stacked?: boolean;
}) {
  const table: ChartTable = {
    head: ["Period", ...series],
    rows: rows.map(r => [
      String(r.label),
      ...series.map(s => String(r[s] ?? 0)),
    ]),
  };
  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      legend={series.map((name, i) => ({ name, color: seriesColor(i) }))}
      table={table}
    >
      <BarsChart
        rows={rows}
        series={series}
        format={format}
        stacked={stacked}
      />
    </ChartFrame>
  );
}
