import { prisma } from "@/lib/db";
import { historicalDebtRemaining } from "@/lib/prayer-debt";
import { khatmPercent } from "@/lib/quran";
import {
  changeInsight,
  insight,
  longestStreak,
  plural,
} from "@/lib/reports/insights";
import type { Metric } from "@/lib/reports/metrics";
import { moduleMeta, windowWhere } from "@/lib/reports/module";
import { scoreFrom } from "@/lib/reports/score";
import {
  dayKey,
  distinctDays,
  ratio,
  seriesOf,
  splitRows,
  sum,
  type ReportWindow,
} from "@/lib/reports/series";
import type { Insight, ModuleReport, ReportContext } from "@/lib/reports/types";

export type PrayerRow = { date: Date; prayer: string; status: string };
export type ReligiousInput = {
  prayers: PrayerRow[];
  qazaFulfilled: Date[];
  dhikr: { date: Date; count: number }[];
  quran: { date: Date; pagesRead: number }[];
  fasts: Date[];
  qazaPending: number;
  quranPage: number;
  khatms: number;
};

const HREF = "/dashboard/religious";
const DAILY_PRAYERS = 5;
const PRAYER_NAMES: Record<string, string> = {
  fajr: "Fajr",
  dhuhr: "Dhuhr",
  asr: "Asr",
  maghrib: "Maghrib",
  isha: "Isha",
};

function prayerStats(rows: PrayerRow[], days: number) {
  const onTime = rows.filter(r => r.status === "ontime");
  const perDay = new Map<string, number>();
  for (const r of onTime)
    perDay.set(dayKey(r.date), (perDay.get(dayKey(r.date)) ?? 0) + 1);
  const fullDays = new Set(
    [...perDay].filter(([, n]) => n >= DAILY_PRAYERS).map(([k]) => k)
  );
  const onTimeShare = ratio(onTime.length, days * DAILY_PRAYERS);
  return {
    onTime,
    missed: rows.filter(r => r.status === "missed"),
    fullDays,
    onTimeShare,
    score: rows.length ? scoreFrom([{ ratio: onTimeShare, weight: 1 }]) : null,
  };
}

