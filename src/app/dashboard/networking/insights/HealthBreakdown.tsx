import clsx from "clsx";
import { STATUS_LABELS } from "@/lib/networking-rhythm";
import type { HealthSlice } from "@/lib/networking";

const COLOURS: Record<HealthSlice["status"], string> = {
  "on-track": "bg-green-500",
  "due-soon": "bg-brand-500",
  drifting: "bg-amber-500",
  never: "bg-slate-400 dark:bg-slate-500",
  snoozed: "bg-slate-300 dark:bg-slate-600",
  untracked: "bg-slate-200 dark:bg-slate-700",
};

// Healthy first, reading left to right.
const ORDER: HealthSlice["status"][] = [
  "on-track",
  "due-soon",
  "drifting",
  "never",
  "snoozed",
  "untracked",
];

/** One stacked bar for everyone's status, with a labelled legend. */
export default function HealthBreakdown({ health }: { health: HealthSlice[] }) {
  const slices = ORDER.map(status => ({
    status,
    count: health.find(h => h.status === status)?.count ?? 0,
  })).filter(s => s.count > 0);
  const total = slices.reduce((n, s) => n + s.count, 0);
  if (total === 0) return null;
  const tracked =
    total - (slices.find(s => s.status === "untracked")?.count ?? 0);
  const healthy = slices
    .filter(s => s.status === "on-track" || s.status === "due-soon")
    .reduce((n, s) => n + s.count, 0);

  return (
    <div>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">
        {tracked > 0 ? (
          <>
            <span className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {Math.round((healthy / tracked) * 100)}%
            </span>{" "}
            of the people you track are within their rhythm.
          </>
        ) : (
          "Set a rhythm on people to track how close you are."
        )}
      </p>
      <div
        className="flex h-3 w-full overflow-hidden rounded-full"
        aria-hidden="true"
      >
        {slices.map(s => (
          <div
            key={s.status}
            className={clsx("h-full", COLOURS[s.status])}
            style={{ width: `${(s.count / total) * 100}%` }}
          />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {slices.map(s => (
          <li key={s.status} className="flex items-center gap-1.5">
            <span
              className={clsx("h-2.5 w-2.5 rounded-full", COLOURS[s.status])}
              aria-hidden="true"
            />
            <span className="text-slate-600 dark:text-slate-300">
              {STATUS_LABELS[s.status]}
            </span>
            <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {s.count}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
