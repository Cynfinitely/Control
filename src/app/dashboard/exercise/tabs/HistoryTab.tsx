import Link from "next/link";
import { prisma } from "@/lib/db";
import { formatDate, addDays } from "@/lib/date";
import { formatMinutes, groupByWeek } from "@/lib/exercise/overview";
import { ACTIVITY_LABELS } from "@/lib/exercise/session";
import EmptyState from "@/components/EmptyState";
import SegmentedControl from "@/components/SegmentedControl";
import WorkoutRow from "../WorkoutRow";

const PAGE_SIZE = 40;
const FILTERS = ["all", "gym", "run", "walk", "swim", "other"] as const;
type Filter = (typeof FILTERS)[number];

function historyHref(type: Filter, page?: number) {
  const params = new URLSearchParams({ tab: "history" });
  if (type !== "all") params.set("type", type);
  if (page && page > 1) params.set("page", String(page));
  return `/dashboard/exercise?${params}`;
}

export default async function HistoryTab({
  userId,
  type: rawType,
  page: rawPage,
}: {
  userId: string;
  type?: string;
  page?: string;
}) {
  const type: Filter = FILTERS.includes(rawType as Filter)
    ? (rawType as Filter)
    : "all";
  const page = Math.max(1, Math.min(500, Number(rawPage) || 1));
  // "Load more" grows the list instead of paging, so week groups stay whole
  // and the scroll position survives.
  const take = PAGE_SIZE * page;

  const typeFilter = type !== "all" ? { activityType: type } : {};
  const [workouts, total] = await Promise.all([
    prisma.workout.findMany({
      where: { userId, deletedAt: null, ...typeFilter },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      include: { _count: { select: { exercises: true } } },
      take,
    }),
    prisma.workout.count({
      where: { userId, deletedAt: null, ...typeFilter },
    }),
  ]);

  const groups = groupByWeek(
    workouts.map(w => ({ ...w, exerciseCount: w._count.exercises }))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          aria-label="Filter by activity"
          size="sm"
          value={type}
          options={FILTERS.map(f => ({
            value: f,
            label: f === "all" ? "All" : ACTIVITY_LABELS[f],
            href: historyHref(f),
          }))}
        />
        <p className="text-sm text-muted">
          {total} {total === 1 ? "workout" : "workouts"}
        </p>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon="dumbbell"
          title={
            type === "all" ? "No workouts yet" : "Nothing logged for this type"
          }
          description="Logged sessions show up here, grouped by week."
          actionLabel="Log activity"
          actionHref="/dashboard/exercise?focus=log"
        />
      ) : (
        groups.map(g => (
          <section
            key={g.start.toISOString()}
            aria-label={`Week of ${formatDate(g.start)}`}
          >
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="subsection-title">
                {formatDate(g.start)} – {formatDate(addDays(g.start, 6))}
              </h2>
              <p className="text-xs text-muted">
                {g.count} {g.count === 1 ? "workout" : "workouts"}
                {g.minutes > 0 && ` · ${formatMinutes(g.minutes)}`}
              </p>
            </div>
            <ul className="card-flush divide-y divide-slate-100 dark:divide-slate-700">
              {g.items.map(w => (
                <WorkoutRow key={w.id} workout={w} />
              ))}
            </ul>
          </section>
        ))
      )}

      {workouts.length < total && (
        <div className="flex justify-center">
          <Link
            href={historyHref(type, page + 1)}
            scroll={false}
            className="btn-ghost touch-target"
          >
            Load more
          </Link>
        </div>
      )}
    </div>
  );
}