export function summarizeReligious(
  input: ReligiousInput,
  w: ReportWindow
): ModuleReport {
  const p = splitRows(input.prayers, r => r.date, w);
  const cur = prayerStats(p.cur, w.days);
  const prev = prayerStats(p.prev, w.prevDays);
  const qaza = splitRows(input.qazaFulfilled, d => d, w);
  const dhikr = splitRows(input.dhikr, r => r.date, w);
  const quran = splitRows(input.quran, r => r.date, w);
  const fasts = splitRows(input.fasts, d => d, w);
  const pct = (r: number | null) => (r === null ? null : Math.round(r * 100));

  const onTimeRate: Metric = {
    id: "on-time",
    label: "Prayers on time",
    value: pct(cur.onTimeShare),
    previous: p.prev.length ? pct(prev.onTimeShare) : null,
    format: "percent",
    polarity: "up",
    hint: `${cur.onTime.length} of ${w.days * DAILY_PRAYERS}`,
    href: HREF,
  };
  const streak = longestStreak(cur.fullDays, w.from, w.end);
  const streakMetric: Metric = {
    id: "streak",
    label: "Best full-day streak",
    value: streak,
    previous: longestStreak(prev.fullDays, w.prevFrom, w.prevTo),
    format: "count",
    polarity: "up",
    hint: "Days in a row with all 5 on time",
    href: HREF,
  };
  const pages: Metric = {
    id: "quran-pages",
    label: "Quran pages",
    value: sum(quran.cur, r => r.pagesRead),
    previous: sum(quran.prev, r => r.pagesRead),
    format: "count",
    polarity: "up",
    hint: `Page ${input.quranPage}/604 · ${khatmPercent(input.quranPage)}% of khatm`,
    href: HREF,
    series: seriesOf(
      quran.cur,
      w.buckets,
      r => r.date,
      r => r.pagesRead
    ),
  };
  const qazaDone: Metric = {
    id: "qaza",
    label: "Qaza made up",
    value: qaza.cur.length,
    previous: qaza.prev.length,
    format: "count",
    polarity: "up",
    hint: `${input.qazaPending} still owed`,
    href: HREF,
  };
  const missed: Metric = {
    id: "missed",
    label: "Prayers missed",
    value: cur.missed.length,
    previous: prev.missed.length,
    format: "count",
    polarity: "down",
    href: HREF,
  };
  const dhikrTotal: Metric = {
    id: "dhikr",
    label: "Dhikr",
    value: sum(dhikr.cur, r => r.count),
    previous: sum(dhikr.prev, r => r.count),
    format: "count",
    polarity: "up",
    href: HREF,
  };
  const fasting: Metric = {
    id: "fasting",
    label: "Fasting days",
    value: fasts.cur.length,
    previous: fasts.prev.length,
    format: "count",
    polarity: "up",
    href: HREF,
  };
  const pending: Metric = {
    id: "qaza-pending",
    label: "Qaza owed",
    value: input.qazaPending,
    format: "count",
    polarity: "down",
    href: HREF,
  };
  const khatms: Metric = {
    id: "khatms",
    label: "Khatms completed",
    value: input.khatms,
    format: "count",
    polarity: "up",
    href: HREF,
  };

  const insights: Insight[] = [];
  for (const m of [onTimeRate, pages]) {
    const c = changeInsight("religious", m);
    if (c) insights.push(c);
  }
  if (streak >= 3)
    insights.push(
      insight(
        "religious",
        "streak",
        "win",
        `${streak}-day streak of all prayers on time`,
        {
          href: HREF,
          weight: 1 + Math.min(streak, 30) / 10,
        }
      )
    );
  const missedBy = new Map<string, number>();
  for (const r of cur.missed)
    missedBy.set(r.prayer, (missedBy.get(r.prayer) ?? 0) + 1);
  const [worst] = [...missedBy].sort((a, b) => b[1] - a[1]);
  if (worst && worst[1] >= 2)
    insights.push(
      insight(
        "religious",
        "missed",
        "watch",
        `${PRAYER_NAMES[worst[0]] ?? worst[0]} is missed most often`,
        {
          detail: `Missed ${plural(worst[1], "time")} in this range.`,
          href: HREF,
          weight: 1 + worst[1] / 5,
        }
      )
    );
  if (qaza.cur.length > 0)
    insights.push(
      insight(
        "religious",
        "qaza",
        "win",
        `${plural(qaza.cur.length, "qaza prayer")} made up`,
        {
          detail: `${input.qazaPending} still owed.`,
          href: HREF,
          weight: 1 + Math.min(qaza.cur.length, 20) / 20,
        }
      )
    );

  const charts: ModuleReport["charts"] = [];
  if (w.buckets.length > 1 && p.cur.length > 0)
    charts.push({
      kind: "bars",
      id: "religious-prayers",
      title: "Prayers",
      format: "count",
      stacked: true,
      series: [
        {
          name: "On time",
          values: seriesOf(cur.onTime, w.buckets, r => r.date),
        },
        {
          name: "Missed",
          values: seriesOf(cur.missed, w.buckets, r => r.date),
        },
      ],
    });
  if (w.buckets.length > 1 && quran.cur.length > 0)
    charts.push({
      kind: "bars",
      id: "religious-quran",
      title: "Quran pages read",
      format: "count",
      series: [{ name: "Pages", values: pages.series! }],
    });

  const activeDays = new Set([
    ...distinctDays(p.cur, r => r.date),
    ...distinctDays(quran.cur, r => r.date),
    ...distinctDays(dhikr.cur, r => r.date),
  ]);

  return {
    ...moduleMeta("religious"),
    hasData:
      input.prayers.length +
        input.quran.length +
        input.dhikr.length +
        input.fasts.length >
        0 || input.qazaFulfilled.length > 0,
    empty: {
      text: "No prayers, Quran reading or dhikr logged in this range.",
      actionLabel: "Log today's prayers",
      actionHref: HREF,
    },
    score: cur.score,
    previousScore: prev.score,
    scoreBasis: "Prayers logged on time, out of 5 a day.",
    headline: [onTimeRate, streakMetric, pages, qazaDone],
    details: [
      onTimeRate,
      missed,
      streakMetric,
      qazaDone,
      pending,
      pages,
      khatms,
      dhikrTotal,
      fasting,
    ],
    charts,
    insights,
    activeDays: [...activeDays],
  };
}

export async function collectReligious(
  ctx: ReportContext
): Promise<ModuleReport> {
  const { userId, window: w } = ctx;
  const span = windowWhere(w);
  const [prayers, qaza, qazaPendingDaily, debts, dhikr, quran, state, fasts] =
    await Promise.all([
      prisma.prayerLog.findMany({
        where: { userId, date: span },
        select: { date: true, prayer: true, status: true },
      }),
      prisma.qazaPrayer.findMany({
        where: { userId, fulfilledAt: span },
        select: { fulfilledAt: true },
      }),
      prisma.qazaPrayer.count({ where: { userId, fulfilledAt: null } }),
      prisma.prayerDebt.findMany({ where: { userId } }),
      prisma.dhikrLog.findMany({
        where: { userId, date: span },
        select: { date: true, count: true },
      }),
      prisma.quranProgress.findMany({
        where: { userId, date: span },
        select: { date: true, pagesRead: true },
      }),
      prisma.quranState.findUnique({ where: { userId } }),
      prisma.fastingLog.findMany({
        where: { userId, completed: true, date: span },
        select: { date: true },
      }),
    ]);
  return summarizeReligious(
    {
      prayers,
      qazaFulfilled: qaza.flatMap(q => (q.fulfilledAt ? [q.fulfilledAt] : [])),
      dhikr,
      quran,
      fasts: fasts.map(f => f.date),
      qazaPending: qazaPendingDaily + historicalDebtRemaining(debts),
      quranPage: state?.currentPage ?? 1,
      khatms: state?.khatmsCompleted ?? 0,
    },
    w
  );
}
