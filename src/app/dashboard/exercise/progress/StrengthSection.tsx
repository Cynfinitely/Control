import Link from "next/link";
import clsx from "clsx";
import { formatDate } from "@/lib/date";
import { formatSigned } from "@/lib/exercise/body";
import { shortDate, uniqueLabels } from "@/lib/exercise/format";
import {
  PR_LABELS,
  formatKg,
  type ExerciseSummary,
  type PrEvent,
} from "@/lib/exercise/strength";
import EmptyState from "@/components/EmptyState";
import Icon from "@/components/Icon";
import MetricChart from "../charts/MetricChart";

const CHIP_COUNT = 8;

function setLabel(s: { reps: number | null; weightKg: number | null }) {
  if (s.reps && s.weightKg) return `${s.reps} × ${formatKg(s.weightKg)}`;
  if (s.weightKg) return formatKg(s.weightKg);
  return s.reps ? `${s.reps} reps` : "—";
}

/**
 * Per-exercise progress (best e1RM and top weight per session) plus the
 * latest personal records.
 */
export default function StrengthSection({
  summaries,
  selectedKey,
  from,
  prs,
  exerciseHref,
}: {
  summaries: ExerciseSummary[];
  selectedKey?: string;
  from: Date;
  prs: PrEvent[];
  exerciseHref: (key: string) => string;
}) {
  if (summaries.length === 0) {
    return (
      <section className="card" aria-labelledby="strength-title">
        <h2 id="strength-title" className="section-title mb-3">
          Strength
        </h2>
        <EmptyState
          variant="inline"
          icon="dumbbell"
          headingLevel="h3"
          title="No sets logged yet"
          description="Log sets in a gym session and your lifts will chart here, with personal records."
        />
      </section>
    );
  }

  const top = summaries.slice(0, CHIP_COUNT);
  const selected = summaries.find(s => s.key === selectedKey) ?? summaries[0];
  if (!top.includes(selected)) top.push(selected);
  const sessions = selected.sessions.filter(s => s.date >= from);
  const firstE1rm = sessions.find(s => s.bestE1rm != null)?.bestE1rm ?? null;
  const lastE1rm =
    [...sessions].reverse().find(s => s.bestE1rm != null)?.bestE1rm ?? null;
  const loaded = selected.sessions.some(s => s.bestE1rm != null);
  const rows = sessions.map(s => ({
    label: shortDate(s.date),
    e1rm: s.bestE1rm,
    top: loaded ? s.topWeight : s.maxReps,
  }));

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <section className="card lg:col-span-2" aria-labelledby="strength-title">
        <h2 id="strength-title" className="section-title mb-3">
          Strength
        </h2>
        <nav aria-label="Exercises" className="mb-4 flex flex-wrap gap-1.5">
          {top.map(s => (
            <Link
              key={s.key}
              href={exerciseHref(s.key)}
              scroll={false}
              aria-current={s.key === selected.key ? "true" : undefined}
              className={clsx(
                "chip",
                s.key === selected.key ? "chip-active" : "chip-idle"
              )}
            >
              {s.name}
            </Link>
          ))}
        </nav>

        <dl className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="tile">
            <dt className="text-xs text-muted">Best e1RM</dt>
            <dd className="font-semibold tabular-nums">
              {selected.bestE1rm ? formatKg(selected.bestE1rm) : "—"}
            </dd>
          </div>
          <div className="tile">
            <dt className="text-xs text-muted">Best set</dt>
            <dd className="font-semibold tabular-nums">
              {selected.bestSet ? setLabel(selected.bestSet) : "—"}
            </dd>
          </div>
          <div className="tile">
            <dt className="text-xs text-muted">Sessions in range</dt>
            <dd className="font-semibold tabular-nums">{sessions.length}</dd>
          </div>
          <div className="tile">
            <dt className="text-xs text-muted">e1RM change</dt>
            <dd
              className={clsx(
                "font-semibold tabular-nums",
                firstE1rm != null &&
                  lastE1rm != null &&
                  lastE1rm > firstE1rm &&
                  "text-green-700 dark:text-green-400"
              )}
            >
              {firstE1rm != null && lastE1rm != null && sessions.length > 1
                ? formatSigned(lastE1rm - firstE1rm, "kg")
                : "—"}
            </dd>
          </div>
        </dl>

        {sessions.length < 2 ? (
          <p className="text-sm text-muted">
            {sessions.length === 0
              ? `No ${selected.name} sessions in this range.`
              : `Log ${selected.name} again to see a trend.`}
          </p>
        ) : (
          <MetricChart
            title={selected.name}
            subtitle={
              loaded
                ? "Estimated one-rep max and heaviest set per session"
                : "Most reps per session"
            }
            format={loaded ? "kg" : "count"}
            rows={rows}
            series={
              loaded
                ? [
                    { key: "e1rm", name: "Est. 1RM", kind: "line", color: 0 },
                    { key: "top", name: "Top weight", kind: "dots", color: 1 },
                  ]
                : [{ key: "top", name: "Max reps", kind: "line", color: 0 }]
            }
            table={{
              head: loaded
                ? ["Date", "Est. 1RM", "Top weight", "Volume"]
                : ["Date", "Max reps", "Sets"],
              rows: uniqueLabels(
                [...sessions].reverse().map(s => formatDate(s.date))
              ).map((label, i) => {
                const s = sessions[sessions.length - 1 - i];
                return loaded
                  ? [
                      label,
                      s.bestE1rm ? formatKg(s.bestE1rm) : "—",
                      s.topWeight ? formatKg(s.topWeight) : "—",
                      formatKg(s.volume),
                    ]
                  : [label, String(s.maxReps ?? "—"), String(s.sets)];
              }),
            }}
          />
        )}
      </section>

      <section className="card" aria-labelledby="records-title">
        <h2
          id="records-title"
          className="section-title mb-3 flex items-center gap-2"
        >
          <Icon name="trophy" className="h-5 w-5 text-amber-500" />
          Recent records
        </h2>
        {prs.length === 0 ? (
          <p className="text-sm text-muted">
            Beat a previous best on any lift and it shows up here.
          </p>
        ) : (
          <ol className="space-y-2">
            {prs.map(pr => (
              <li key={pr.set.id}>
                <Link
                  href={`/dashboard/exercise/${pr.workoutId}`}
                  className="group block rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-700/40"
                >
                  <p className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-medium text-slate-800 group-hover:text-brand-700 dark:text-slate-100 dark:group-hover:text-brand-300">
                      {pr.name}
                    </span>
                    <span className="shrink-0 text-xs text-muted">
                      {shortDate(pr.date)}
                    </span>
                  </p>
                  <p className="text-xs text-muted">
                    <span className="tabular-nums text-slate-700 dark:text-slate-200">
                      {setLabel(pr.set)}
                    </span>
                    {" · "}
                    {pr.kinds.map(k => PR_LABELS[k]).join(", ")}
                  </p>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
