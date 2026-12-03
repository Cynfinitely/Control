import { prisma } from "@/lib/db";
import { changeInsight, insight } from "@/lib/reports/insights";
import type { Metric } from "@/lib/reports/metrics";
import { moduleMeta, windowWhere } from "@/lib/reports/module";
import { scoreFrom } from "@/lib/reports/score";
import {
  distinctDays,
  ratio,
  seriesOf,
  splitRows,
  type ReportWindow,
} from "@/lib/reports/series";
import type { Insight, ModuleReport, ReportContext } from "@/lib/reports/types";

/** A focus item, dated by its work day. */
export type FocusRow = { day: Date; status: string };

const HREF = "/dashboard/work";

function spanStats(rows: FocusRow[]) {
  const done = rows.filter(r => r.status === "done");
  const counted = rows.filter(r => r.status !== "skipped");
  const rate = ratio(done.length, counted.length);
  return {
    done,
    rate,
    score: rows.length ? scoreFrom([{ ratio: rate, weight: 1 }]) : null,
  };
}

export function summarizeWork(
  workDays: Date[],
  focus: FocusRow[],
  w: ReportWindow
): ModuleReport {
  const d = splitRows(workDays, x => x, w);
  const f = splitRows(focus, r => r.day, w);
  const cur = spanStats(f.cur);
  const prev = spanStats(f.prev);
  const pct = (r: number | null) => (r === null ? null : Math.round(r * 100));

  const days: Metric = {
    id: "days",
    label: "Work days logged",
    value: d.cur.length,
    previous: d.prev.length,
    format: "count",
    polarity: "neutral",
    href: HREF,
  };
  const done: Metric = {
    id: "done",
    label: "Focus items done",
    value: cur.done.length,
    previous: prev.done.length,
    format: "count",
    polarity: "up",
    href: HREF,
    series: seriesOf(cur.done, w.buckets, r => r.day),
  };
  const rate: Metric = {
    id: "rate",
    label: "Focus completion",
    value: pct(cur.rate),
    previous: pct(prev.rate),
    format: "percent",
    polarity: "up",
    hint: "Done of planned (skipped excluded)",
    href: HREF,
  };
  const perDay: Metric = {
    id: "per-day",
    label: "Done per work day",
    value: ratio(cur.done.length, d.cur.length),
    previous: ratio(prev.done.length, d.prev.length),
    format: "decimal",
    polarity: "up",
    href: HREF,
  };

  const insights: Insight[] = [];
  const change = changeInsight("work", rate);
  if (change) insights.push(change);
  if (cur.rate !== null && cur.rate < 0.5 && f.cur.length >= 6)
    insights.push(
      insight(
        "work",
        "overplanned",
        "watch",
        "Less than half of focus items get done",
        {
          detail: "Try planning fewer items per day.",
          href: HREF,
          weight: 1.3,
        }
      )
    );

  return {
    ...moduleMeta("work"),
    hasData: workDays.length > 0 || focus.length > 0,
    empty: {
      text: "No work days logged in this range.",
      actionLabel: "Plan today's focus",
      actionHref: HREF,
    },
    score: cur.score,
    previousScore: prev.score,
    scoreBasis: "Share of planned focus items that got done.",
    headline: [done, rate, days, perDay],
    details: [done, rate, days, perDay],
    charts:
      w.buckets.length > 1 && cur.done.length > 0
        ? [
            {
              kind: "bars",
              id: "work-done",
              title: "Focus items done",
              format: "count",
              series: [{ name: "Done", values: done.series! }],
            },
          ]
        : [],
    insights,
    activeDays: [...distinctDays(d.cur, x => x)],
  };
}

export async function collectWork(ctx: ReportContext): Promise<ModuleReport> {
  const { userId, window: w } = ctx;
  const days = await prisma.workDay.findMany({
    where: { userId, date: windowWhere(w) },
    select: {
      date: true,
      focusItems: { where: { deletedAt: null }, select: { status: true } },
    },
  });
  return summarizeWork(
    days.map(x => x.date),
    days.flatMap(x =>
      x.focusItems.map(i => ({ day: x.date, status: i.status }))
    ),
    w
  );
}
