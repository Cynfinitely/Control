import { prisma } from "@/lib/db";
import { addDays, startOfDay } from "@/lib/date";
import { moduleFilter, type ModuleId } from "@/lib/modules";
import { rankInsights } from "@/lib/reports/insights";
import type { ReportRange } from "@/lib/reports/range";
import { overallScore } from "@/lib/reports/score";
import { dayKey, windowFor } from "@/lib/reports/series";
import type { Insight, ModuleReport, ReportContext } from "@/lib/reports/types";
import { collectBudget } from "@/lib/reports/modules/budget";
import { collectCareer } from "@/lib/reports/modules/career";
import { collectExercise } from "@/lib/reports/modules/exercise";
import { collectFood } from "@/lib/reports/modules/food";
import { collectGoals } from "@/lib/reports/modules/goals";
import { collectJournal } from "@/lib/reports/modules/journal";
import { collectMigraine } from "@/lib/reports/modules/migraine";
import { collectNetworking } from "@/lib/reports/modules/networking";
import { collectReligious } from "@/lib/reports/modules/religious";
import {
  collectPlan,
  collectPrinciples,
  collectReview,
} from "@/lib/reports/modules/routines";
import { collectTodos } from "@/lib/reports/modules/todos";
import { collectWork } from "@/lib/reports/modules/work";

const DEFAULT_TIME_ZONE = "Europe/Istanbul";

/** Report sections in display order. Add a module here to report on it. */
const COLLECTORS: {
  module: ModuleId;
  collect: (ctx: ReportContext) => Promise<ModuleReport>;
}[] = [
  { module: "todos", collect: collectTodos },
  { module: "plan", collect: collectPlan },
  { module: "work", collect: collectWork },
  { module: "goals", collect: collectGoals },
  { module: "food", collect: collectFood },
  { module: "exercise", collect: collectExercise },
  { module: "migraine", collect: collectMigraine },
  { module: "religious", collect: collectReligious },
  { module: "budget", collect: collectBudget },
  { module: "career", collect: collectCareer },
  { module: "networking", collect: collectNetworking },
  { module: "journal", collect: collectJournal },
  { module: "review", collect: collectReview },
  { module: "principles", collect: collectPrinciples },
];

export type ReportOverview = {
  score: number | null;
  previousScore: number | null;
  highlights: Insight[];
  attention: Insight[];
  /** One entry per day of the span: how many modules had activity. */
  activity: { date: string; count: number }[];
};

export type Report = {
  /** Bucket labels shared by every chart's x axis. */
  axis: string[];
  previousAxis: string[];
  modules: ModuleReport[];
  overview: ReportOverview;
};

export function buildOverview(
  modules: ModuleReport[],
  from: Date,
  end: Date
): ReportOverview {
  const scored = modules.filter(m => m.hasData);
  const insights = modules.flatMap(m => m.insights);
  const counts = new Map<string, number>();
  for (const m of modules)
    for (const d of m.activeDays) counts.set(d, (counts.get(d) ?? 0) + 1);
  const activity: ReportOverview["activity"] = [];
  for (let d = startOfDay(from); d <= end; d = addDays(d, 1))
    activity.push({ date: dayKey(d), count: counts.get(dayKey(d)) ?? 0 });
  return {
    score: overallScore(scored.map(m => m.score)),
    previousScore: overallScore(scored.map(m => m.previousScore)),
    highlights: rankInsights(insights, "win"),
    attention: rankInsights(insights, "watch"),
    activity,
  };
}

/**
 * The report for `range`, covering only the modules the user has switched on.
 * Each collector reads the current and previous span in one query.
 */
export async function buildReport(
  userId: string,
  range: ReportRange,
  disabled: readonly ModuleId[],
  now = new Date()
): Promise<Report> {
  const filter = moduleFilter(disabled);
  const window = windowFor(range, now);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  const ctx: ReportContext = {
    userId,
    window,
    timeZone: user?.timezone ?? DEFAULT_TIME_ZONE,
  };
  const modules = (
    await Promise.all(
      COLLECTORS.filter(c => filter.has(c.module)).map(c => c.collect(ctx))
    )
  ).map(m =>
    // A module with nothing logged has no score; it shouldn't drag the overall down.
    m.hasData ? m : { ...m, score: null, previousScore: null, insights: [] }
  );
  return {
    axis: window.buckets.map(b => b.label),
    previousAxis: window.prevBuckets.map(b => b.label),
    modules,
    overview: buildOverview(modules, range.from, range.end),
  };
}
