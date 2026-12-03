import clsx from "clsx";
import Icon from "@/components/Icon";
import ScoreRing from "@/components/charts/ScoreRing";
import ActivityHeatmap from "@/components/charts/ActivityHeatmap";
import type { ReportOverview as Overview } from "@/lib/reports";
import type { ModuleReport } from "@/lib/reports/types";
import { InsightItem } from "./ModuleReportCard";

type Props = {
  overview: Overview;
  modules: ModuleReport[];
  compareLabel: string;
};

function InsightColumn({
  title,
  empty,
  items,
  titles,
}: {
  title: string;
  empty: string;
  items: Overview["highlights"];
  titles: Map<string, string>;
}) {
  return (
    <div className="min-w-0">
      <h3 className="subsection-title mb-1">{title}</h3>
      {items.length ? (
        <ul>
          {items.map(i => (
            <li key={i.id}>
              <InsightItem insight={i} showModule={titles.get(i.module)} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-1.5 text-sm text-slate-500 dark:text-slate-400">
          {empty}
        </p>
      )}
    </div>
  );
}

/** Overall score, highlights, attention items, per-module scores and activity. */
export default function ReportOverview({
  overview,
  modules,
  compareLabel,
}: Props) {
  const titles = new Map(modules.map(m => [m.module as string, m.title]));
  const withData = modules.filter(m => m.hasData);
  const delta =
    overview.score !== null && overview.previousScore !== null
      ? overview.score - overview.previousScore
      : null;

  return (
    <section aria-labelledby="overview-title" className="space-y-4">
      <h2 id="overview-title" className="sr-only">
        Overview
      </h2>
      <div className="card grid gap-6 lg:grid-cols-[auto_1fr_1fr]">
        <div className="flex items-center gap-4 lg:flex-col lg:items-start">
          <ScoreRing score={overview.score} label="Overall score" />
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Overall score
            </p>
            {delta !== null ? (
              <p
                className={clsx(
                  "text-sm font-medium tabular-nums",
                  delta > 0 && "text-green-700 dark:text-green-400",
                  delta < 0 && "text-red-700 dark:text-red-400",
                  delta === 0 && "text-slate-500 dark:text-slate-400"
                )}
              >
                {delta === 0
                  ? "Same as"
                  : `${delta > 0 ? "+" : "−"}${Math.abs(delta)} pts vs`}{" "}
                <span className="font-normal text-slate-500 dark:text-slate-400">
                  {compareLabel}
                </span>
              </p>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No earlier data to compare
              </p>
            )}
            <p className="mt-1 max-w-[16rem] text-xs text-slate-500 dark:text-slate-400">
              The average of each module&apos;s score. Each module explains its
              own score below.
            </p>
          </div>
        </div>
        <InsightColumn
          title="Highlights"
          empty="No standout wins yet in this range."
          items={overview.highlights}
          titles={titles}
        />
        <InsightColumn
          title="Needs attention"
          empty="Nothing needs attention. Nice."
          items={overview.attention}
          titles={titles}
        />
      </div>

      {withData.length > 0 && (
        <nav aria-label="Jump to module" className="no-print">
          <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {withData.map(m => (
              <li key={m.module} className="shrink-0">
                <a
                  href={`#module-${m.module}`}
                  className="chip chip-idle gap-2 pr-2"
                >
                  <Icon name={m.icon} className="h-4 w-4 text-brand-500" />
                  {m.title}
                  <span className="rounded-full bg-white px-1.5 text-xs tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {m.score ?? "–"}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {overview.activity.length >= 14 && withData.length > 0 && (
        <div className="card">
          <h3 className="subsection-title">Activity</h3>
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            How many modules you logged something in, per day.
          </p>
          <ActivityHeatmap
            days={overview.activity}
            max={Math.max(1, withData.filter(m => m.activeDays.length).length)}
          />
        </div>
      )}
    </section>
  );
}
