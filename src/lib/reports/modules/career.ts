import { prisma } from "@/lib/db";
import { changeInsight, insight, plural } from "@/lib/reports/insights";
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

export type LearningRow = { date: Date; hours: number; skill: string | null };
export type CareerInput = {
  learning: LearningRow[];
  goalsCompleted: Date[];
  skillsAdded: Date[];
};

const HREF = "/dashboard/career";
const LEARNING_DAYS_AIM_PER_WEEK = 3;

export function summarizeCareer(
  input: CareerInput,
  w: ReportWindow
): ModuleReport {
  const l = splitRows(input.learning, r => r.date, w);
  const goals = splitRows(input.goalsCompleted, d => d, w);
  const skills = splitRows(input.skillsAdded, d => d, w);
  const activeCur = distinctDays(l.cur, r => r.date);
  const activePrev = distinctDays(l.prev, r => r.date);
  const score = (active: number, days: number, any: boolean) =>
    any
      ? scoreFrom([
          {
            ratio: weeklyAimRatio(active, days, LEARNING_DAYS_AIM_PER_WEEK),
            weight: 1,
          },
        ])
      : null;

  const hours: Metric = {
    id: "hours",
    label: "Learning hours",
    value: sum(l.cur, r => r.hours),
    previous: sum(l.prev, r => r.hours),
    format: "hours",
    polarity: "up",
    href: HREF,
    series: seriesOf(
      l.cur,
      w.buckets,
      r => r.date,
      r => r.hours
    ),
  };
  const sessions: Metric = {
    id: "entries",
    label: "Learning sessions",
    value: l.cur.length,
    previous: l.prev.length,
    format: "count",
    polarity: "up",
    href: HREF,
  };
  const goalsDone: Metric = {
    id: "goals",
    label: "Career goals done",
    value: goals.cur.length,
    previous: goals.prev.length,
    format: "count",
    polarity: "up",
    href: HREF,
  };
  const skillsAdded: Metric = {
    id: "skills",
    label: "Skills added",
    value: skills.cur.length,
    previous: skills.prev.length,
    format: "count",
    polarity: "up",
    href: HREF,
  };

  const insights: Insight[] = [];
  const change = changeInsight("career", hours, { minValue: 2 });
  if (change) insights.push(change);
  const bySkill = new Map<string, number>();
  for (const r of l.cur)
    if (r.skill) bySkill.set(r.skill, (bySkill.get(r.skill) ?? 0) + r.hours);
  const [topSkill] = [...bySkill].sort((a, b) => b[1] - a[1]);
  if (topSkill && topSkill[1] > 0)
    insights.push(
      insight("career", "skill", "info", `Most time went to ${topSkill[0]}`, {
        detail: `${Math.round(topSkill[1] * 10) / 10} h in this range.`,
        href: HREF,
        weight: 0.6,
      })
    );
  if (goals.cur.length > 0)
    insights.push(
      insight(
        "career",
        "goals",
        "win",
        `${plural(goals.cur.length, "career goal")} completed`,
        {
          href: HREF,
          weight: 1.6,
        }
      )
    );
  if (w.days >= 14 && l.cur.length === 0 && l.prev.length > 0)
    insights.push(
      insight(
        "career",
        "stalled",
        "watch",
        "No learning logged in this range",
        {
          detail: `You logged ${plural(l.prev.length, "session")} the period before.`,
          href: HREF,
          weight: 1.3,
        }
      )
    );

  return {
    ...moduleMeta("career"),
    hasData:
      input.learning.length +
        input.goalsCompleted.length +
        input.skillsAdded.length >
      0,
    empty: {
      text: "No learning, career goals or new skills in this range.",
      actionLabel: "Log learning",
      actionHref: HREF,
    },
    score: score(activeCur.size, w.days, input.learning.length > 0),
    previousScore: score(activePrev.size, w.prevDays, l.prev.length > 0),
    scoreBasis: `Days with learning logged, against an aim of ${LEARNING_DAYS_AIM_PER_WEEK} a week.`,
    headline: [hours, sessions, goalsDone, skillsAdded],
    details: [hours, sessions, goalsDone, skillsAdded],
    charts:
      w.buckets.length > 1 && l.cur.length > 0
        ? [
            {
              kind: "bars",
              id: "career-hours",
              title: "Learning hours",
              format: "hours",
              series: [{ name: "Hours", values: hours.series! }],
            },
          ]
        : [],
    insights,
    activeDays: [...activeCur],
  };
}

export async function collectCareer(ctx: ReportContext): Promise<ModuleReport> {
  const { userId, window: w } = ctx;
  const span = windowWhere(w);
  const [learning, goals, skills] = await Promise.all([
    prisma.learningEntry.findMany({
      where: { userId, deletedAt: null, date: span },
      select: {
        date: true,
        hours: true,
        skillName: true,
        skill: { select: { name: true } },
      },
    }),
    prisma.careerGoal.findMany({
      where: { userId, status: "completed", deletedAt: null, updatedAt: span },
      select: { updatedAt: true },
    }),
    prisma.skill.findMany({
      where: { userId, deletedAt: null, createdAt: span },
      select: { createdAt: true },
    }),
  ]);
  return summarizeCareer(
    {
      learning: learning.map(r => ({
        date: r.date,
        hours: r.hours,
        skill: r.skill?.name ?? r.skillName ?? null,
      })),
      goalsCompleted: goals.map(g => g.updatedAt),
      skillsAdded: skills.map(s => s.createdAt),
    },
    w
  );
}
