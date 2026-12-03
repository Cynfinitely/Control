"use client";

import dynamic from "next/dynamic";
import type { ChartSpec } from "@/lib/reports/types";
import ChartFrame, { LegendKey, type ChartTable } from "./ChartFrame";
import { formatValue, seriesColor } from "./format";
import type { Row } from "./RechartsCharts";

function ChartSkeleton() {
  return <div className="skeleton h-[200px] w-full" aria-hidden />;
}

// Recharts loads only when a chart is on screen, so it stays off other routes.
const BarsChart = dynamic(
  () => import("./RechartsCharts").then(m => m.BarsChart),
  { ssr: false, loading: ChartSkeleton }
);
const TrendChart = dynamic(
  () => import("./RechartsCharts").then(m => m.TrendChart),
  { ssr: false, loading: ChartSkeleton }
);

type Props = {
  spec: ChartSpec;
  /** Bucket labels of the current span. */
  axis: string[];
  previousAxis: string[];
};

function RankedBars({
  spec,
}: {
  spec: Extract<ChartSpec, { kind: "ranked" }>;
}) {
  const max = Math.max(...spec.items.map(i => i.value), 1);
  return (
    <ul className="space-y-2.5">
      {spec.items.map(item => {
        const change =
          item.previous !== undefined && item.previous > 0
            ? Math.round(((item.value - item.previous) / item.previous) * 100)
            : null;
        return (
          <li key={item.label}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
              <span className="truncate text-slate-700 dark:text-slate-300">
                {item.label}
              </span>
              <span className="shrink-0 tabular-nums">
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {formatValue(item.value, spec.format)}
                </span>
                {change !== null && change !== 0 && (
                  <span className="ml-1.5 text-slate-500 dark:text-slate-400">
                    {change > 0 ? "+" : "−"}
                    {Math.abs(change)}%
                  </span>
                )}
              </span>
            </div>
            <div className="h-2 w-full">
              <div
                className="h-full rounded-r-[4px]"
                style={{
                  width: `${Math.max(2, (item.value / max) * 100)}%`,
                  background: "var(--viz-1)",
                }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function SplitBar({ spec }: { spec: Extract<ChartSpec, { kind: "split" }> }) {
  const total = spec.items.reduce((s, i) => s + i.value, 0) || 1;
  return (
    <div>
      <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded">
        {spec.items.map((item, i) =>
          item.value > 0 ? (
            <div
              key={item.label}
              style={{
                width: `${(item.value / total) * 100}%`,
                background: seriesColor(i),
              }}
            />
          ) : null
        )}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {spec.items.map((item, i) => (
          <li key={item.label} className="inline-flex items-center gap-1.5">
            <LegendKey item={{ name: item.label, color: seriesColor(i) }} />
            <span className="text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
              {Math.round((item.value / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function tableFor(
  spec: ChartSpec,
  axis: string[],
  previousAxis: string[]
): ChartTable {
  const f = (v: number | null | undefined) => formatValue(v, spec.format);
  if (spec.kind === "bars")
    return {
      head: ["Period", ...spec.series.map(s => s.name)],
      rows: axis.map((label, i) => [
        label,
        ...spec.series.map(s => f(s.values[i])),
      ]),
    };
  if (spec.kind === "trend")
    return {
      head: spec.previous
        ? ["Period", spec.series.name, "Previous period"]
        : ["Period", spec.series.name],
      rows: axis.map((label, i) => [
        label,
        f(spec.series.values[i]),
        ...(spec.previous
          ? [
              spec.previous[i] === undefined
                ? "–"
                : `${f(spec.previous[i])} (${previousAxis[i] ?? ""})`,
            ]
          : []),
      ]),
    };
  return {
    head: ["Item", "Value"],
    rows: spec.items.map(i => [i.label, f(i.value)]),
  };
}

/** Draws one ChartSpec from a module report, with its legend and table view. */
export default function ReportChart({ spec, axis, previousAxis }: Props) {
  const table = tableFor(spec, axis, previousAxis);

  if (spec.kind === "bars") {
    const rows: Row[] = axis.map((label, i) => {
      const row: Row = { label };
      for (const s of spec.series) row[s.name] = s.values[i] ?? null;
      return row;
    });
    return (
      <ChartFrame
        title={spec.title}
        legend={spec.series.map((s, i) => ({
          name: s.name,
          color: seriesColor(i),
        }))}
        table={table}
      >
        <BarsChart
          rows={rows}
          series={spec.series.map(s => s.name)}
          format={spec.format}
          stacked={spec.stacked}
        />
      </ChartFrame>
    );
  }

  if (spec.kind === "trend") {
    const rows: Row[] = axis.map((label, i) => ({
      label,
      current: spec.series.values[i] ?? null,
      previous: spec.previous?.[i] ?? null,
    }));
    const hasPrevious = Boolean(spec.previous?.some(v => v !== null));
    return (
      <ChartFrame
        title={spec.title}
        legend={[
          { name: "This period", color: "var(--viz-1)", mark: "line" },
          ...(hasPrevious
            ? [
                {
                  name: "Previous period",
                  color: "var(--viz-muted)",
                  mark: "line" as const,
                },
              ]
            : []),
          ...(spec.target
            ? [
                {
                  name: "Target",
                  color: "var(--viz-target)",
                  mark: "line" as const,
                },
              ]
            : []),
        ]}
        table={table}
      >
        <TrendChart
          rows={rows}
          name={spec.series.name}
          format={spec.format}
          hasPrevious={hasPrevious}
          target={spec.target}
          zeroBased={spec.zeroBased}
        />
      </ChartFrame>
    );
  }

  return (
    <ChartFrame title={spec.title} table={table}>
      {spec.kind === "ranked" ? (
        <RankedBars spec={spec} />
      ) : (
        <SplitBar spec={spec} />
      )}
    </ChartFrame>
  );
}
