import clsx from "clsx";
import { prisma } from "@/lib/db";
import { addDays, startOfDay, toDateInputValue } from "@/lib/date";
import { formatMinutes } from "@/lib/exercise/overview";
import {
  PROGRESS_RANGES,
  activityGroup,
  parseProgressRange,
  periodIndex,
  periodsFor,
  previousSpan,
} from "@/lib/exercise/progress";
import { exerciseHistory, prTimeline } from "@/lib/exercise/strength";
import { longestGap, longestStreak } from "@/lib/reports/insights";
import ActivityHeatmap from "@/components/charts/ActivityHeatmap";
import EmptyState from "@/components/EmptyState";
import Icon from "@/components/Icon";
import SegmentedControl from "@/components/SegmentedControl";
import StatCard, { type StatDelta } from "@/components/StatCard";
import BarsCard from "../charts/BarsCard";
import CardioSection from "../progress/CardioSection";
import StrengthSection from "../progress/StrengthSection";

const HEATMAP_WEEKS = 26;
const STRENGTH_ROWS = 3000;
const GROUPS = ["Gym", "Cardio", "Other"] as const;

const RANGE_WORDS: Record<string, string> = {
  "4w": "4 weeks",
  "12w": "12 weeks",
  "6m": "6 months",
  "1y": "12 months",
};

type Note = { kind: "win" | "watch" | "info"; text: string };

function progressHref(params: Record<string, string | undefined>) {
  const p = new URLSearchParams({ tab: "progress" });
  for (const [k, v] of Object.entries(params)) if (v) p.set(k, v);
  return `/dashboard/exercise?${p}`;
}

function countDelta(now: number, prev: number, what: string): StatDelta {
  const diff = now - prev;
  return {
    text: diff === 0 ? "same" : `${diff > 0 ? "+" : "−"}${Math.abs(diff)}`,
    direction: diff > 0 ? "up" : diff < 0 ? "down" : "same",
    tone: diff > 0 ? "good" : diff < 0 ? "bad" : "neutral",
    title: `${prev} ${what} in the previous period`,
  };
}

