import { prisma } from "@/lib/db";
import { busiestWeekday, changeInsight, insight } from "@/lib/reports/insights";
import type { Metric } from "@/lib/reports/metrics";
import { moduleMeta, windowWhere } from "@/lib/reports/module";
import { scoreFrom } from "@/lib/reports/score";
import {
  distinctDays,
  ratio,
  seriesOf,
  splitRows,
  sum,
  type ReportWindow,
} from "@/lib/reports/series";
import type { Insight, ModuleReport, ReportContext } from "@/lib/reports/types";

export type JournalRow = {
  date: Date;
  mood: number | null;
  wins: string | null;
  blockers: string | null;
};

const HREF = "/dashboard/journal";
const filled = (s: string | null) => Boolean(s && s.trim());

function avgMood(rows: JournalRow[]): number | null {
  const moods = rows.filter(r => r.mood !== null);
  return moods.length ? sum(moods, r => r.mood!) / moods.length : null;
}

export function summarizeJournal(
  rows: JournalRow[],
  w: ReportWindow
): ModuleReport {
  const s = splitRows(rows, r => r.date, w);
  const daysCur = distinctDays(s.cur, r => r.date).size;
  const daysPrev = distinctDays(s.prev, r => r.date).size;

  const written: Metric = {
    id: "days",
    label: "Days journaled",
    value: daysCur,
    previous: daysPrev,
    format: "count",
    polarity: "up",
    hint: `of ${w.days}`,
    href: HREF,
  };
  const mood: Metric = {
    id: "mood",
    label: "Average mood",
    value: avgMood(s.cur),
    previous: avgMood(s.prev),
    format: "decimal",
    polarity: "up",
    hint: "1 very low – 5 great",
    href: HREF,
    series: seriesOf(
      s.cur.filter(r => r.mood !== null),
      w.buckets,
      r => r.date,
      r => r.mood!,
      "avg"
    ),
  };
  const wins: Metric = {
    id: "wins",
    label: "Days with a win",
    value: s.cur.filter(r => filled(r.wins)).length,
    previous: s.prev.filter(r => filled(r.wins)).length,
    format: "count",
    polarity: "up",
    href: HREF,
  };
  const blockers: Metric = {
    id: "blockers",
    label: "Days with a blocker",
    value: s.cur.filter(r => filled(r.blockers)).length,
    previous: s.prev.filter(r => filled(r.blockers)).length,
    format: "count",
    polarity: "down",
    href: HREF,
  };

  const insights: Insight[] = [];
  const moodChange = changeInsight("journal", mood, {
    minPct: 10,
    minValue: 1,
  });
  if (moodChange) insights.push(moodChange);
  const lowDays = s.cur.filter(r => r.mood !== null && r.mood <= 2);
  const lowDay = busiestWeekday(
    lowDays.map(r => r.date),
    3
  );
  if (lowDay)
    insights.push(
      insight(
        "journal",
        "low-day",
        "watch",
        `Low moods cluster on ${lowDay.day}s`,
        {
          detail: `${lowDay.count} of ${lowDays.length} low-mood days.`,
          href: HREF,
          weight: 1.1,
        }
      )
    );
  if (w.days >= 7 && daysCur / w.days >= 0.8)
    insights.push(
      insight(
        "journal",
        "habit",
        "win",
        `Journaled ${daysCur} of ${w.days} days`,
        {
          href: HREF,
          weight: 1.2,
        }
      )
    );

  return {
    ...moduleMeta("journal"),
    hasData: rows.length > 0,
    empty: {
      text: "No journal entries in this range.",
      actionLabel: "Write today's entry",
      actionHref: HREF,
    },
    score: s.cur.length
      ? scoreFrom([{ ratio: ratio(daysCur, w.days), weight: 1 }])
      : null,
    previousScore: s.prev.length
      ? scoreFrom([{ ratio: ratio(daysPrev, w.prevDays), weight: 1 }])
      : null,
    scoreBasis: "Days with a journal entry.",
    headline: [written, mood, wins, blockers],
    details: [written, mood, wins, blockers],
    charts:
      w.buckets.length > 1 && mood.series!.some(v => v !== null)
        ? [
            {
              kind: "trend",
              id: "journal-mood",
              title: "Mood",
              format: "decimal",
              series: { name: "Mood", values: mood.series! },
              previous: seriesOf(
                s.prev.filter(r => r.mood !== null),
                w.prevBuckets,
                r => r.date,
                r => r.mood!,
                "avg"
              ),
              zeroBased: false,
            },
          ]
        : [],
    insights,
    activeDays: [...distinctDays(s.cur, r => r.date)],
  };
}

export async function collectJournal(
  ctx: ReportContext
): Promise<ModuleReport> {
  const rows = await prisma.journalEntry.findMany({
    where: { userId: ctx.userId, date: windowWhere(ctx.window) },
    select: { date: true, mood: true, wins: true, blockers: true },
  });
  return summarizeJournal(rows, ctx.window);
}
