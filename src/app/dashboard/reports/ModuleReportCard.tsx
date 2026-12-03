import Link from "next/link";
import clsx from "clsx";
import Icon from "@/components/Icon";
import StatCard, { type StatDelta } from "@/components/StatCard";
import CollapsibleSection from "@/components/CollapsibleSection";
import ReportChart from "@/components/charts/ReportChart";
import ScoreRing from "@/components/charts/ScoreRing";
import {
  compareMetric,
  formatDelta,
  formatMetricValue,
  type Metric,
} from "@/lib/reports/metrics";
import type { Insight, ModuleReport } from "@/lib/reports/types";

type Props = {
  report: ModuleReport;
  axis: string[];
  previousAxis: string[];
  compareLabel: string;
};

export function metricDelta(
  m: Metric,
  compareLabel: string
): StatDelta | undefined {
  const c = compareMetric(m);
  if (!c || c.delta === null) return undefined;
  return {
    text: formatDelta(c, m.format),
    direction: c.direction,
    tone: c.tone,
    title: `vs ${compareLabel} (${formatMetricValue(m.previous ?? null, m.format)})`,
  };
}

const INSIGHT_STYLE: Record<
  Insight["kind"],
  { icon: string; className: string; label: string }
> = {
  win: {
    icon: "check",
    className:
      "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300",
    label: "Win",
  },
  watch: {
    icon: "alert",
    className:
      "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    label: "Needs attention",
  },
  info: {
    icon: "info",
    className:
      "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
    label: "Observation",
  },
};

export function InsightItem({
  insight,
  showModule,
}: {
  insight: Insight;
  showModule?: string;
}) {
  const style = INSIGHT_STYLE[insight.kind];
  const body = (
    <>
      <span
        className={clsx(
          "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
          style.className
        )}
      >
        <Icon name={style.icon} className="h-3.5 w-3.5" />
        <span className="sr-only">{style.label}: </span>
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
          {insight.title}
        </span>
        {(insight.detail || showModule) && (
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            {showModule && (
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {showModule}
                {insight.detail ? " · " : ""}
              </span>
            )}
            {insight.detail}
          </span>
        )}
      </span>
    </>
  );
  return insight.href ? (
    <Link
      href={insight.href}
      className="-mx-2 flex gap-3 rounded-lg px-2 py-1.5 transition hover:bg-slate-50 dark:hover:bg-slate-700/40"
    >
      {body}
    </Link>
  ) : (
    <div className="flex gap-3 py-1.5">{body}</div>
  );
}

function progressOf(m: Metric): number | undefined {
  if (!m.target || m.value === null) return undefined;
  return (m.value / m.target) * 100;
}

/** One module's section: KPIs with deltas, charts, insights and all metrics. */
export default function ModuleReportCard({
  report,
  axis,
  previousAxis,
  compareLabel,
}: Props) {
  const scoreDelta =
    report.score !== null && report.previousScore !== null
      ? report.score - report.previousScore
      : null;

  return (
    <section
      id={`module-${report.module}`}
      aria-labelledby={`module-${report.module}-title`}
      className="card scroll-mt-28 space-y-5"
    >
      <header className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-400">
          <Icon name={report.icon} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`module-${report.module}-title`} className="section-title">
            {report.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {report.scoreBasis}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-xs text-slate-500 dark:text-slate-400">Score</p>
            {scoreDelta !== null && scoreDelta !== 0 && (
              <p
                className={clsx(
                  "text-xs font-medium tabular-nums",
                  scoreDelta > 0
                    ? "text-green-700 dark:text-green-400"
                    : "text-red-700 dark:text-red-400"
                )}
              >
                {scoreDelta > 0 ? "+" : "−"}
                {Math.abs(scoreDelta)} pts
              </p>
            )}
          </div>
          <ScoreRing
            score={report.score}
            size={48}
            stroke={5}
            label={`${report.title} score`}
          />
        </div>
      </header>

      <div
        className={clsx(
          "grid grid-cols-2 gap-3",
          report.headline.length >= 4 && "lg:grid-cols-4",
          report.headline.length === 3 && "lg:grid-cols-3"
        )}
      >
        {report.headline.map(m => (
          <StatCard
            key={m.id}
            surface="tile"
            size="sm"
            label={m.label}
            value={formatMetricValue(m.value, m.format, m.signed)}
            delta={metricDelta(m, compareLabel)}
            trend={m.series}
            hint={m.hint}
            progress={progressOf(m)}
            tone={
              m.polarity === "up" && (progressOf(m) ?? 0) >= 100
                ? "good"
                : "default"
            }
            href={m.href}
            className="hover:bg-brand-50 dark:hover:bg-brand-950/60"
          />
        ))}
      </div>

      {report.charts.length > 0 && (
        <div
          className={clsx(
            "grid gap-6",
            report.charts.length > 1 && "lg:grid-cols-2"
          )}
        >
          {report.charts.map(spec => (
            <ReportChart
              key={spec.id}
              spec={spec}
              axis={axis}
              previousAxis={previousAxis}
            />
          ))}
        </div>
      )}

      {report.insights.length > 0 && (
        <div>
          <h3 className="subsection-title mb-1">What stands out</h3>
          <ul>
            {report.insights.map(i => (
              <li key={i.id}>
                <InsightItem insight={i} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <CollapsibleSection title="All metrics" as="h3">
        <div className="table-wrap mt-2">
          <table className="w-full text-left text-sm tabular-nums">
            <thead className="text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Metric
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  This period
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Previous
                </th>
                <th scope="col" className="py-2 font-medium">
                  Change
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {report.details.map(m => {
                const c = compareMetric(m);
                return (
                  <tr key={m.id}>
                    <th
                      scope="row"
                      className="py-2 pr-3 font-normal text-slate-600 dark:text-slate-300"
                    >
                      {m.label}
                    </th>
                    <td className="py-2 pr-3 font-medium text-slate-900 dark:text-slate-100">
                      {formatMetricValue(m.value, m.format, m.signed)}
                    </td>
                    <td className="py-2 pr-3 text-slate-500 dark:text-slate-400">
                      {m.previous === undefined
                        ? "Current"
                        : formatMetricValue(m.previous, m.format)}
                    </td>
                    <td
                      className={clsx(
                        "py-2",
                        c?.tone === "good" &&
                          "text-green-700 dark:text-green-400",
                        c?.tone === "bad" && "text-red-700 dark:text-red-400",
                        (!c || c.tone === "neutral") &&
                          "text-slate-500 dark:text-slate-400"
                      )}
                    >
                      {c ? formatDelta(c, m.format) : "–"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>
    </section>
  );
}
