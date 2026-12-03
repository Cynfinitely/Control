import { prisma } from "@/lib/db";
import { insight } from "@/lib/reports/insights";
import type { Metric } from "@/lib/reports/metrics";
import { moduleMeta, windowWhere } from "@/lib/reports/module";
import { scoreFrom } from "@/lib/reports/score";
import {
  distinctDays,
  ratio,
  splitRows,
  type ReportWindow,
} from "@/lib/reports/series";
import type { ModuleReport, ReportContext } from "@/lib/reports/types";

/** Plan, Review and Principles: habits measured by how often they happen. */

export type PlanBlockRow = { day: Date; status: string };

export function summarizePlan(
  rows: PlanBlockRow[],
  w: ReportWindow
): ModuleReport {
  const s = splitRows(rows, r => r.day, w);
  const stats = (r: PlanBlockRow[], days: number) => {
    const planned = distinctDays(r, x => x.day).size;
    const done = r.filter(x => x.status === "done").length;
    const rate = ratio(done, r.length);
    return {
      planned,
      done,
      rate,
      score: r.length
        ? scoreFrom([
            { ratio: ratio(planned, days), weight: 0.5 },
            { ratio: rate, weight: 0.5 },
          ])
        : null,
    };
  };
  const cur = stats(s.cur, w.days);
  const prev = stats(s.prev, w.prevDays);
  const href = "/dashboard/plan";
  const pct = (r: number | null) => (r === null ? null : Math.round(r * 100));
  const daysPlanned: Metric = {
    id: "days",
    label: "Days planned",
    value: cur.planned,
    previous: prev.planned,
    format: "count",
    polarity: "up",
    hint: `of ${w.days}`,
    href,
  };
  const blocks: Metric = {
    id: "blocks",
    label: "Blocks planned",
    value: s.cur.length,
    previous: s.prev.length,
    format: "count",
    polarity: "neutral",
    href,
  };
  const doneRate: Metric = {
    id: "done-rate",
    label: "Blocks done",
    value: pct(cur.rate),
    previous: pct(prev.rate),
    format: "percent",
    polarity: "up",
    href,
  };
  return {
    ...moduleMeta("plan"),
    hasData: rows.length > 0,
    empty: {
      text: "No days planned in this range.",
      actionLabel: "Plan today",
      actionHref: href,
    },
    score: cur.score,
    previousScore: prev.score,
    scoreBasis: "50% days with a plan, 50% planned blocks marked done.",
    headline: [daysPlanned, doneRate, blocks],
    details: [daysPlanned, doneRate, blocks],
    charts: [],
    insights:
      cur.rate !== null && cur.rate >= 0.75 && s.cur.length >= 5
        ? [
            insight(
              "plan",
              "followed",
              "win",
              `Followed ${pct(cur.rate)}% of your plan`,
              {
                href,
                weight: 1.2,
              }
            ),
          ]
        : [],
    activeDays: [...distinctDays(s.cur, x => x.day)],
  };
}

export function summarizeReview(
  completed: Date[],
  w: ReportWindow
): ModuleReport {
  const s = splitRows(completed, d => d, w);
  const expected = (days: number) => Math.max(1, Math.floor(days / 7));
  const href = "/dashboard/review";
  const done: Metric = {
    id: "done",
    label: "Weekly reviews done",
    value: s.cur.length,
    previous: s.prev.length,
    format: "count",
    polarity: "up",
    target: w.days >= 7 ? expected(w.days) : null,
    hint: w.days >= 7 ? `of ${expected(w.days)} weeks` : undefined,
    href,
  };
  const score = (n: number, days: number) =>
    days >= 7 ? scoreFrom([{ ratio: n / expected(days), weight: 1 }]) : null;
  const missed = w.days >= 14 ? expected(w.days) - s.cur.length : 0;
  return {
    ...moduleMeta("review"),
    hasData: completed.length > 0,
    empty: {
      text: "No weekly reviews completed in this range.",
      actionLabel: "Start this week's review",
      actionHref: href,
    },
    score: completed.length ? score(s.cur.length, w.days) : null,
    previousScore: s.prev.length ? score(s.prev.length, w.prevDays) : null,
    scoreBasis: "Weekly reviews completed, one expected per full week.",
    headline: [done],
    details: [done],
    charts: [],
    insights:
      missed >= 2
        ? [
            insight(
              "review",
              "missed",
              "watch",
              `${missed} weekly reviews skipped`,
              {
                href,
                weight: 1,
              }
            ),
          ]
        : [],
    activeDays: [...distinctDays(s.cur, d => d)],
  };
}

export function summarizePrinciples(
  reviews: Date[],
  w: ReportWindow
): ModuleReport {
  const s = splitRows(reviews, d => d, w);
  const href = "/dashboard/principles";
  const days: Metric = {
    id: "days",
    label: "Days reviewed",
    value: distinctDays(s.cur, d => d).size,
    previous: distinctDays(s.prev, d => d).size,
    format: "count",
    polarity: "up",
    hint: `of ${w.days}`,
    href,
  };
  const score = (n: number, total: number) =>
    scoreFrom([{ ratio: ratio(n, total), weight: 1 }]);
  return {
    ...moduleMeta("principles"),
    hasData: reviews.length > 0,
    empty: {
      text: "No principle reviews in this range.",
      actionLabel: "Review your principles",
      actionHref: href,
    },
    score: s.cur.length ? score(days.value!, w.days) : null,
    previousScore: s.prev.length ? score(days.previous!, w.prevDays) : null,
    scoreBasis: "Days you reviewed your principles.",
    headline: [days],
    details: [days],
    charts: [],
    insights: [],
    activeDays: [...distinctDays(s.cur, d => d)],
  };
}

export async function collectPlan(ctx: ReportContext): Promise<ModuleReport> {
  const rows = await prisma.planBlock.findMany({
    where: {
      userId: ctx.userId,
      deletedAt: null,
      planDate: windowWhere(ctx.window),
    },
    select: { planDate: true, status: true },
  });
  return summarizePlan(
    rows.map(r => ({ day: r.planDate, status: r.status })),
    ctx.window
  );
}

export async function collectReview(ctx: ReportContext): Promise<ModuleReport> {
  const rows = await prisma.weeklyReview.findMany({
    where: { userId: ctx.userId, completedAt: windowWhere(ctx.window) },
    select: { completedAt: true },
  });
  return summarizeReview(
    rows.flatMap(r => (r.completedAt ? [r.completedAt] : [])),
    ctx.window
  );
}

export async function collectPrinciples(
  ctx: ReportContext
): Promise<ModuleReport> {
  const rows = await prisma.principleReview.findMany({
    where: { userId: ctx.userId, date: windowWhere(ctx.window) },
    select: { date: true },
  });
  return summarizePrinciples(
    rows.map(r => r.date),
    ctx.window
  );
}