export default async function ProgressTab({
  userId,
  range: rawRange,
  exercise,
}: {
  userId: string;
  range?: string;
  exercise?: string;
}) {
  const range = parseProgressRange(rawRange);
  const now = new Date();
  const periods = periodsFor(range, now);
  const from = periods[0].start;
  const to = periods[periods.length - 1].end;
  const prev = previousSpan(periods);
  const heatFrom = addDays(startOfDay(now), -7 * HEATMAP_WEEKS + 1);
  const since = new Date(Math.min(prev.start.getTime(), heatFrom.getTime()));

  const [workouts, strengthRows] = await Promise.all([
    prisma.workout.findMany({
      where: { userId, deletedAt: null, date: { gte: since } },
      select: {
        date: true,
        activityType: true,
        durationMin: true,
        distanceM: true,
      },
      orderBy: { date: "asc" },
    }),
    prisma.workoutExercise.findMany({
      where: { workout: { userId, deletedAt: null }, sets: { some: {} } },
      orderBy: { workout: { date: "desc" } },
      select: {
        name: true,
        workout: { select: { id: true, date: true } },
        sets: {
          orderBy: { order: "asc" },
          select: { id: true, reps: true, weightKg: true },
        },
      },
      take: STRENGTH_ROWS,
    }),
  ]);

  const inRange = workouts.filter(w => w.date >= from && w.date < to);
  const inPrev = workouts.filter(
    w => w.date >= prev.start && w.date < prev.end
  );
  const minutes = inRange.reduce((a, w) => a + (w.durationMin ?? 0), 0);
  const prevMinutes = inPrev.reduce((a, w) => a + (w.durationMin ?? 0), 0);
  const activeDays = new Set(inRange.map(w => toDateInputValue(w.date)));

  const history = strengthRows.map(r => ({
    workoutId: r.workout.id,
    date: r.workout.date,
    name: r.name,
    sets: r.sets,
  }));
  const summaries = exerciseHistory(history);
  const prs = prTimeline(history);
  const prsInRange = prs.filter(p => p.date >= from && p.date < to);

  // Stacked bars: workouts per period by activity group.
  const barRows = periods.map(p => ({
    label: p.label,
    Gym: 0,
    Cardio: 0,
    Other: 0,
  }));
  const minuteRows = periods.map(p => ({ label: p.label, Minutes: 0 }));
  for (const w of inRange) {
    const i = periodIndex(periods, w.date);
    if (i === -1) continue;
    barRows[i][activityGroup(w.activityType)]++;
    minuteRows[i].Minutes += w.durationMin ?? 0;
  }
  const usedGroups = GROUPS.filter(g => barRows.some(r => r[g] > 0));

  // Heatmap: one cell per day, workouts per day.
  const perDay = new Map<string, number>();
  for (const w of workouts) {
    if (w.date < heatFrom) continue;
    const key = toDateInputValue(w.date);
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  }
  const heatDays: { date: string; count: number }[] = [];
  for (let d = heatFrom; d <= now; d = addDays(d, 1)) {
    const key = toDateInputValue(d);
    heatDays.push({ date: key, count: perDay.get(key) ?? 0 });
  }
  const allActive = new Set(perDay.keys());

  // Insights.
  const notes: Note[] = [];
  if (inRange.length > inPrev.length && inPrev.length > 0) {
    notes.push({
      kind: "win",
      text: `${inRange.length - inPrev.length} more workouts than the previous period.`,
    });
  } else if (inRange.length < inPrev.length) {
    notes.push({
      kind: "watch",
      text: `${inPrev.length - inRange.length} fewer workouts than the previous period.`,
    });
  }
  const improved = summaries
    .map(s => {
      const pts = s.sessions.filter(x => x.date >= from && x.bestE1rm != null);
      return pts.length >= 2
        ? { s, gain: pts[pts.length - 1].bestE1rm! - pts[0].bestE1rm! }
        : null;
    })
    .filter((x): x is { s: (typeof summaries)[number]; gain: number } => !!x)
    .sort((a, b) => b.gain - a.gain)[0];
  if (improved && improved.gain > 0) {
    notes.push({
      kind: "win",
      text: `${improved.s.name} is up ${improved.gain.toFixed(1)} kg estimated 1RM in this range.`,
    });
  }
  if (prsInRange.length > 0) {
    notes.push({
      kind: "win",
      text: `${prsInRange.length} personal ${prsInRange.length === 1 ? "record" : "records"} set.`,
    });
  }
  // A break only counts from the first workout on record, not before it.
  const gapStart =
    workouts[0] && workouts[0].date > from ? workouts[0].date : from;
  const gap = longestGap(activeDays, gapStart, now < to ? now : to);
  if (inRange.length > 0 && gap >= 7) {
    notes.push({
      kind: "watch",
      text: `Longest break: ${gap} days without a workout.`,
    });
  }
  const streak = longestStreak(allActive, heatFrom, now);
  if (streak >= 3) {
    notes.push({
      kind: "info",
      text: `Best daily streak lately: ${streak} days in a row.`,
    });
  }

  const empty = workouts.length === 0 && summaries.length === 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Compared with the previous {RANGE_WORDS[range]}.
        </p>
        <SegmentedControl
          aria-label="Range"
          size="sm"
          value={range}
          options={PROGRESS_RANGES.map(r => ({
            value: r.value,
            label: r.label,
            href: progressHref({ range: r.value, ex: exercise }),
          }))}
        />
      </div>

      {empty ? (
        <EmptyState
          icon="chart"
          title="Nothing to chart yet"
          description="Log a few workouts and your progress, records and trends appear here."
          actionLabel="Log activity"
          actionHref="/dashboard/exercise?focus=log"
        />
      ) : (
        <>
          <section
            aria-label="Range summary"
            className="grid grid-cols-2 gap-3 @2xl:grid-cols-4"
          >
            <StatCard
              label="Workouts"
              icon="dumbbell"
              value={inRange.length}
              delta={countDelta(inRange.length, inPrev.length, "workouts")}
              trend={barRows.map(r => r.Gym + r.Cardio + r.Other)}
            />
            <StatCard
              label="Active time"
              icon="clock"
              value={formatMinutes(minutes)}
              hint={
                prevMinutes ? `${formatMinutes(prevMinutes)} before` : undefined
              }
              trend={minuteRows.map(r => r.Minutes)}
            />
            <StatCard
              label="Active days"
              icon="calendar"
              value={activeDays.size}
              hint={`${Math.round((activeDays.size / Math.max(1, Math.ceil((Math.min(now.getTime(), to.getTime()) - from.getTime()) / 86_400_000))) * 100)}% of days`}
            />
            <StatCard
              label="Records"
              icon="trophy"
              value={prsInRange.length}
              tone={prsInRange.length > 0 ? "good" : "default"}
            />
          </section>

          {notes.length > 0 && (
            <section aria-label="Insights" className="card">
              <ul className="space-y-2">
                {notes.map(n => (
                  <li key={n.text} className="flex items-start gap-2 text-sm">
                    <Icon
                      name={
                        n.kind === "win"
                          ? "sparkles"
                          : n.kind === "watch"
                            ? "alert"
                            : "info"
                      }
                      className={clsx(
                        "mt-0.5 h-4 w-4 shrink-0",
                        n.kind === "win" &&
                          "text-green-600 dark:text-green-400",
                        n.kind === "watch" &&
                          "text-amber-600 dark:text-amber-400",
                        n.kind === "info" &&
                          "text-brand-600 dark:text-brand-300"
                      )}
                    />
                    <span className="text-slate-700 dark:text-slate-200">
                      {n.text}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card" aria-labelledby="consistency-title">
            <h2 id="consistency-title" className="section-title mb-3">
              Consistency
            </h2>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <BarsCard
                title="Workouts"
                subtitle={`Per ${PROGRESS_RANGES.find(r => r.value === range)!.unit}, by type`}
                rows={barRows}
                series={usedGroups.length ? [...usedGroups] : ["Gym"]}
                format="count"
                stacked
              />
              <div>
                <p className="mb-2 text-sm font-medium text-slate-800 dark:text-slate-200">
                  Last {HEATMAP_WEEKS} weeks
                </p>
                <ActivityHeatmap days={heatDays} max={2} unit="workout" />
              </div>
            </div>
          </section>

          <StrengthSection
            summaries={summaries}
            selectedKey={exercise}
            from={from}
            prs={prs.slice(0, 8)}
            exerciseHref={key => progressHref({ range, ex: key })}
          />

          <CardioSection rows={inRange} />
        </>
      )}
    </div>
  );
}
