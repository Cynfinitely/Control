import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  eachDateKey,
  keyFromPlanDate,
  planDateFromKey,
  addDaysToKey,
} from "@/lib/local-date";
import {
  derivedState,
  isHabitSource,
  weeklyCounts,
  type HabitState,
  type HabitValue,
  type PrayerDay,
  type WeeklyCounts,
} from "@/lib/habits";

export type HabitRow = {
  id: string;
  name: string;
  source: string | null;
  archived: boolean;
  /** State per date key in the requested range. */
  days: Record<string, HabitState>;
  counts: WeeklyCounts;
};

/** Workout days and prayer tallies for module-backed habits, per local date. */
async function moduleData(userId: string, start: string, end: string) {
  const range = {
    gte: planDateFromKey(start),
    lt: planDateFromKey(addDaysToKey(end, 1)),
  };
  const [workouts, prayers] = await Promise.all([
    prisma.workout.findMany({
      where: { userId, deletedAt: null, date: range },
      select: { date: true },
    }),
    prisma.prayerLog.findMany({
      where: { userId, date: range },
      select: { date: true, status: true },
    }),
  ]);
  const workoutDays = new Set(workouts.map(w => keyFromPlanDate(w.date)));
  const prayerDays = new Map<string, PrayerDay>();
  for (const p of prayers) {
    const key = keyFromPlanDate(p.date);
    const day = prayerDays.get(key) ?? { onTime: 0, missed: 0 };
    if (p.status === "missed") day.missed++;
    else day.onTime++;
    prayerDays.set(key, day);
  }
  return { workoutDays, prayerDays };
}

/**
 * Habits with their state on each date from `start` to `end`. Archived
 * habits are included only when asked, with their history intact.
 */
export async function getHabitGrid(
  userId: string,
  start: string,
  end: string,
  opts: { includeArchived?: boolean } = {}
): Promise<HabitRow[]> {
  const [habits, entries, data] = await Promise.all([
    prisma.habit.findMany({
      where: opts.includeArchived ? { userId } : { userId, archivedAt: null },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, source: true, archivedAt: true },
    }),
    prisma.habitEntry.findMany({
      where: { userId, dateKey: { gte: start, lte: end } },
      select: { habitId: true, dateKey: true, value: true },
    }),
    moduleData(userId, start, end),
  ]);
  const dates = eachDateKey(start, end);
  const answer = new Map(
    entries.map(e => [`${e.habitId}:${e.dateKey}`, e.value])
  );

  return habits.map(h => {
    const stateOf = (key: string): HabitState => {
      if (isHabitSource(h.source)) return derivedState(h.source, key, data);
      const v = answer.get(`${h.id}:${key}`);
      return v === "yes" || v === "no" ? v : "unlogged";
    };
    const days: Record<string, HabitState> = {};
    for (const key of dates) days[key] = stateOf(key);
    return {
      id: h.id,
      name: h.name,
      source: h.source,
      archived: h.archivedAt !== null,
      days,
      counts: weeklyCounts(dates, stateOf),
    };
  });
}

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
  );
}

/**
 * Sets (yes/no) or clears one answer. Concurrent writes resolve to the last
 * one; they never create a second row for the same habit and date.
 */
export async function writeHabitEntry(
  userId: string,
  habitId: string,
  dateKey: string,
  value: HabitValue | null
): Promise<"saved" | "cleared" | "not-found" | "derived"> {
  const habit = await prisma.habit.findFirst({
    where: { id: habitId, userId },
    select: { id: true, source: true },
  });
  if (!habit) return "not-found";
  if (isHabitSource(habit.source)) return "derived";

  if (value === null) {
    await prisma.habitEntry.deleteMany({ where: { userId, habitId, dateKey } });
    return "cleared";
  }
  const write = () =>
    prisma.habitEntry.upsert({
      where: { habitId_dateKey: { habitId, dateKey } },
      create: { userId, habitId, dateKey, value },
      update: { value },
    });
  try {
    await write();
  } catch (err) {
    // Two first answers at once: the loser retries as an update.
    if (!isUniqueViolation(err)) throw err;
    await prisma.habitEntry.updateMany({
      where: { userId, habitId, dateKey },
      data: { value },
    });
  }
  return "saved";
}
