import { prisma } from "@/lib/db";
import { monthMigraineStats } from "@/lib/health/pain";
import { busiestWeekday, changeInsight, insight } from "@/lib/reports/insights";
import type { Metric } from "@/lib/reports/metrics";
import { moduleMeta, windowWhere } from "@/lib/reports/module";
import { scoreFrom } from "@/lib/reports/score";
import {
  ratio,
  seriesOf,
  splitRows,
  sum,
  type ReportWindow,
} from "@/lib/reports/series";
import type { Insight, ModuleReport, ReportContext } from "@/lib/reports/types";

export type MigraineRow = {
  date: Date;
  pain: number;
  durationMin: number | null;
};

const HREF = "/dashboard/health/migraine";

export function summarizeMigraine(
  rows: MigraineRow[],
  w: ReportWindow
): ModuleReport {
  const s = splitRows(rows, r => r.date, w);
  const cur = monthMigraineStats(s.cur);
  const prev = monthMigraineStats(s.prev);
  const freeShare = (n: number, days: number) => ratio(days - n, days);

  const days: Metric = {
    id: "days",
    label: "Migraine days",
    value: cur.migraineDays,
    previous: prev.migraineDays,
    format: "count",
    polarity: "down",
    href: HREF,
    series: seriesOf(s.cur, w.buckets, r => r.date),
  };
  const pain: Metric = {
    id: "pain",
    label: "Average pain",
    value: cur.migraineDays ? cur.averagePain : null,
    previous: prev.migraineDays ? prev.averagePain : null,
    format: "decimal",
    polarity: "down",
    hint: "1–10",
    href: HREF,
  };
  const severe: Metric = {
    id: "severe",
    label: "Severe days",
    value: cur.severeDays,
    previous: prev.severeDays,
    format: "count",
    polarity: "down",
    hint: "Pain 7 or higher",
    href: HREF,
  };
  const duration: Metric = {
    id: "duration",
    label: "Time with migraine",
    value: sum(s.cur, r => r.durationMin ?? 0),
    previous: sum(s.prev, r => r.durationMin ?? 0),
    format: "minutes",
    polarity: "down",
    href: HREF,
  };

  const insights: Insight[] = [];
  const change = changeInsight("migraine", days, { minValue: 2 });
  if (change) insights.push(change);
  const weekday = busiestWeekday(
    s.cur.map(r => r.date),
    4
  );
  if (weekday)
    insights.push(
      insight(
        "migraine",
        "weekday",
        "info",
        `Migraines cluster on ${weekday.day}s`,
        {
          detail: `${weekday.count} of ${cur.migraineDays} migraine days.`,
          href: HREF,
          weight: 0.9,
        }
      )
    );
  if (w.days >= 14 && s.cur.length === 0 && s.prev.length > 0)
    insights.push(
      insight("migraine", "free", "win", "No migraines in this range", {
        detail: `${prev.migraineDays} the period before.`,
        href: HREF,
        weight: 1.5,
      })
    );

  return {
    ...moduleMeta("migraine"),
    title: "Migraine",
    hasData: rows.length > 0,
    empty: {
      text: "No migraine days logged in this range.",
      actionLabel: "Open migraine log",
      actionHref: HREF,
    },
    score: scoreFrom([
      { ratio: freeShare(cur.migraineDays, w.days), weight: 1 },
    ]),
    previousScore: scoreFrom([
      { ratio: freeShare(prev.migraineDays, w.prevDays), weight: 1 },
    ]),
    scoreBasis: "Days without a migraine.",
    headline: [days, pain, severe, duration],
    details: [days, pain, severe, duration],
    charts:
      w.buckets.length > 1 && s.cur.length > 0
        ? [
            {
              kind: "bars",
              id: "migraine-days",
              title: "Migraine days",
              format: "count",
              series: [{ name: "Migraine days", values: days.series! }],
            },
          ]
        : [],
    insights,
    // Migraine days aren't "activity" for the overview heatmap.
    activeDays: [],
  };
}

export async function collectMigraine(
  ctx: ReportContext
): Promise<ModuleReport> {
  const rows = await prisma.migraineLog.findMany({
    where: { userId: ctx.userId, date: windowWhere(ctx.window) },
    select: { date: true, pain: true, durationMin: true },
  });
  return summarizeMigraine(rows, ctx.window);
}
