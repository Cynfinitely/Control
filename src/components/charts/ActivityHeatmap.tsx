"use client";

import { useState } from "react";
import clsx from "clsx";
import { formatDate } from "@/lib/date";

type Day = { date: string; count: number };

type Props = {
  days: Day[];
  /** Number of modules that could have activity; sets the top of the scale. */
  max: number;
  /** What one unit of `count` is, for the readout. Defaults to "module". */
  unit?: string;
};

// One hue, light → dark (sequential). Level 0 is the empty track.
const LEVELS = [
  "bg-slate-100 dark:bg-slate-700/60",
  "bg-brand-200 dark:bg-brand-900",
  "bg-brand-300 dark:bg-brand-700",
  "bg-brand-500 dark:bg-brand-500",
  "bg-brand-700 dark:bg-brand-300",
];

function level(count: number, max: number): number {
  if (count <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((count / Math.max(max, 1)) * 4)));
}

const parse = (key: string) => new Date(`${key}T00:00:00`);

/**
 * Calendar heatmap: one column per week (Mon–Sun), darker = more modules
 * logged that day. Hover a day to read it out.
 */
export default function ActivityHeatmap({ days, max, unit = "module" }: Props) {
  const [active, setActive] = useState<Day | null>(null);
  if (!days.length) return null;

  // Pad the first week so columns start on Monday.
  const lead = (parse(days[0].date).getDay() + 6) % 7;
  const cells: (Day | null)[] = [...Array(lead).fill(null), ...days];
  const weeks: (Day | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  const activeDays = days.filter(d => d.count > 0).length;
  const readout = active
    ? `${formatDate(parse(active.date))}: ${
        active.count === 0
          ? "nothing logged"
          : `${active.count} ${unit}${active.count === 1 ? "" : "s"} logged`
      }`
    : `Active on ${activeDays} of ${days.length} days`;

  return (
    <div>
      <div
        className="flex gap-[3px] overflow-x-auto pb-1"
        role="img"
        aria-label={`Daily activity: active on ${activeDays} of ${days.length} days`}
      >
        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-col gap-[3px]">
            {week.map((d, di) =>
              d ? (
                <span
                  key={d.date}
                  title={`${formatDate(parse(d.date))}: ${d.count} ${unit}${d.count === 1 ? "" : "s"} logged`}
                  className={clsx(
                    "h-3.5 w-3.5 rounded-[3px] outline-offset-1",
                    LEVELS[level(d.count, max)]
                  )}
                  onMouseEnter={() => setActive(d)}
                  onMouseLeave={() => setActive(null)}
                />
              ) : (
                <span key={`pad-${di}`} className="h-3.5 w-3.5" aria-hidden />
              )
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <p aria-live="polite">{readout}</p>
        <div className="flex items-center gap-1" aria-hidden>
          <span>Less</span>
          {LEVELS.map(cls => (
            <span key={cls} className={clsx("h-3 w-3 rounded-[3px]", cls)} />
          ))}
          <span>More</span>
        </div>
      </div>
    </div>
  );
}
