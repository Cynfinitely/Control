import { prisma } from "@/lib/db";
import {
  weeklyFoodSummary,
  weeklyObservations,
  type FoodInsightEntry,
} from "@/lib/food/insights";
import { changeInsight, insight, plural } from "@/lib/reports/insights";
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

export type FoodEntryRow = FoodInsightEntry & { date: Date };
export type WaterRow = { date: Date; glasses: number };
export type FoodTarget = { calories: number; protein: number } | null;

const HREF = "/dashboard/food/report";

/** Per-day calorie totals, for target adherence. */
function caloriesByDay(entries: FoodEntryRow[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of entries) {
    if (e.calories <= 0) continue;
    const k = dayKey(e.date);
    out.set(k, (out.get(k) ?? 0) + e.calories);
  }
  return out;
}

function spanStats(
  entries: FoodEntryRow[],
  water: WaterRow[],
  days: number,
  target: FoodTarget,
  timeZone: string
) {
  const summary = weeklyFoodSummary(entries, { timeZone, daysInPeriod: days });
  const n = summary.nutrition;
  const avgKcal = n ? n.calories / n.daysWithData : null;
  const avgProtein = n ? n.protein / n.daysWithData : null;
  const kcalDays = caloriesByDay(entries);
  const onTarget = target
    ? [...kcalDays.values()].filter(
        k => Math.abs(k - target.calories) <= target.calories * 0.1
      ).length
    : 0;
  const onTargetRate = target ? ratio(onTarget, kcalDays.size) : null;
  return {
    summary,
    avgKcal,
    avgProtein,
    macros: n,
    waterPerDay: days > 0 ? sum(water, r => r.glasses) / days : null,
    onTarget,
    kcalDays: kcalDays.size,
    score:
      summary.totalMeals > 0
        ? scoreFrom([
            { ratio: summary.daysLogged / days, weight: 0.6 },
            { ratio: onTargetRate, weight: 0.4 },
          ])
        : null,
  };
}

