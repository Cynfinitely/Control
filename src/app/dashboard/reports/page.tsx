import Link from "next/link";
import { requireModule } from "@/lib/session";
import { buildReport } from "@/lib/reports";
import {
  activeShortcut,
  buildReportUrl,
  currentRangeParams,
  parseReportRange,
  reportShortcuts,
  shiftReportRange,
  type ReportRangeParams,
} from "@/lib/reports/range";
import { getDisabledModules } from "@/lib/queries/modules";
import { toDateInputValue } from "@/lib/date";
import PageHeader from "@/components/PageHeader";
import EmptyState from "@/components/EmptyState";
import ReportRangeBar from "./ReportRangeBar";
import ReportOverview from "./ReportOverview";
import ModuleReportCard from "./ModuleReportCard";
import PrintButton from "./PrintButton";

export const metadata = { title: "Reports" };

const RESET_TEXT: Record<string, string> = {
  day: "Today",
  week: "This week",
  month: "This month",
  quarter: "This quarter",
  year: "This year",
};

function pick(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ReportsPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await props.searchParams;
  const user = await requireModule("reports");
  const now = new Date();
  const params: ReportRangeParams = {
    range: pick(sp.range),
    anchor: pick(sp.anchor),
    from: pick(sp.from),
    to: pick(sp.to),
    period: pick(sp.period),
  };
  const range = parseReportRange(params, now);
  const disabled = await getDisabledModules(user.id);
  const report = await buildReport(user.id, range, disabled, now);

  const active = report.modules.filter(m => m.hasData);
  const idle = report.modules.filter(m => !m.hasData);
  const compareLabel = range.previous.label;
  const shortcut = activeShortcut(range, now);
  const canReset = !range.isCurrent && range.preset in RESET_TEXT;

  return (
    <div>
      <PageHeader
        help="reports"
        title="Reports"
        description="How your modules are trending, compared with the period before."
        action={<PrintButton />}
      />

      <ReportRangeBar
        label={range.label}
        sublabel={range.sublabel}
        compareLabel={compareLabel}
        shortcuts={reportShortcuts(now).map(s => ({
          id: s.id,
          label: s.label,
          group: s.group,
          href: buildReportUrl(s.params),
        }))}
        activeShortcut={shortcut?.id ?? null}
        prevHref={buildReportUrl(shiftReportRange(range, -1))}
        nextHref={
          range.canGoNext ? buildReportUrl(shiftReportRange(range, 1)) : null
        }
        resetHref={canReset ? buildReportUrl(currentRangeParams(range)) : null}
        resetText={RESET_TEXT[range.preset] ?? "Today"}
        from={toDateInputValue(range.from)}
        to={toDateInputValue(range.end)}
        today={toDateInputValue(now)}
      />

      {report.modules.length === 0 ? (
        <EmptyState
          icon="chart"
          title="Nothing to report yet"
          description="Reports summarize the modules you have switched on. Turn modules on in Settings and start logging to see your numbers here."
          actionLabel="Open Settings"
          actionHref="/dashboard/settings#modules"
        />
      ) : active.length === 0 ? (
        <EmptyState
          icon="chart"
          title="No activity in this range"
          description="Nothing was logged in this range or the one before. Pick a different range, or start logging in your modules."
        />
      ) : (
        <div className="space-y-6">
          <ReportOverview
            overview={report.overview}
            modules={report.modules}
            compareLabel={compareLabel}
          />
          {active.map(m => (
            <ModuleReportCard
              key={m.module}
              report={m}
              axis={report.axis}
              previousAxis={report.previousAxis}
              compareLabel={compareLabel}
            />
          ))}
        </div>
      )}

      {idle.length > 0 && active.length > 0 && (
        <section aria-labelledby="idle-title" className="mt-8">
          <h2 id="idle-title" className="eyebrow mb-3">
            Nothing logged in this range
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {idle.map(m => (
              <li
                key={m.module}
                className="tile flex items-center justify-between gap-3"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
                    {m.title}
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {m.empty.text}
                  </span>
                </span>
                <Link
                  href={m.empty.actionHref}
                  className="link shrink-0 text-xs"
                >
                  {m.empty.actionLabel}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
