import { prisma } from "@/lib/db";
import {
  changeInsight,
  insight,
  longestGap,
  plural,
} from "@/lib/reports/insights";
import type { Metric } from "@/lib/reports/metrics";
import { moduleMeta, windowWhere } from "@/lib/reports/module";
import { scoreFrom, weeklyAimRatio } from "@/lib/reports/score";
import {
  distinctDays,
  seriesOf,
  splitRows,
  sum,
  type ReportWindow,
} from "@/lib/reports/series";
import type { Insight, ModuleReport, ReportContext } from "@/lib/reports/types";
import { prTimeline, sessionVolume } from "@/lib/exercise/strength";

export type WorkoutRow = {
  date: Date;
  activityType: string;
  durationMin: number | null;
  distanceM: number | null;
  sets: number;
  /** Σ reps × kg over the session's sets. */
  volumeKg?: number;
};
export type WeightRow = { date: Date; weightKg: number };

const HREF = "/dashboard/exercise";
const ACTIVE_DAYS_AIM_PER_WEEK = 4;
const PR_HISTORY_ROWS = 3000;

function spanStats(rows: WorkoutRow[], days: number) {
  const active = distinctDays(rows, r => r.date);
  return {
    active,
    minutes: sum(rows, r => r.durationMin ?? 0),
    sets: sum(rows, r => (r.activityType === "gym" ? r.sets : 0)),
    volume: Math.round(sum(rows, r => r.volumeKg ?? 0)),
    km: sum(rows, r => r.distanceM ?? 0) / 1000,
    score:
      days > 0
        ? scoreFrom([
            {
              ratio: weeklyAimRatio(
                active.size,
                days,
                ACTIVE_DAYS_AIM_PER_WEEK
              ),
              weight: 1,
            },
          ])
        : null,
  };
}

function weightChange(rows: WeightRow[]): number | null {
  if (rows.length < 2) return null;
  const sorted = [...rows].sort((a, b) => a.date.getTime() - b.date.getTime());
  return sorted[sorted.length - 1].weightKg - sorted[0].weightKg;
}

