import { formatDate } from "@/lib/date";
import { shortDate, uniqueLabels } from "@/lib/exercise/format";
import { formatMinutes } from "@/lib/exercise/overview";
import { formatPaceSec, paceSecPerKm } from "@/lib/exercise/progress";
import { ACTIVITY_LABELS, activityIcon } from "@/lib/exercise/session";
import Icon from "@/components/Icon";
import MetricChart from "../charts/MetricChart";

export type CardioRow = {
  date: Date;
  activityType: string;
  durationMin: number | null;
  distanceM: number | null;
};

const TYPES = ["run", "walk", "swim", "other"] as const;

function formatDistance(type: string, m: number): string {
  return type === "swim"
    ? `${Math.round(m).toLocaleString("en-GB")} m`
    : `${(m / 1000).toFixed(1)} km`;
}

/** Totals per cardio type in range and the run pace trend. */
export default function CardioSection({ rows }: { rows: CardioRow[] }) {
  const totals = TYPES.map(type => {
    const list = rows.filter(r => r.activityType === type);
    return {
      type,
      count: list.length,
      minutes: list.reduce((a, r) => a + (r.durationMin ?? 0), 0),
      distanceM: list.reduce((a, r) => a + (r.distanceM ?? 0), 0),
    };
  }).filter(t => t.count > 0);

  const runs = rows
    .filter(r => r.activityType === "run")
    .map(r => ({ r, pace: paceSecPerKm(r.distanceM, r.durationMin) }))
    .filter((x): x is { r: CardioRow; pace: number } => x.pace !== null)
    .sort((a, b) => a.r.date.getTime() - b.r.date.getTime());

  return (
    <section className="card" aria-labelledby="cardio-title">
      <h2 id="cardio-title" className="section-title mb-3">
        Cardio
      </h2>
      {totals.length === 0 ? (
        <p className="text-sm text-muted">
          No runs, walks, swims or other activities in this range.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {totals.map(t => (
            <li key={t.type} className="tile flex items-start gap-3">
              <Icon
                name={activityIcon(t.type)}
                className="mt-0.5 h-5 w-5 shrink-0 text-brand-500 dark:text-brand-300"
              />
              <div className="min-w-0">
                <p className="text-xs text-muted">
                  {ACTIVITY_LABELS[t.type]} · {t.count}×
                </p>
                <p className="font-semibold tabular-nums">
                  {t.distanceM > 0
                    ? formatDistance(t.type, t.distanceM)
                    : formatMinutes(t.minutes)}
                </p>
                {t.distanceM > 0 && t.minutes > 0 && (
                  <p className="text-xs text-muted">
                    {formatMinutes(t.minutes)}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {runs.length >= 2 && (
        <div className="mt-5">
          <MetricChart
            title="Run pace"
            subtitle="Minutes per km. Lower is faster."
            format="decimal"
            rows={runs.map(({ r, pace }) => ({
              label: shortDate(r.date),
              pace: Math.round((pace / 60) * 100) / 100,
            }))}
            series={[
              { key: "pace", name: "Pace (min/km)", kind: "line", color: 0 },
            ]}
            table={{
              head: ["Date", "Pace", "Distance"],
              rows: uniqueLabels(
                [...runs].reverse().map(({ r }) => formatDate(r.date))
              ).map((label, i) => {
                const { r, pace } = runs[runs.length - 1 - i];
                return [
                  label,
                  formatPaceSec(pace),
                  formatDistance("run", r.distanceM ?? 0),
                ];
              }),
            }}
          />
        </div>
      )}
    </section>
  );
}
