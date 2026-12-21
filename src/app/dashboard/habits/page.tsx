import Link from "next/link";
import clsx from "clsx";
import { requireModule } from "@/lib/session";
import {
  addDaysToKey,
  eachDateKey,
  isDateKey,
  mondayOf,
  weekBounds,
} from "@/lib/local-date";
import { getUserTodayKey } from "@/lib/user-zone";
import { getHabitGrid } from "@/lib/queries/habits";
import {
  EXAMPLE_HABITS,
  HABIT_SOURCE_LABELS,
  coveragePct,
  formatCounts,
  type HabitState,
} from "@/lib/habits";
import PageHeader from "@/components/PageHeader";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import Icon from "@/components/Icon";
import HabitToggle from "@/components/HabitToggle";
import EmptyState from "@/components/EmptyState";
import HabitManageRow from "./HabitManageRow";
import { addExampleHabits, createHabit } from "./actions";

export const metadata = { title: "Habits" };

const SOURCE_NAMES: Record<string, string> = {
  exercise: "Exercise",
  prayer: "Religious",
};

const CELL: Record<HabitState, string> = {
  yes: "bg-emerald-500 text-white",
  no: "bg-red-500 text-white",
  unlogged: "bg-slate-100 text-slate-400 dark:bg-slate-800",
};

function dayLabel(key: string, opts: Intl.DateTimeFormatOptions) {
  return new Date(`${key}T00:00:00`).toLocaleDateString("en-GB", opts);
}

