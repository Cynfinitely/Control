import { prisma } from "@/lib/db";
import {
  addDaysToKey,
  keyFromPlanDate,
  planDateFromKey,
} from "@/lib/local-date";
import { moduleFilter, type ModuleId } from "@/lib/modules";
import { coveragePct, type WeeklyCounts } from "@/lib/habits";
import { getHabitGrid } from "@/lib/queries/habits";
import {
  actualMinutes,
  publishedByFormat,
  subscriberChange,
} from "@/lib/youtube";

/**
 * Measured progress for one local Monday–Sunday week (#18). Each section is
 * null when its module is switched off; numbers are left blank (null) rather
 * than guessed when nothing was recorded.
 */

export type WeightLog = {
  date: Date | string;
  createdAt: Date | string;
  weightKg: number;
};

export type WeightPeriod = {
  /** Average of each recorded day's last weigh-in, or null with no data. */
  average: number | null;
  /** Number of days with at least one weigh-in. */
  samples: number;
};

/** Average of each day's last weigh-in for dates from `start` to `end`. */
export function dailyLastWeightAverage(
  logs: readonly WeightLog[],
  start: string,
  end: string
): WeightPeriod {
  const lastPerDay = new Map<
    string,
    { at: number; created: number; kg: number }
  >();
  for (const l of logs) {
    const key = keyFromPlanDate(new Date(l.date));
    if (key < start || key > end) continue;
    // Latest by logged time; entries at the same time go by creation order.
    const at = new Date(l.date).getTime();
    const created = new Date(l.createdAt).getTime();
    const prev = lastPerDay.get(key);
    if (!prev || at > prev.at || (at === prev.at && created >= prev.created))
      lastPerDay.set(key, { at, created, kg: l.weightKg });
  }
  const values = [...lastPerDay.values()].map(v => v.kg);
  if (values.length === 0) return { average: null, samples: 0 };
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  return { average: Math.round(avg * 10) / 10, samples: values.length };
}

export type WeekSummary = {
  start: string;
  end: string;
  exercise: { strengthSessions: number; walkingMinutes: number } | null;
  weight: { current: WeightPeriod; previous: WeightPeriod } | null;
  habits: {
    habits: {
      id: string;
      name: string;
      counts: WeeklyCounts;
      coverage: number;
    }[];
  } | null;
  youtube: {
    productionMinutes: number;
    releases: number;
    subscriberChange: number | null;
  } | null;
};

/**
 * Loads the summary for the week starting `start` (a Monday). `todayKey`
 * stops partial weeks from counting future days as unlogged.
 */
export async function loadWeekSummary(
  userId: string,
  start: string,
  todayKey: string,
  disabled: readonly ModuleId[]
): Promise<WeekSummary> {
  const modules = moduleFilter(disabled);
  const end = addDaysToKey(start, 6);
  const countEnd = end < todayKey ? end : todayKey;
  const range = {
    gte: planDateFromKey(start),
    lt: planDateFromKey(addDaysToKey(end, 1)),
  };
  const previousStart = addDaysToKey(start, -7);

  const [workouts, weights, habits, yt] = await Promise.all([
    modules.has("exercise")
      ? prisma.workout.findMany({
          where: { userId, deletedAt: null, date: range },
          select: { activityType: true, durationMin: true },
        })
      : null,
    modules.has("exercise")
      ? prisma.bodyWeightLog.findMany({
          where: {
            userId,
            date: { gte: planDateFromKey(previousStart), lt: range.lt },
          },
          select: { date: true, createdAt: true, weightKg: true },
        })
      : null,
    modules.has("habits") && countEnd >= start
      ? getHabitGrid(userId, start, countEnd)
      : modules.has("habits")
        ? []
        : null,
    modules.has("youtube")
      ? Promise.all([
          prisma.productionLog.findMany({
            where: { userId, dateKey: { gte: start, lte: end } },
            select: { kind: true, minutes: true, dateKey: true },
          }),
          prisma.video.findMany({
            where: { userId, publishedDate: { gte: start, lte: end } },
            select: {
              id: true,
              format: true,
              stage: true,
              publishedDate: true,
            },
          }),
          prisma.channelSnapshot.findMany({
            where: { userId, dateKey: { lte: end } },
            select: {
              dateKey: true,
              subscribers: true,
              watchHours: true,
              windowDays: true,
            },
          }),
        ])
      : null,
  ]);

  const week = { start, end };
  return {
    start,
    end,
    exercise: workouts
      ? {
          strengthSessions: workouts.filter(w => w.activityType === "gym")
            .length,
          walkingMinutes: workouts
            .filter(w => w.activityType === "walk")
            .reduce((sum, w) => sum + (w.durationMin ?? 0), 0),
        }
      : null,
    weight: weights
      ? {
          current: dailyLastWeightAverage(weights, start, end),
          previous: dailyLastWeightAverage(
            weights,
            previousStart,
            addDaysToKey(start, -1)
          ),
        }
      : null,
    habits: habits
      ? {
          habits: habits.map(h => ({
            id: h.id,
            name: h.name,
            counts: h.counts,
            coverage: coveragePct(h.counts),
          })),
        }
      : null,
    youtube: yt
      ? {
          productionMinutes: actualMinutes(yt[0], week).total,
          releases: publishedByFormat(yt[1], week).total,
          subscriberChange: subscriberChange(yt[2], week)?.change ?? null,
        }
      : null,
  };
}

export const REFLECTION_FIELDS = [
  { id: "worship", label: "Worship", module: "religious" },
  { id: "service", label: "Service to others" },
  { id: "work", label: "Improving my work" },
  { id: "family", label: "Family time" },
] as const satisfies readonly {
  id: string;
  label: string;
  module?: ModuleId;
}[];

export type ReflectionId = (typeof REFLECTION_FIELDS)[number]["id"];
export type Reflection = Partial<Record<ReflectionId, string>>;

const MAX_REFLECTION = 2000;

/** Parses stored reflection JSON; bad or unknown content is dropped. */
export function parseReflection(raw: string | null | undefined): Reflection {
  if (!raw) return {};
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return {};
    const out: Reflection = {};
    for (const f of REFLECTION_FIELDS) {
      const v = (data as Record<string, unknown>)[f.id];
      if (typeof v === "string" && v.trim())
        out[f.id] = v.slice(0, MAX_REFLECTION);
    }
    return out;
  } catch {
    return {};
  }
}

export function serializeReflection(r: Reflection): string | null {
  const clean = parseReflection(JSON.stringify(r));
  return Object.keys(clean).length ? JSON.stringify(clean) : null;
}
