import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireModule } from "@/lib/session";
import { formatDate, toDateInputValue } from "@/lib/date";
import {
  activityLabel,
  formatDistance,
  formatPace,
  completedRounds,
  completedSets,
  formatPlan,
  nextSetPrefill,
  setProgress,
} from "@/lib/exercise/session";
import { getRotation } from "@/lib/exercise/planned-session";
import SessionBar from "./SessionBar";
import {
  detectPRs,
  formatKg,
  formatSetsSummary,
  normalizeExerciseName,
  sessionVolume,
  type PrKind,
  type StrengthSet,
} from "@/lib/exercise/strength";
import { rankExerciseNames } from "@/lib/exercise/suggest";
import PageHeader from "@/components/PageHeader";
import Breadcrumb from "@/components/Breadcrumb";
import EmptyState from "@/components/EmptyState";
import StatCard from "@/components/StatCard";
import DeleteWorkoutButton from "./DeleteWorkoutButton";
import EditWorkoutButton from "./EditWorkoutButton";
import ExerciseCard, { type ExerciseCardData } from "./ExerciseCard";
import ExercisePicker from "../ExercisePicker";

export const metadata = { title: "Workout" };

/** How many earlier exercise entries to scan for "last time" and PRs. */
const HISTORY_LIMIT = 600;

