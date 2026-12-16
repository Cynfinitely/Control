"use client";

import { useRef, useState } from "react";
import clsx from "clsx";
import Icon from "@/components/Icon";
import { addDays, startOfDay, startOfWeek, toDateInputValue } from "@/lib/date";

type Props = {
  /** Committed range as yyyy-mm-dd. */
  from: string;
  to: string;
  /** Latest selectable day (yyyy-mm-dd), e.g. today. */
  max?: string;
  /** Called once both ends are picked, with from ≤ to. */
  onSelect: (from: string, to: string) => void;
  /** Months shown side by side from `sm` up; one on small screens. */
  months?: 1 | 2;
};

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const parse = (key: string) => new Date(`${key}T00:00:00`);
const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const addMonths = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth() + n, 1);

function monthGrid(month: Date): (Date | null)[] {
  const first = monthStart(month);
  const lead = (first.getDay() + 6) % 7;
  const daysIn = new Date(
    first.getFullYear(),
    first.getMonth() + 1,
    0
  ).getDate();
  const cells: (Date | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= daysIn; d++)
    cells.push(new Date(first.getFullYear(), first.getMonth(), d));
  while (cells.length % 7) cells.push(null);
  return cells;
}

/**
 * Click (or Enter) a start day, then an end day. Hovering previews the range.
 * Arrow keys move by day/week, PageUp/PageDown by month, Home/End to the week's
 * ends, Escape cancels a half-picked range.
 */
export default function DateRangeCalendar({
  from,
  to,
  max,
  onSelect,
  months = 2,
}: Props) {
  const maxDay = max ? parse(max) : null;
  const [view, setView] = useState(() =>
    addMonths(monthStart(parse(to)), months === 2 ? -1 : 0)
  );
  const [pending, setPending] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState(to);
  const gridRef = useRef<HTMLDivElement>(null);

  const disabled = (d: Date) => Boolean(maxDay && d > maxDay);
  const visible = Array.from({ length: months }, (_, i) => addMonths(view, i));

  // Range shown: the pending pick plus hover preview, else the committed range.
  let lo = from;
  let hi = to;
  if (pending) {
    const other = hover ?? pending;
    [lo, hi] = pending <= other ? [pending, other] : [other, pending];
  }

  function pick(key: string) {
    if (!pending) {
      setPending(key);
      return;
    }
    const [a, b] = pending <= key ? [pending, key] : [key, pending];
    setPending(null);
    setHover(null);
    onSelect(a, b);
  }

  function moveFocus(next: Date) {
    let target = startOfDay(next);
    if (maxDay && target > maxDay) target = maxDay;
    const key = toDateInputValue(target);
    setFocus(key);
    if (pending) setHover(key);
    const first = view;
    const last = addMonths(view, months - 1);
    if (target < first) setView(monthStart(target));
    else if (target >= addMonths(last, 1))
      setView(addMonths(monthStart(target), -(months - 1)));
    // Focus after React renders the new cell.
    requestAnimationFrame(() =>
      gridRef.current
        ?.querySelector<HTMLButtonElement>(`[data-day="${key}"]`)
        ?.focus()
    );
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const d = parse(focus);
    const moves: Record<string, () => Date> = {
      ArrowLeft: () => addDays(d, -1),
      ArrowRight: () => addDays(d, 1),
      ArrowUp: () => addDays(d, -7),
      ArrowDown: () => addDays(d, 7),
      PageUp: () => new Date(d.getFullYear(), d.getMonth() - 1, d.getDate()),
      PageDown: () => new Date(d.getFullYear(), d.getMonth() + 1, d.getDate()),
      Home: () => startOfWeek(d),
      End: () => addDays(startOfWeek(d), 6),
    };
    if (moves[e.key]) {
      e.preventDefault();
      moveFocus(moves[e.key]());
    } else if (e.key === "Escape" && pending) {
      e.preventDefault();
      e.stopPropagation();
      setPending(null);
      setHover(null);
    }
  }

  const nextDisabled = Boolean(maxDay && addMonths(view, months) > maxDay);

  return (
    <div ref={gridRef} onKeyDown={onKeyDown}>
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          className="btn-icon sm:h-9 sm:w-9"
          aria-label="Previous month"
          onClick={() => setView(v => addMonths(v, -1))}
        >
          <Icon name="chevronLeft" className="h-4 w-4" />
        </button>
        <p
          className="text-xs text-slate-500 dark:text-slate-400"
          aria-live="polite"
        >
          {pending ? "Now pick the end date" : "Pick a start date"}
        </p>
        <button
          type="button"
          className="btn-icon sm:h-9 sm:w-9"
          aria-label="Next month"
          disabled={nextDisabled}
          onClick={() => setView(v => addMonths(v, 1))}
        >
          <Icon name="chevronRight" className="h-4 w-4" />
        </button>
      </div>
      <div className="flex gap-6">
        {visible.map((month, mi) => (
          <div
            key={month.toISOString()}
            className={clsx(mi > 0 && "hidden lg:block")}
          >
            <p className="mb-2 text-center text-sm font-semibold text-slate-900 dark:text-slate-100">
              {month.toLocaleDateString("en-GB", {
                month: "long",
                year: "numeric",
              })}
            </p>
            <table role="grid" className="border-collapse">
              <thead>
                <tr>
                  {WEEKDAYS.map(w => (
                    <th
                      key={w}
                      scope="col"
                      className="h-8 w-9 text-center text-xs font-medium text-slate-500 dark:text-slate-400"
                    >
                      {w}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from(
                  { length: monthGrid(month).length / 7 },
                  (_, row) => (
                    <tr key={row}>
                      {monthGrid(month)
                        .slice(row * 7, row * 7 + 7)
                        .map((d, ci) => {
                          if (!d) return <td key={ci} />;
                          const key = toDateInputValue(d);
                          const off = disabled(d);
                          const isEdge = key === lo || key === hi;
                          const inRange = key > lo && key < hi;
                          return (
                            <td
                              key={key}
                              className={clsx(
                                "p-0",
                                inRange && "bg-brand-50 dark:bg-brand-950/60",
                                key === lo &&
                                  lo !== hi &&
                                  "rounded-l-md bg-brand-50 dark:bg-brand-950/60",
                                key === hi &&
                                  lo !== hi &&
                                  "rounded-r-md bg-brand-50 dark:bg-brand-950/60"
                              )}
                            >
                              <button
                                type="button"
                                data-day={key}
                                tabIndex={key === focus ? 0 : -1}
                                disabled={off}
                                aria-pressed={isEdge}
                                aria-label={d.toLocaleDateString("en-GB", {
                                  weekday: "long",
                                  day: "numeric",
                                  month: "long",
                                  year: "numeric",
                                })}
                                onClick={() => pick(key)}
                                onMouseEnter={() => pending && setHover(key)}
                                onFocus={() => setFocus(key)}
                                className={clsx(
                                  "h-9 w-9 rounded-md text-sm tabular-nums transition",
                                  off &&
                                    "cursor-not-allowed text-slate-300 dark:text-slate-600",
                                  !off &&
                                    !isEdge &&
                                    "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700",
                                  isEdge &&
                                    "bg-brand-600 font-semibold text-white",
                                  key === max &&
                                    !isEdge &&
                                    "font-semibold underline underline-offset-4"
                                )}
                              >
                                {d.getDate()}
                              </button>
                            </td>
                          );
                        })}
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}
