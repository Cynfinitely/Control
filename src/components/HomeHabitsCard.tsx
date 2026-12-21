import Link from "next/link";
import HabitToggle from "@/components/HabitToggle";
import Icon from "@/components/Icon";
import { formatCounts } from "@/lib/habits";
import type { HabitRow } from "@/lib/queries/habits";

const SOURCE_NAMES: Record<string, string> = {
  exercise: "Exercise",
  prayer: "Religious",
};

/** Today's habits: one tap per habit, plus this week's honest counts. */
export default function HomeHabitsCard({
  habits,
  todayKey,
}: {
  habits: HabitRow[];
  todayKey: string;
}) {
  return (
    <section className="card mb-6" aria-labelledby="home-habits-title">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="home-habits-title" className="section-title">
          Habits
        </h2>
        <Link
          href="/dashboard/habits"
          className="btn-ghost btn-sm min-h-[40px]"
        >
          Week
          <Icon name="arrowRight" className="h-3.5 w-3.5" />
        </Link>
      </div>
      {habits.length === 0 ? (
        <p className="text-sm text-muted">
          No habits yet.{" "}
          <Link href="/dashboard/habits" className="link">
            Add one
          </Link>{" "}
          to log it here in a tap.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-700">
          {habits.map(h => (
            <li
              key={h.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <span className="min-w-0">
                <span className="text-sm font-medium">{h.name}</span>
                <span className="block text-xs text-muted">
                  This week: {formatCounts(h.counts)}
                </span>
              </span>
              <HabitToggle
                habitId={h.id}
                habitName={h.name}
                dateKey={todayKey}
                state={h.days[todayKey] ?? "unlogged"}
                derivedFrom={h.source ? SOURCE_NAMES[h.source] : null}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