export default async function HabitsPage(props: {
  searchParams: Promise<{ week?: string; day?: string }>;
}) {
  const searchParams = await props.searchParams;
  const user = await requireModule("habits");
  const todayKey = await getUserTodayKey(user.id);
  const weekStart = isDateKey(searchParams.week)
    ? mondayOf(searchParams.week)
    : mondayOf(todayKey);
  const { end: weekEnd } = weekBounds(weekStart);
  const days = eachDateKey(weekStart, weekEnd);
  const selected =
    isDateKey(searchParams.day) && searchParams.day <= todayKey
      ? searchParams.day
      : days.includes(todayKey)
        ? todayKey
        : weekEnd <= todayKey
          ? weekEnd
          : todayKey;

  // Future days are neither answered nor "unlogged" yet.
  const countEnd = weekEnd < todayKey ? weekEnd : todayKey;
  const all = await getHabitGrid(user.id, weekStart, countEnd, {
    includeArchived: true,
  });
  const active = all.filter(h => !h.archived);
  const archived = all.filter(h => h.archived);
  const selectedRow =
    selected >= weekStart && selected <= weekEnd
      ? active
      : await getHabitGrid(user.id, selected, selected);
  const existingNames = new Set(all.map(h => h.name.toLowerCase()));
  const examples = EXAMPLE_HABITS.filter(
    e => !existingNames.has(e.name.toLowerCase())
  );

  const weekHref = (key: string) => `/dashboard/habits?week=${key}`;

  return (
    <div>
      <PageHeader
        help="habits"
        title="Habits"
        description="Yes, no or not logged — one tap a day, counted honestly."
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link
          href={weekHref(addDaysToKey(weekStart, -7))}
          className="btn-ghost btn-sm min-h-[40px]"
          aria-label="Previous week"
        >
          <Icon name="chevronLeft" className="h-4 w-4" />
        </Link>
        <span className="text-sm font-medium">
          {dayLabel(weekStart, { day: "numeric", month: "short" })} –{" "}
          {dayLabel(weekEnd, {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </span>
        <Link
          href={weekHref(addDaysToKey(weekStart, 7))}
          className={clsx(
            "btn-ghost btn-sm min-h-[40px]",
            addDaysToKey(weekStart, 7) > todayKey &&
              "pointer-events-none opacity-40"
          )}
          aria-label="Next week"
          aria-disabled={addDaysToKey(weekStart, 7) > todayKey}
        >
          <Icon name="chevronRight" className="h-4 w-4" />
        </Link>
        {!days.includes(todayKey) && (
          <Link
            href="/dashboard/habits"
            className="btn-ghost btn-sm min-h-[40px]"
          >
            This week
          </Link>
        )}
      </div>

      {active.length === 0 ? (
        <EmptyState
          icon="flame"
          title="No habits yet"
          description="Add your own below, or start from an example."
        />
      ) : (
        <div className="card mb-6 overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <caption className="sr-only">Habits this week</caption>
            <thead>
              <tr>
                <th scope="col" className="py-2 text-left font-medium">
                  Habit
                </th>
                {days.map(d => (
                  <th key={d} scope="col" className="px-1 py-2 text-center">
                    {d <= todayKey ? (
                      <Link
                        href={`${weekHref(weekStart)}&day=${d}`}
                        className={clsx(
                          "inline-flex min-h-[36px] min-w-[36px] flex-col items-center justify-center rounded-md text-xs",
                          d === selected
                            ? "bg-brand-100 font-semibold text-brand-800 dark:bg-brand-900 dark:text-brand-100"
                            : "hover:bg-slate-50 dark:hover:bg-slate-700/40"
                        )}
                        aria-current={d === selected ? "date" : undefined}
                      >
                        {dayLabel(d, { weekday: "short" })}
                        <span className="text-muted">
                          {dayLabel(d, { day: "numeric" })}
                        </span>
                      </Link>
                    ) : (
                      <span className="text-xs text-muted">
                        {dayLabel(d, { weekday: "short" })}
                      </span>
                    )}
                  </th>
                ))}
                <th scope="col" className="py-2 text-right font-medium">
                  Week
                </th>
              </tr>
            </thead>
            <tbody>
              {active.map(h => (
                <tr
                  key={h.id}
                  className="border-t border-slate-100 dark:border-slate-700"
                >
                  <th scope="row" className="py-2 text-left font-normal">
                    {h.name}
                    {h.source && (
                      <span className="block text-xs text-muted">
                        from {SOURCE_NAMES[h.source]}
                      </span>
                    )}
                  </th>
                  {days.map(d => {
                    const state = h.days[d] ?? "unlogged";
                    return (
                      <td key={d} className="px-1 py-2 text-center">
                        <span
                          className={clsx(
                            "inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold",
                            d > todayKey ? "opacity-30" : CELL[state]
                          )}
                          title={`${h.name}, ${d}: ${state}`}
                        >
                          {state === "yes" ? "✓" : state === "no" ? "✕" : "·"}
                        </span>
                      </td>
                    );
                  })}
                  <td className="py-2 text-right text-xs text-muted tabular-nums">
                    {formatCounts(h.counts)}
                    <span className="block">
                      {coveragePct(h.counts)}% logged
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {active.length > 0 && (
        <section className="card mb-6" aria-labelledby="habit-day-title">
          <h2 id="habit-day-title" className="section-title mb-3">
            {selected === todayKey
              ? "Today"
              : dayLabel(selected, {
                  weekday: "long",
                  day: "numeric",
                  month: "short",
                })}
          </h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-700">
            {selectedRow
              .filter(h => !h.archived)
              .map(h => (
                <li
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <span className="text-sm font-medium">{h.name}</span>
                  <HabitToggle
                    habitId={h.id}
                    habitName={h.name}
                    dateKey={selected}
                    state={h.days[selected] ?? "unlogged"}
                    derivedFrom={h.source ? SOURCE_NAMES[h.source] : null}
                  />
                </li>
              ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section aria-labelledby="habit-add-title">
          <h2 id="habit-add-title" className="section-title mb-3">
            Add a habit
          </h2>
          <ActionForm
            action={createHabit}
            resetOnSuccess
            className="card space-y-3"
          >
            <div>
              <label className="label" htmlFor="habit-name">
                Name
              </label>
              <input
                id="habit-name"
                name="name"
                className="input"
                placeholder="e.g. Read 10 pages"
                maxLength={60}
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="habit-source">
                Answered by
              </label>
              <select id="habit-source" name="source" className="input">
                <option value="">Me (Yes / No each day)</option>
                {Object.entries(HABIT_SOURCE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <p className="hint">
                Module-backed habits reuse what you already log there.
              </p>
            </div>
            <SubmitButton className="btn-primary">Add habit</SubmitButton>
          </ActionForm>

          {examples.length > 0 && (
            <ActionForm
              action={addExampleHabits}
              className="card mt-3 space-y-2"
            >
              <p className="text-sm font-medium">Examples (optional)</p>
              {examples.map(e => (
                <label
                  key={e.name}
                  className="flex min-h-[36px] items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    name="example"
                    value={e.name}
                    className="h-4 w-4"
                  />
                  {e.name}
                  {e.source && (
                    <span className="text-xs text-muted">
                      · from {SOURCE_NAMES[e.source]}
                    </span>
                  )}
                </label>
              ))}
              <SubmitButton className="btn-ghost btn-sm min-h-[40px]">
                Add selected
              </SubmitButton>
            </ActionForm>
          )}
        </section>

        <section aria-labelledby="habit-manage-title">
          <h2 id="habit-manage-title" className="section-title mb-3">
            Manage
          </h2>
          <ul className="card divide-y divide-slate-100 dark:divide-slate-700">
            {active.length === 0 && (
              <li className="py-2 text-sm text-muted">No active habits.</li>
            )}
            {active.map((h, i) => (
              <HabitManageRow
                key={h.id}
                id={h.id}
                name={h.name}
                archived={false}
                isFirst={i === 0}
                isLast={i === active.length - 1}
              />
            ))}
          </ul>
          {archived.length > 0 && (
            <>
              <h3 className="subsection-title mb-2 mt-4">Archived</h3>
              <ul className="card divide-y divide-slate-100 dark:divide-slate-700">
                {archived.map(h => (
                  <HabitManageRow
                    key={h.id}
                    id={h.id}
                    name={h.name}
                    archived
                    isFirst
                    isLast
                  />
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
