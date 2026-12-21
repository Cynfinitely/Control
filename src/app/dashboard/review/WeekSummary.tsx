import { formatCounts } from "@/lib/habits";
import { formatMinutes } from "@/lib/youtube";
import type {
  WeekSummary as Summary,
  WeightPeriod,
} from "@/lib/review-summary";

function weightText(p: WeightPeriod): string {
  return p.average === null
    ? "—"
    : `${p.average} kg (${p.samples} day${p.samples === 1 ? "" : "s"})`;
}

/** Measured progress for the review week; modules that are off are left out. */
export default function WeekSummary({ summary }: { summary: Summary }) {
  const rows: { label: string; value: string; hint?: string }[] = [];
  if (summary.exercise) {
    rows.push({
      label: "Strength sessions",
      value: String(summary.exercise.strengthSessions),
    });
    rows.push({
      label: "Walking",
      value: formatMinutes(summary.exercise.walkingMinutes),
    });
  }
  if (summary.weight) {
    rows.push({
      label: "Weight, this week",
      value: weightText(summary.weight.current),
      hint: "Average of each day's last weigh-in",
    });
    rows.push({
      label: "Weight, previous 7 days",
      value: weightText(summary.weight.previous),
    });
  }
  if (summary.youtube) {
    rows.push({
      label: "Production time",
      value: formatMinutes(summary.youtube.productionMinutes),
    });
    rows.push({ label: "Releases", value: String(summary.youtube.releases) });
    rows.push({
      label: "Subscriber change",
      value:
        summary.youtube.subscriberChange === null
          ? "—"
          : `${summary.youtube.subscriberChange >= 0 ? "+" : ""}${summary.youtube.subscriberChange}`,
    });
  }

  if (rows.length === 0 && !summary.habits) return null;

  return (
    <section aria-labelledby="week-summary-title" className="card mb-6">
      <h2 id="week-summary-title" className="section-title mb-1">
        This week in numbers
      </h2>
      <p className="mb-3 text-sm text-muted">
        {summary.start} – {summary.end}. Blank means nothing was recorded.
      </p>
      {rows.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
          {rows.map(r => (
            <div key={r.label} title={r.hint}>
              <dt className="text-muted">{r.label}</dt>
              <dd className="font-medium tabular-nums">{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {summary.habits && summary.habits.habits.length > 0 && (
        <div className="mt-4">
          <h3 className="subsection-title mb-1">Habit coverage</h3>
          <ul className="text-sm">
            {summary.habits.habits.map(h => (
              <li key={h.id}>
                {h.name}
                <span className="text-muted">
                  {" "}
                  · {formatCounts(h.counts)} ({h.coverage}% logged)
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