export function summarizeFood(
  entries: FoodEntryRow[],
  water: WaterRow[],
  target: FoodTarget,
  w: ReportWindow,
  timeZone: string
): ModuleReport {
  const e = splitRows(entries, r => r.date, w);
  const wa = splitRows(water, r => r.date, w);
  const cur = spanStats(e.cur, wa.cur, w.days, target, timeZone);
  const prev = spanStats(e.prev, wa.prev, w.prevDays, target, timeZone);

  const daysLogged: Metric = {
    id: "days-logged",
    label: "Days logged",
    value: Math.round((cur.summary.daysLogged / w.days) * 100),
    previous:
      prev.summary.totalMeals > 0
        ? Math.round((prev.summary.daysLogged / w.prevDays) * 100)
        : null,
    format: "percent",
    polarity: "up",
    hint: `${cur.summary.daysLogged} of ${w.days} days`,
    href: HREF,
  };
  const kcal: Metric = {
    id: "kcal",
    label: "Avg calories / day",
    value: cur.avgKcal,
    previous: prev.avgKcal,
    format: "kcal",
    polarity: "neutral",
    target: target?.calories ?? null,
    hint: target ? `Target ${Math.round(target.calories)} kcal` : undefined,
    href: HREF,
  };
  const protein: Metric = {
    id: "protein",
    label: "Avg protein / day",
    value: cur.avgProtein,
    previous: prev.avgProtein,
    format: "grams",
    polarity: "up",
    target: target?.protein ?? null,
    hint: target ? `Target ${Math.round(target.protein)} g` : undefined,
    href: HREF,
  };
  const water_: Metric = {
    id: "water",
    label: "Water / day",
    value: cur.waterPerDay,
    previous: prev.waterPerDay,
    format: "decimal",
    polarity: "up",
    hint: "Glasses",
    href: "/dashboard/food",
  };
  const meals: Metric = {
    id: "meals",
    label: "Meals logged",
    value: cur.summary.totalMeals,
    previous: prev.summary.totalMeals,
    format: "count",
    polarity: "neutral",
    href: HREF,
  };
  const snackDays: Metric = {
    id: "snack-days",
    label: "Snack days",
    value: cur.summary.snackDays,
    previous: prev.summary.snackDays,
    format: "count",
    polarity: "down",
    href: HREF,
  };
  const onTarget: Metric = {
    id: "on-target",
    label: "Days within 10% of calorie target",
    value: target ? cur.onTarget : null,
    previous: target ? prev.onTarget : null,
    format: "count",
    polarity: "up",
    href: "/dashboard/food/settings",
  };

  const insights: Insight[] = [];
  for (const m of [daysLogged, protein]) {
    const c = changeInsight("food", m);
    if (c) insights.push(c);
  }
  if (
    target &&
    cur.avgProtein !== null &&
    cur.avgProtein < target.protein * 0.8
  )
    insights.push(
      insight("food", "protein-low", "watch", "Protein below target", {
        detail: `Averaging ${Math.round(cur.avgProtein)} g a day against ${Math.round(target.protein)} g.`,
        href: HREF,
        weight: 1.4,
      })
    );
  if (target && cur.kcalDays >= 3 && cur.onTarget / cur.kcalDays >= 0.7)
    insights.push(
      insight(
        "food",
        "on-target",
        "win",
        `On calorie target ${plural(cur.onTarget, "day")}`,
        {
          href: HREF,
          weight: 1.3,
        }
      )
    );
  const unlogged = w.days - cur.summary.daysLogged;
  if (cur.summary.totalMeals > 0 && w.days >= 7 && unlogged / w.days > 0.4)
    insights.push(
      insight(
        "food",
        "gaps",
        "watch",
        `${plural(unlogged, "day")} without food logged`,
        {
          detail: "Averages are only as good as the days you log.",
          href: "/dashboard/food",
          weight: 1.1,
        }
      )
    );
  // Reuse the food module's own observations, minus the days-logged line the KPIs already show.
  weeklyObservations(cur.summary, "in this range")
    .slice(1, 3)
    .forEach((text, i) =>
      insights.push(
        insight("food", `obs-${i}`, "info", text, { href: HREF, weight: 0.4 })
      )
    );

  const charts: ModuleReport["charts"] = [];
  if (w.buckets.length > 1 && cur.macros) {
    // Average of daily totals, over the days that have calories logged.
    const perDay = (rows: FoodEntryRow[], buckets: ReportWindow["buckets"]) =>
      seriesOf(
        [...caloriesByDay(rows)].map(([k, kcal]) => ({
          date: new Date(`${k}T12:00:00`),
          kcal,
        })),
        buckets,
        p => p.date,
        p => p.kcal,
        "avg"
      );
    charts.push({
      kind: "trend",
      id: "food-kcal",
      title:
        w.granularity === "day"
          ? "Calories per day"
          : "Avg calories per logged day",
      format: "kcal",
      series: { name: "Calories", values: perDay(e.cur, w.buckets) },
      previous: perDay(e.prev, w.prevBuckets),
      target: target?.calories ?? null,
      zeroBased: true,
    });
  }
  if (cur.macros && cur.macros.calories > 0) {
    charts.push({
      kind: "split",
      id: "food-macros",
      title: "Where calories came from",
      format: "kcal",
      items: [
        { label: "Protein", value: Math.round(cur.macros.protein * 4) },
        { label: "Carbs", value: Math.round(cur.macros.carbs * 4) },
        { label: "Fat", value: Math.round(cur.macros.fat * 9) },
      ],
    });
  }

  return {
    ...moduleMeta("food"),
    hasData: entries.length > 0 || water.length > 0,
    empty: {
      text: "No food logged in this range.",
      actionLabel: "Log a meal",
      actionHref: "/dashboard/food",
    },
    score: cur.score,
    previousScore: prev.score,
    scoreBasis: target
      ? "60% days with food logged, 40% days within 10% of your calorie target."
      : "Days with food logged. Set a calorie target to include adherence.",
    headline: [daysLogged, kcal, protein, water_],
    details: [daysLogged, meals, kcal, protein, onTarget, water_, snackDays],
    charts,
    insights,
    activeDays: [...distinctDays(e.cur, r => r.date)],
  };
}

export async function collectFood(ctx: ReportContext): Promise<ModuleReport> {
  const { userId, window: w } = ctx;
  const span = windowWhere(w);
  const [entries, water, target] = await Promise.all([
    prisma.foodLogEntry.findMany({
      where: { userId, deletedAt: null, date: span },
      select: {
        name: true,
        meal: true,
        items: true,
        date: true,
        eatenAt: true,
        defaultMealId: true,
        calories: true,
        protein: true,
        carbs: true,
        fat: true,
      },
    }),
    prisma.waterLog.findMany({
      where: { userId, date: span },
      select: { date: true, glasses: true },
    }),
    prisma.nutritionTarget.findUnique({
      where: { userId },
      select: { calories: true, protein: true },
    }),
  ]);
  return summarizeFood(entries, water, target, w, ctx.timeZone);
}
