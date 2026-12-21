import Link from "next/link";
import { prisma } from "@/lib/db";
import { addDays, startOfWeek } from "@/lib/date";
import {
  WEEKLY_WORKOUT_GOAL,
  formatMinutes,
  weekStreak,
  weeklyBuckets,
} from "@/lib/exercise/overview";
import EmptyState from "@/components/EmptyState";
import FocusTarget from "@/components/FocusTarget";
import StatCard, { type StatDelta } from "@/components/StatCard";
import LogActivityCard from "../LogActivityCard";
import ProgramsSection from "../ProgramsSection";
import RotationCard from "../RotationCard";
import { getRotation } from "@/lib/exercise/planned-session";
import { parseWeekdays } from "@/lib/exercise/rotation";
import { getUserTodayKey } from "@/lib/user-zone";
import WorkoutRow from "../WorkoutRow";

const TREND_WEEKS = 8;

function countDelta(now: number, prev: number, unit: string): StatDelta {
  const diff = now - prev;
  return {
    text: diff === 0 ? "same" : `${diff > 0 ? "+" : "−"}${Math.abs(diff)}`,
    direction: diff > 0 ? "up" : diff < 0 ? "down" : "same",
    // An unfinished week is not "bad", so a drop stays neutral.
    tone: diff > 0 ? "good" : "neutral",
    title: `${prev} ${unit} last week`,
  };
}

export default async function OverviewTab({
  userId,
  todayValue,
}: {
  userId: string;
  todayValue: string;
}) {
  const now = new Date();
  const since = addDays(startOfWeek(now), -7 * (TREND_WEEKS - 1));
  const [recentLite, recent, programs, latestWeight, rotation, todayKey] =
    await Promise.all([
      prisma.workout.findMany({
        where: { userId, deletedAt: null, date: { gte: since } },
        select: {
          date: true,
          durationMin: true,
          distanceM: true,
          activityType: true,
        },
      }),
      prisma.workout.findMany({
        where: { userId, deletedAt: null },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        include: { _count: { select: { exercises: true } } },
        take: 6,
      }),
      prisma.workoutProgram.findMany({
        where: { userId },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: { exercises: { orderBy: { order: "asc" } } },
      }),
      prisma.bodyWeightLog.findFirst({
        where: { userId },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        select: { weightKg: true, date: true },
      }),
      getRotation(userId),
      getUserTodayKey(userId),
    ]);

  const weeks = weeklyBuckets(recentLite, now, TREND_WEEKS);
  const thisWeek = weeks[weeks.length - 1];
  const lastWeek = weeks[weeks.length - 2];
  const streak = weekStreak(weeks);
  const quickPrograms = programs
    .filter(p => !p.archivedAt && p.exercises.length > 0)
    .map(p => ({ id: p.id, name: p.name }));

  return (
    <div className="space-y-8">
      <section
        aria-label="This week"
        className="grid grid-cols-2 gap-3 @2xl:grid-cols-4"
      >
        <StatCard
          label="Workouts this week"
          icon="dumbbell"
          value={`${thisWeek.count} / ${WEEKLY_WORKOUT_GOAL}`}
          progress={Math.min(100, (thisWeek.count / WEEKLY_WORKOUT_GOAL) * 100)}
          tone={thisWeek.count >= WEEKLY_WORKOUT_GOAL ? "good" : "default"}
          status={
            thisWeek.count >= WEEKLY_WORKOUT_GOAL ? "Goal reached" : undefined
          }
          delta={countDelta(thisWeek.count, lastWeek.count, "workouts")}
          trend={weeks.map(w => w.count)}
        />
        <StatCard
          label="Active time"
          icon="clock"
          value={formatMinutes(thisWeek.minutes)}
          hint={`${thisWeek.activeDays} active ${thisWeek.activeDays === 1 ? "day" : "days"}`}
          trend={weeks.map(w => w.minutes)}
        />
        <StatCard
          label="Week streak"
          icon="flame"
          value={`${streak} ${streak === 1 ? "week" : "weeks"}`}
          hint="Weeks in a row with a workout"
          tone={streak >= 4 ? "good" : "default"}
        />
        <StatCard
          label="Body weight"
          icon="scale"
          value={latestWeight ? `${latestWeight.weightKg} kg` : "—"}
          hint={latestWeight ? "Latest weigh-in" : "Log your first weigh-in"}
          href="/dashboard/exercise?tab=body"
        />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <FocusTarget value="log">
            <LogActivityCard
              todayValue={todayValue}
              userId={userId}
              programs={quickPrograms}
            />
          </FocusTarget>
        </div>

        <section
          aria-labelledby="recent-workouts-title"
          className="lg:col-span-2"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="recent-workouts-title" className="section-title">
              Recent
            </h2>
            {recent.length > 0 && (
              <Link
                href="/dashboard/exercise?tab=history"
                className="link text-sm"
              >
                See all
              </Link>
            )}
          </div>
          {recent.length === 0 ? (
            <EmptyState
              icon="dumbbell"
              title="No workouts logged yet"
              description="Pick an activity and log it. It will show up here."
            />
          ) : (
            <ul className="card-flush divide-y divide-slate-100 dark:divide-slate-700">
              {recent.map(w => (
                <WorkoutRow
                  key={w.id}
                  workout={{ ...w, exerciseCount: w._count.exercises }}
                />
              ))}
            </ul>
          )}
        </section>
      </div>

      <ProgramsSection programs={programs} todayValue={todayValue} />

      <section aria-labelledby="rotation-title">
        <h2 id="rotation-title" className="section-title mb-3">
          A/B rotation
        </h2>
        <RotationCard
          todayKey={todayKey}
          programs={programs
            .filter(p => !p.archivedAt)
            .map(p => ({ id: p.id, name: p.name }))}
          rotation={
            rotation
              ? {
                  programAId: rotation.programAId,
                  programBId: rotation.programBId,
                  weekdays: parseWeekdays(rotation.weekdays),
                  anchorDate: rotation.anchorDate,
                  warmupMin: rotation.warmupMin,
                  workMin: rotation.workMin,
                  cooldownMin: rotation.cooldownMin,
                }
              : null
          }
        />
      </section>
    </div>
  );
}
