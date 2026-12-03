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
  type ReportWindow,
} from "@/lib/reports/series";
import type { Insight, ModuleReport, ReportContext } from "@/lib/reports/types";

export type GoalsInput = {
  /** updatedAt of goals marked completed. */
  completed: Date[];
  checkIns: Date[];
  milestones: Date[];
  activeGoals: number;
};

const HREF = "/dashboard/goals";
const CHECK_IN_AIM_PER_WEEK = 3;

export function summarizeGoals(
  input: GoalsInput,
  w: ReportWindow
): ModuleReport {
  const id = (d: Date) => d;
  const completed = splitRows(input.completed, id, w);
  const checkIns = splitRows(input.checkIns, id, w);
  const milestones = splitRows(input.milestones, id, w);
  const activeCur = distinctDays([...checkIns.cur, ...milestones.cur], id);
  const activePrev = distinctDays([...checkIns.prev, ...milestones.prev], id);

  const score = (active: number, days: number) =>
    input.activeGoals > 0 || active > 0
      ? scoreFrom([
          {
            ratio: weeklyAimRatio(active, days, CHECK_IN_AIM_PER_WEEK),
            weight: 1,
          },
        ])
      : null;

  const done: Metric = {
    id: "completed",
    label: "Goals completed",
    value: completed.cur.length,
    previous: completed.prev.length,
    format: "count",
    polarity: "up",
    href: HREF,
  };
  const checkInMetric: Metric = {
    id: "check-ins",
    label: "Check-ins",
    value: checkIns.cur.length,
    previous: checkIns.prev.length,
    format: "count",
    polarity: "up",
    href: HREF,
    series: seriesOf(checkIns.cur, w.buckets, id),
  };
  const milestoneMetric: Metric = {
    id: "milestones",
    label: "Milestones reached",
    value: milestones.cur.length,
    previous: milestones.prev.length,
    format: "count",
    polarity: "up",
    href: HREF,
  };
  const active: Metric = {
    id: "active",
    label: "Active goals",
    value: input.activeGoals,
    format: "count",
    polarity: "neutral",
    href: HREF,
  };

  const insights: Insight[] = [];
  const change = changeInsight("goals", checkInMetric);
  if (change) insights.push(change);
  if (completed.cur.length > 0)
    insights.push(
      insight(
        "goals",
        "done",
        "win",
        `${plural(completed.cur.length, "goal")} completed`,
        {
          href: HREF,
          weight: 1.5 + completed.cur.length / 5,
        }
      )
    );
  const gap = longestGap(activeCur, w.from, w.end);
  if (input.activeGoals > 0 && w.days >= 7 && gap >= 7)
    insights.push(
      insight(
        "goals",
        "gap",
        "watch",
        `No goal progress for ${gap} days in a row`,
        {
          detail: `You have ${plural(input.activeGoals, "active goal")}. A quick check-in keeps them moving.`,
          href: HREF,
          weight: 1 + gap / 14,
        }
      )
    );

  const hasData =
    input.activeGoals > 0 ||
    completed.cur.length + completed.prev.length > 0 ||
    checkIns.cur.length + checkIns.prev.length > 0;

  return {
    ...moduleMeta("goals"),
    hasData,
    empty: {
      text: "No active goals and no goal activity in this range.",
      actionLabel: "Set a goal",
      actionHref: HREF,
    },
    score: score(activeCur.size, w.days),
    previousScore: score(activePrev.size, w.prevDays),
    scoreBasis: `Days with a check-in or milestone, against an aim of ${CHECK_IN_AIM_PER_WEEK} a week.`,
    headline: [done, checkInMetric, milestoneMetric, active],
    details: [done, checkInMetric, milestoneMetric, active],
    charts:
      w.buckets.length > 1 && checkIns.cur.length > 0
        ? [
            {
              kind: "bars",
              id: "goals-checkins",
              title: "Check-ins",
              format: "count",
              series: [{ name: "Check-ins", values: checkInMetric.series! }],
            },
          ]
        : [],
    insights,
    activeDays: [...activeCur],
  };
}

export async function collectGoals(ctx: ReportContext): Promise<ModuleReport> {
  const { userId, window: w } = ctx;
  const span = windowWhere(w);
  const [completed, checkIns, milestones, activeGoals] = await Promise.all([
    prisma.goal.findMany({
      where: { userId, status: "completed", deletedAt: null, updatedAt: span },
      select: { updatedAt: true },
    }),
    prisma.goalCheckIn.findMany({
      where: { goal: { userId, deletedAt: null }, date: span },
      select: { date: true },
    }),
    prisma.goalMilestone.findMany({
      where: { goal: { userId, deletedAt: null }, completedAt: span },
      select: { completedAt: true },
    }),
    prisma.goal.count({
      where: { userId, status: "active", deletedAt: null },
    }),
  ]);
  return summarizeGoals(
    {
      completed: completed.map(g => g.updatedAt),
      checkIns: checkIns.map(c => c.date),
      milestones: milestones.flatMap(m =>
        m.completedAt ? [m.completedAt] : []
      ),
      activeGoals,
    },
    w
  );
}
