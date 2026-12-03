import { prisma } from "@/lib/db";
import { startOfDay } from "@/lib/date";
import { INTERACTION_TYPE_LABELS } from "@/lib/networking";
import { changeInsight, insight, plural } from "@/lib/reports/insights";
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

export type InteractionRow = { date: Date; type: string; contactId: string };

const HREF = "/dashboard/networking";
const CONTACT_DAYS_AIM_PER_WEEK = 2;

export function summarizeNetworking(
  rows: InteractionRow[],
  overdueFollowUps: number,
  w: ReportWindow
): ModuleReport {
  const s = splitRows(rows, r => r.date, w);
  const activeCur = distinctDays(s.cur, r => r.date);
  const activePrev = distinctDays(s.prev, r => r.date);
  const score = (active: number, days: number) =>
    scoreFrom([
      {
        ratio: weeklyAimRatio(active, days, CONTACT_DAYS_AIM_PER_WEEK),
        weight: 1,
      },
    ]);
  const people = (r: InteractionRow[]) => new Set(r.map(x => x.contactId)).size;

  const interactions: Metric = {
    id: "interactions",
    label: "Interactions",
    value: s.cur.length,
    previous: s.prev.length,
    format: "count",
    polarity: "up",
    href: HREF,
    series: seriesOf(s.cur, w.buckets, r => r.date),
  };
  const reached: Metric = {
    id: "people",
    label: "People reached",
    value: people(s.cur),
    previous: people(s.prev),
    format: "count",
    polarity: "up",
    href: HREF,
  };
  const calls: Metric = {
    id: "calls",
    label: "Calls",
    value: s.cur.filter(r => r.type === "call").length,
    previous: s.prev.filter(r => r.type === "call").length,
    format: "count",
    polarity: "up",
    href: HREF,
  };
  const overdue: Metric = {
    id: "follow-ups",
    label: "Overdue follow-ups",
    value: overdueFollowUps,
    format: "count",
    polarity: "down",
    href: HREF,
  };

  const insights: Insight[] = [];
  const change = changeInsight("networking", reached);
  if (change) insights.push(change);
  if (overdueFollowUps > 0)
    insights.push(
      insight(
        "networking",
        "follow-ups",
        "watch",
        `${plural(overdueFollowUps, "follow-up")} overdue`,
        {
          href: HREF,
          weight: 1 + Math.min(overdueFollowUps, 10) / 10,
        }
      )
    );
  const byType = new Map<string, number>();
  for (const r of s.cur) byType.set(r.type, (byType.get(r.type) ?? 0) + 1);
  const [topType] = [...byType].sort((a, b) => b[1] - a[1]);
  if (topType && s.cur.length >= 4)
    insights.push(
      insight(
        "networking",
        "mix",
        "info",
        `Mostly ${(INTERACTION_TYPE_LABELS[topType[0]] ?? topType[0]).toLowerCase()}s`,
        {
          detail: `${Math.round((topType[1] / s.cur.length) * 100)}% of interactions.`,
          href: HREF,
          weight: 0.4,
        }
      )
    );

  return {
    ...moduleMeta("networking"),
    hasData: rows.length > 0 || overdueFollowUps > 0,
    empty: {
      text: "No interactions logged in this range.",
      actionLabel: "Log an interaction",
      actionHref: HREF,
    },
    score: rows.length ? score(activeCur.size, w.days) : null,
    previousScore: s.prev.length ? score(activePrev.size, w.prevDays) : null,
    scoreBasis: `Days you were in touch with someone, against an aim of ${CONTACT_DAYS_AIM_PER_WEEK} a week.`,
    headline: [interactions, reached, calls, overdue],
    details: [interactions, reached, calls, overdue],
    charts:
      w.buckets.length > 1 && s.cur.length > 0
        ? [
            {
              kind: "bars",
              id: "networking-frequency",
              title: "Interactions",
              format: "count",
              series: [{ name: "Interactions", values: interactions.series! }],
            },
          ]
        : [],
    insights,
    activeDays: [...activeCur],
  };
}

export async function collectNetworking(
  ctx: ReportContext
): Promise<ModuleReport> {
  const { userId, window: w } = ctx;
  const [rows, overdue] = await Promise.all([
    prisma.interaction.findMany({
      where: { userId, date: windowWhere(w), contact: { deletedAt: null } },
      select: { date: true, type: true, contactId: true },
    }),
    prisma.followUp.count({
      where: {
        userId,
        done: false,
        dueDate: { lt: startOfDay(w.now) },
        contact: { deletedAt: null },
      },
    }),
  ]);
  return summarizeNetworking(rows, overdue, w);
}
