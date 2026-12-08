"use client";

import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useClientSnapshot } from "@/lib/use-client-store";
import type { MetricFormat } from "@/lib/reports/metrics";
import { formatAxisValue, formatValue, niceTicks, seriesColor } from "./format";

export type Row = { label: string } & Record<string, number | string | null>;

type TooltipEntry = {
  name?: string | number;
  value?: number | string | null;
  color?: string;
  dataKey?: string | number;
};

const HEIGHT = 200;
const AXIS_TICK = { fill: "var(--viz-text)", fontSize: 11 };

function useReducedMotion(): boolean {
  return useClientSnapshot(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    true
  );
}

function ChartTooltip({
  active,
  payload,
  label,
  format,
}: {
  active?: boolean;
  payload?: readonly TooltipEntry[];
  label?: string | number;
  format: MetricFormat;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-600 dark:bg-slate-900">
      <p className="mb-1 font-medium text-slate-800 dark:text-slate-100">
        {label}
      </p>
      <ul className="space-y-0.5">
        {payload.map(p => (
          <li
            key={String(p.dataKey)}
            className="flex items-center justify-between gap-4 text-slate-600 dark:text-slate-300"
          >
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="h-2 w-2 rounded-sm"
                style={{ background: p.color }}
              />
              {p.name}
            </span>
            <span className="font-medium tabular-nums text-slate-900 dark:text-slate-100">
              {typeof p.value === "number" ? formatValue(p.value, format) : "–"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function axes(format: MetricFormat, values: number[], zeroBased = true) {
  const known = values.filter(v => Number.isFinite(v));
  const lo = zeroBased ? 0 : Math.min(...known);
  const hi = known.length ? Math.max(...known) : 1;
  const ticks = niceTicks(Math.min(lo, hi), hi, 4, format === "count");
  return (
    <>
      <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
      <XAxis
        dataKey="label"
        tick={AXIS_TICK}
        tickLine={false}
        axisLine={{ stroke: "var(--viz-axis)" }}
        minTickGap={12}
        interval="preserveStartEnd"
      />
      <YAxis
        tick={AXIS_TICK}
        tickLine={false}
        axisLine={false}
        width={44}
        ticks={ticks}
        domain={[ticks[0], ticks[ticks.length - 1]]}
        tickFormatter={(v: number) => formatAxisValue(v, format)}
      />
    </>
  );
}

export function BarsChart({
  rows,
  series,
  format,
  stacked,
}: {
  rows: Row[];
  series: string[];
  format: MetricFormat;
  stacked?: boolean;
}) {
  const reduced = useReducedMotion();
  return (
    <ResponsiveContainer width="100%" height={HEIGHT}>
      <BarChart data={rows} barGap={2} barCategoryGap="20%">
        {axes(
          format,
          rows.map(r =>
            series.reduce(
              (acc, name) =>
                stacked
                  ? acc + Number(r[name] ?? 0)
                  : Math.max(acc, Number(r[name] ?? 0)),
              0
            )
          )
        )}
        <Tooltip
          cursor={{ fill: "var(--viz-grid)", opacity: 0.5 }}
          content={props => (
            <ChartTooltip
              active={props.active}
              payload={props.payload as readonly TooltipEntry[]}
              label={props.label}
              format={format}
            />
          )}
        />
        {series.map((name, i) => (
          <Bar
            key={name}
            dataKey={name}
            name={name}
            fill={seriesColor(i)}
            stackId={stacked ? "stack" : undefined}
            maxBarSize={24}
            // Only the top of a stack gets the rounded data-end.
            radius={!stacked || i === series.length - 1 ? [4, 4, 0, 0] : 0}
            stroke={stacked ? "var(--viz-surface)" : undefined}
            strokeWidth={stacked ? 1 : 0}
            isAnimationActive={!reduced}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TrendChart({
  rows,
  name,
  format,
  hasPrevious,
  target,
  zeroBased = true,
}: {
  rows: Row[];
  name: string;
  format: MetricFormat;
  hasPrevious: boolean;
  target?: number | null;
  zeroBased?: boolean;
}) {
  const reduced = useReducedMotion();
  const sparse = rows.some(r => r.current === null);
  return (
    <ResponsiveContainer width="100%" height={HEIGHT}>
      <ComposedChart data={rows}>
        {axes(
          format,
          [
            ...rows.flatMap(r => [r.current, r.previous]),
            target ?? null,
          ].filter((v): v is number => typeof v === "number"),
          zeroBased
        )}
        <Tooltip
          cursor={{ stroke: "var(--viz-axis)", strokeWidth: 1 }}
          content={props => (
            <ChartTooltip
              active={props.active}
              payload={props.payload as readonly TooltipEntry[]}
              label={props.label}
              format={format}
            />
          )}
        />
        {hasPrevious && (
          <Line
            dataKey="previous"
            name="Previous period"
            stroke="var(--viz-muted)"
            strokeWidth={1.5}
            dot={false}
            activeDot={{ r: 3 }}
            connectNulls
            isAnimationActive={!reduced}
          />
        )}
        {target ? (
          <ReferenceLine
            y={target}
            stroke="var(--viz-target)"
            strokeWidth={1}
            label={{
              value: "Target",
              position: "insideTopRight",
              fill: "var(--viz-text)",
              fontSize: 11,
            }}
          />
        ) : null}
        <Area
          dataKey="current"
          name={name}
          type="monotone"
          stroke="var(--viz-1)"
          strokeWidth={2}
          fill="var(--viz-1)"
          fillOpacity={zeroBased ? 0.1 : 0}
          baseValue={zeroBased ? 0 : "dataMin"}
          dot={sparse ? { r: 3, fill: "var(--viz-1)", strokeWidth: 0 } : false}
          activeDot={{ r: 4, stroke: "var(--viz-surface)", strokeWidth: 2 }}
          connectNulls
          isAnimationActive={!reduced}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export type LineSeries = {
  key: string;
  name: string;
  /** "line" = smooth trend line, "dots" = raw points without a line. */
  kind: "line" | "dots";
  /** Index into the categorical palette. */
  color: number;
};

/**
 * Several series over one axis, e.g. raw weigh-ins as dots under a moving
 * average line, with an optional goal line.
 */
export function LinesChart({
  rows,
  series,
  format,
  target,
  targetLabel = "Goal",
  zeroBased = false,
  height = HEIGHT,
}: {
  rows: Row[];
  series: LineSeries[];
  format: MetricFormat;
  target?: number | null;
  targetLabel?: string;
  zeroBased?: boolean;
  height?: number;
}) {
  const reduced = useReducedMotion();
  const values = rows
    .flatMap(r => series.map(s => r[s.key]))
    .filter((v): v is number => typeof v === "number");
  if (typeof target === "number") values.push(target);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={rows}>
        {axes(format, values, zeroBased)}
        <Tooltip
          cursor={{ stroke: "var(--viz-axis)", strokeWidth: 1 }}
          content={props => (
            <ChartTooltip
              active={props.active}
              payload={props.payload as readonly TooltipEntry[]}
              label={props.label}
              format={format}
            />
          )}
        />
        {typeof target === "number" ? (
          <ReferenceLine
            y={target}
            stroke="var(--viz-target)"
            strokeDasharray="4 4"
            strokeWidth={1}
            label={{
              value: targetLabel,
              // Above the line on the left, clear of the x-axis ticks.
              position: "insideBottomLeft",
              fill: "var(--viz-text)",
              fontSize: 11,
            }}
          />
        ) : null}
        {series.map(s => (
          <Line
            key={s.key}
            dataKey={s.key}
            name={s.name}
            type="monotone"
            stroke={s.kind === "dots" ? "none" : seriesColor(s.color)}
            strokeWidth={2}
            dot={
              s.kind === "dots"
                ? { r: 2.5, fill: seriesColor(s.color), strokeWidth: 0 }
                : rows.length < 3
                  ? { r: 3, fill: seriesColor(s.color), strokeWidth: 0 }
                  : false
            }
            activeDot={{ r: 4, stroke: "var(--viz-surface)", strokeWidth: 2 }}
            connectNulls
            isAnimationActive={!reduced}
          />
        ))}
      </ComposedChart>
    </ResponsiveContainer>
  );
}