export default async function WorkoutDetail(props: {
  params: Promise<{ id: string }>;
}) {
  const params = await props.params;
  const user = await requireModule("exercise");
  const workout = await prisma.workout.findFirst({
    where: { id: params.id, userId: user.id, deletedAt: null },
    include: {
      program: { select: { id: true, name: true } },
      exercises: {
        orderBy: [{ order: "asc" }, { id: "asc" }],
        include: { sets: { orderBy: [{ order: "asc" }, { id: "asc" }] } },
      },
    },
  });

  if (!workout) notFound();

  const isGym = workout.activityType === "gym";
  const pace =
    workout.activityType === "run" || workout.activityType === "walk"
      ? formatPace(workout.distanceM, workout.durationMin)
      : null;

  const editable = {
    id: workout.id,
    name: workout.name,
    activityType: workout.activityType,
    walkKind: workout.walkKind,
    dateValue: toDateInputValue(workout.date),
    durationMin: workout.durationMin,
    distanceM: workout.distanceM,
    notes: workout.notes,
  };

  const header = (
    <PageHeader
      help="exercise:workout"
      breadcrumb={
        <Breadcrumb
          items={[
            { label: "Exercise", href: "/dashboard/exercise" },
            { label: workout.name },
          ]}
        />
      }
      title={workout.name}
      description={
        <>
          {activityLabel(workout.activityType)} · {formatDate(workout.date)}
          {workout.program && (
            <>
              {" · From "}
              <Link
                href={`/dashboard/exercise/programs/${workout.program.id}`}
                className="link"
              >
                {workout.program.name}
              </Link>
            </>
          )}
        </>
      }
      action={
        <div className="flex gap-2">
          <EditWorkoutButton workout={editable} />
          <DeleteWorkoutButton
            id={workout.id}
            name={workout.name}
            isGym={isGym}
          />
        </div>
      }
    />
  );

  if (!isGym) {
    return (
      <div>
        {header}
        {workout.notes && (
          <p className="mb-6 text-sm text-muted">{workout.notes}</p>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatCard
            label="Distance"
            value={
              workout.distanceM
                ? formatDistance(workout.activityType, workout.distanceM)
                : "—"
            }
          />
          <StatCard
            label="Duration"
            value={workout.durationMin ? `${workout.durationMin} min` : "—"}
          />
          {pace ? (
            <StatCard label="Average pace" value={pace} />
          ) : workout.walkKind ? (
            <StatCard
              label="Type"
              value={workout.walkKind === "indoor" ? "Indoor" : "Outdoor"}
            />
          ) : null}
        </div>
      </div>
    );
  }

  // Earlier sessions (strictly before this one) feed "last time" and PRs.
  const [prior, nameUses, programNames] = await Promise.all([
    prisma.workoutExercise.findMany({
      where: {
        workout: {
          userId: user.id,
          deletedAt: null,
          id: { not: workout.id },
          OR: [
            { date: { lt: workout.date } },
            { date: workout.date, createdAt: { lt: workout.createdAt } },
          ],
        },
        sets: { some: {} },
      },
      orderBy: [
        { workout: { date: "desc" } },
        { workout: { createdAt: "desc" } },
      ],
      select: {
        name: true,
        workout: { select: { id: true, date: true } },
        sets: {
          orderBy: { order: "asc" },
          select: { id: true, reps: true, weightKg: true },
        },
      },
      take: HISTORY_LIMIT,
    }),
    prisma.workoutExercise.findMany({
      where: { workout: { userId: user.id, deletedAt: null } },
      orderBy: { workout: { date: "desc" } },
      select: { name: true, workout: { select: { date: true } } },
      take: 400,
    }),
    prisma.workoutProgramExercise.findMany({
      where: { program: { userId: user.id, archivedAt: null } },
      select: { name: true },
    }),
  ]);

  const priorByName = new Map<
    string,
    { sets: StrengthSet[]; last: (typeof prior)[number] | null }
  >();
  for (const p of prior) {
    const key = normalizeExerciseName(p.name);
    const entry = priorByName.get(key) ?? { sets: [], last: null };
    entry.sets.push(...p.sets);
    // Rows are newest first, so the first one seen is the latest session.
    entry.last ??= p;
    priorByName.set(key, entry);
  }

  let prCount = 0;
  const cards: ExerciseCardData[] = workout.exercises.map(ex => {
    const history = priorByName.get(normalizeExerciseName(ex.name));
    const prs: Record<string, PrKind[]> = {};
    for (const pr of detectPRs(history?.sets ?? [], ex.sets)) {
      prs[pr.setId] = pr.kinds;
      prCount++;
    }
    const lastSummary = history?.last
      ? formatSetsSummary(history.last.sets)
      : null;
    return {
      id: ex.id,
      name: ex.name,
      plan: formatPlan(
        ex.plannedSets,
        ex.plannedReps,
        ex.plannedSeconds,
        ex.perSide
      ),
      progress: setProgress(completedSets(ex.sets, ex.perSide), ex.plannedSets),
      sets: ex.sets.map(s => ({
        id: s.id,
        reps: s.reps,
        weightKg: s.weightKg,
        durationSec: s.durationSec,
        side: s.side,
      })),
      prefill: nextSetPrefill(
        ex.sets,
        ex.plannedReps,
        ex.plannedSeconds,
        ex.perSide
      ),
      perSide: ex.perSide,
      timed: ex.plannedSeconds != null,
      lastTime:
        history?.last && lastSummary
          ? {
              summary: lastSummary,
              date: formatDate(history.last.workout.date),
            }
          : null,
      prs,
    };
  });

  const allSets = workout.exercises.flatMap(ex => ex.sets);
  const rotation = workout.programId ? await getRotation(user.id) : null;
  const budget =
    rotation &&
    (rotation.programAId === workout.programId ||
      rotation.programBId === workout.programId)
      ? {
          warmupMin: rotation.warmupMin,
          workMin: rotation.workMin,
          cooldownMin: rotation.cooldownMin,
        }
      : null;
  const rounds = completedRounds(workout.exercises);
  const volume = sessionVolume(allSets);
  const suggestions = rankExerciseNames(
    [
      ...nameUses.map(u => ({ name: u.name, date: u.workout.date })),
      // Program exercises rank like an old use, after recent history.
      ...programNames.map(p => ({ name: p.name, date: new Date(0) })),
    ],
    new Date()
  );

  return (
    <div>
      {header}
      {workout.notes && (
        <p className="mb-6 text-sm text-muted">{workout.notes}</p>
      )}

      <SessionBar
        workoutId={workout.id}
        finished={workout.finishedAt !== null}
        rounds={rounds}
        budget={budget}
        hasBlock={workout.planBlockId !== null}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        <StatCard
          size="sm"
          label="Exercises"
          value={workout.exercises.length}
        />
        <StatCard size="sm" label="Sets" value={allSets.length} />
        <StatCard
          size="sm"
          label="Volume"
          value={volume > 0 ? formatKg(volume) : "—"}
          hint="Reps × weight"
        />
        <StatCard
          size="sm"
          label="Records"
          icon="trophy"
          value={prCount}
          tone={prCount > 0 ? "good" : "default"}
          status={prCount > 0 ? "New PR" : undefined}
        />
      </div>

      {cards.length === 0 && (
        <EmptyState
          icon="dumbbell"
          title="No exercises yet"
          description="Pick an exercise below, then log each set as you go."
        />
      )}

      <div className="space-y-4">
        {cards.map(ex => (
          <ExerciseCard key={ex.id} ex={ex} workoutId={workout.id} />
        ))}
      </div>

      <div className="card mt-4">
        <ExercisePicker
          key={workout.exercises.length}
          workoutId={workout.id}
          suggestions={suggestions}
          existing={workout.exercises.map(ex => ex.name)}
        />
      </div>
    </div>
  );
}