export function summarizeExercise(
  workouts: WorkoutRow[],
  weights: WeightRow[],
  w: ReportWindow,
  /** Dates of personal-record sets (see prTimeline). */
  prDates: Date[] = []
): ModuleReport {
  const wo = splitRows(workouts, r => r.date, w);
  const we = splitRows(weights, r => r.date, w);
  const pr = splitRows(prDates, d => d, w);
  const cur = spanStats(wo.cur, w.days);
  const prev = spanStats(wo.prev, w.prevDays);

  const count: Metric = {
    id: "workouts",
    label: "Workouts",
    value: wo.cur.length,
    previous: wo.prev.length,
    format: "count",
    polarity: "up",
    href: HREF,
    series: seriesOf(wo.cur, w.buckets, r => r.date),
  };
  const activeDays: Metric = {
    id: "active-days",
    label: "Active days",
    value: cur.active.size,
    previous: prev.active.size,
    format: "count",
    polarity: "up",
    hint: `Aim: ${ACTIVE_DAYS_AIM_PER_WEEK} a week`,
    target: Math.round((w.days * ACTIVE_DAYS_AIM_PER_WEEK) / 7),
    href: HREF,
  };
  const minutes: Metric = {
    id: "minutes",
    label: "Active time",
    value: cur.minutes,
    previous: prev.minutes,
    format: "minutes",
    polarity: "up",
    href: HREF,
    series: seriesOf(
      wo.cur,
      w.buckets,
      r => r.date,
      r => r.durationMin ?? 0
    ),
  };
  const delta = weightChange(we.cur);
  const weight: Metric = {
    id: "weight",
    label: "Weight change",
    value: delta,
    format: "kg",
    polarity: "neutral",
    signed: true,
    hint: we.cur.length
      ? `${plural(we.cur.length, "weigh-in")}`
      : "No weigh-ins",
    href: HREF,
  };
  const sets: Metric = {
    id: "sets",
    label: "Gym sets",
    value: cur.sets,
    previous: prev.sets,
    format: "count",
    polarity: "up",
    href: HREF,
  };
  const volume: Metric = {
    id: "volume",
    label: "Volume lifted",
    value: cur.volume,
    previous: prev.volume,
    format: "kg",
    polarity: "up",
    hint: "Reps × weight",
    href: HREF,
  };
  const records: Metric = {
    id: "prs",
    label: "Personal records",
    value: pr.cur.length,
    previous: pr.prev.length,
    format: "count",
    polarity: "up",
    href: `${HREF}?tab=progress`,
  };
  const distance: Metric = {
    id: "distance",
    label: "Distance",
    value: cur.km,
    previous: prev.km,
    format: "km",
    polarity: "up",
    href: HREF,
  };

  const insights: Insight[] = [];
  for (const m of [count, minutes]) {
    const c = changeInsight("exercise", m);
    if (c) {
      insights.push(c);
      break;
    }
  }
  const gap = longestGap(cur.active, w.from, w.end);
  if (wo.cur.length > 0 && w.days >= 7 && gap >= 5)
    insights.push(
      insight(
        "exercise",
        "gap",
        "watch",
        `${gap} days in a row without a workout`,
        {
          href: HREF,
          weight: 1 + gap / 10,
        }
      )
    );
  if (
    w.days >= 7 &&
    cur.active.size >= Math.round((w.days * ACTIVE_DAYS_AIM_PER_WEEK) / 7)
  )
    insights.push(
      insight(
        "exercise",
        "aim",
        "win",
        `Active on ${cur.active.size} of ${w.days} days`,
        {
          detail: `That meets your aim of ${ACTIVE_DAYS_AIM_PER_WEEK} active days a week.`,
          href: HREF,
          weight: 1.6,
        }
      )
    );
  if (pr.cur.length > 0)
    insights.push(
      insight(
        "exercise",
        "prs",
        "win",
        `${plural(pr.cur.length, "personal record")} set`,
        {
          detail: "Sets that beat your previous best on a lift.",
          href: `${HREF}?tab=progress`,
          weight: 1.2 + pr.cur.length / 10,
        }
      )
    );
  if (delta !== null && Math.abs(delta) >= 0.5)
    insights.push(
      insight(
        "exercise",
        "weight",
        "info",
        `Weight ${delta > 0 ? "up" : "down"} ${Math.abs(delta).toFixed(1)} kg`,
        {
          detail: "First to last weigh-in in this range.",
          href: HREF,
          weight: 0.8,
        }
      )
    );

  const charts: ModuleReport["charts"] = [];
  if (w.buckets.length > 1 && wo.cur.length > 0) {
    const of = (pred: (t: string) => boolean) =>
      seriesOf(
        wo.cur.filter(r => pred(r.activityType)),
        w.buckets,
        r => r.date
      );
    charts.push({
      kind: "bars",
      id: "exercise-mix",
      title: "Workouts by type",
      format: "count",
      stacked: true,
      series: [
        { name: "Gym", values: of(t => t === "gym") },
        { name: "Walk", values: of(t => t === "walk") },
        {
          name: "Run / swim / other",
          values: of(t => t !== "gym" && t !== "walk"),
        },
      ],
    });
  }
  if (w.buckets.length > 1 && we.cur.length >= 2)
    charts.push({
      kind: "trend",
      id: "exercise-weight",
      title: "Body weight",
      format: "kg",
      series: {
        name: "Weight",
        values: seriesOf(
          we.cur,
          w.buckets,
          r => r.date,
          r => r.weightKg,
          "avg"
        ),
      },
      zeroBased: false,
    });

  return {
    ...moduleMeta("exercise"),
    hasData: workouts.length > 0 || weights.length > 0,
    empty: {
      text: "No workouts or weigh-ins in this range.",
      actionLabel: "Log a workout",
      actionHref: HREF,
    },
    score: cur.score,
    previousScore: wo.prev.length ? prev.score : null,
    scoreBasis: `Active days against an aim of ${ACTIVE_DAYS_AIM_PER_WEEK} a week.`,
    headline: [count, activeDays, minutes, weight],
    details: [
      count,
      activeDays,
      minutes,
      sets,
      volume,
      records,
      distance,
      weight,
    ],
    charts,
    insights,
    activeDays: [...cur.active],
  };
}

export async function collectExercise(
  ctx: ReportContext
): Promise<ModuleReport> {
  const { userId, window: w } = ctx;
  const span = windowWhere(w);
  const [workouts, weights, history] = await Promise.all([
    prisma.workout.findMany({
      where: { userId, deletedAt: null, date: span },
      select: {
        date: true,
        activityType: true,
        durationMin: true,
        distanceM: true,
        exercises: {
          select: {
            sets: { select: { id: true, reps: true, weightKg: true } },
          },
        },
      },
    }),
    prisma.bodyWeightLog.findMany({
      where: { userId, date: span },
      select: { date: true, weightKg: true },
    }),
    // Records need everything before the window too, to know what to beat.
    prisma.workoutExercise.findMany({
      where: {
        workout: { userId, deletedAt: null, date: { lte: w.end } },
        sets: { some: {} },
      },
      orderBy: { workout: { date: "desc" } },
      select: {
        name: true,
        workout: { select: { id: true, date: true } },
        sets: { select: { id: true, reps: true, weightKg: true } },
      },
      take: PR_HISTORY_ROWS,
    }),
  ]);
  const prDates = prTimeline(
    history.map(h => ({
      workoutId: h.workout.id,
      date: h.workout.date,
      name: h.name,
      sets: h.sets,
    }))
  ).map(e => e.date);
  return summarizeExercise(
    workouts.map(({ exercises, ...rest }) => {
      const sets = exercises.flatMap(e => e.sets);
      return { ...rest, sets: sets.length, volumeKg: sessionVolume(sets) };
    }),
    weights,
    w,
    prDates
  );
}
