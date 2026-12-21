import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { keyFromPlanDate, storedDayRange } from "@/lib/local-date";
import {
  parseWeekdays,
  sessionOn,
  type RotationConfig,
  type RotationSession,
} from "./rotation";

/**
 * Links plan blocks, the A/B rotation and logged workouts (#14). A workout
 * fulfils at most one block (Workout.planBlockId is unique) and finishing is
 * idempotent, so duplicate completion events change nothing.
 */

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
  );
}

export async function getRotation(userId: string) {
  return prisma.workoutRotation.findUnique({ where: { userId } });
}

export function rotationConfig(
  row: NonNullable<Awaited<ReturnType<typeof getRotation>>>
): RotationConfig {
  return {
    weekdays: parseWeekdays(row.weekdays),
    anchorDate: row.anchorDate,
    programAId: row.programAId,
    programBId: row.programBId,
  };
}

export type PlannedProgram = RotationSession & { programName: string };

/** The program the rotation schedules on `dateKey`, if any (archived programs are skipped). */
export async function plannedProgramFor(
  userId: string,
  dateKey: string
): Promise<PlannedProgram | null> {
  const row = await getRotation(userId);
  if (!row) return null;
  const session = sessionOn(rotationConfig(row), dateKey);
  if (!session) return null;
  const program = await prisma.workoutProgram.findFirst({
    where: { id: session.programId, userId, archivedAt: null },
    select: { name: true },
  });
  return program ? { ...session, programName: program.name } : null;
}

/** Creates a gym workout from a program, copying its planned targets. */
export async function createWorkoutFromProgram(
  userId: string,
  programId: string,
  date: Date,
  planBlockId?: string
) {
  const program = await prisma.workoutProgram.findFirst({
    where: { id: programId, userId },
    include: { exercises: { orderBy: { order: "asc" } } },
  });
  if (!program) return null;
  return prisma.workout.create({
    data: {
      userId,
      name: program.name,
      activityType: "gym",
      date,
      programId: program.id,
      planBlockId: planBlockId ?? null,
      exercises: {
        create: program.exercises.map((ex, index) => ({
          name: ex.name,
          order: index,
          plannedSets: ex.plannedSets,
          plannedReps: ex.plannedReps,
          plannedSeconds: ex.plannedSeconds,
          perSide: ex.perSide,
        })),
      },
    },
  });
}

export type StartResult =
  | { kind: "existing" | "created"; workoutId: string }
  | { kind: "no-session" }
  | { kind: "not-found" };

/**
 * Opens the workout for a workout plan block: the one already linked to it,
 * or a new one from the program the rotation schedules on the block's date.
 */
export async function startOrOpenPlannedWorkout(
  userId: string,
  blockId: string
): Promise<StartResult> {
  const block = await prisma.planBlock.findFirst({
    where: { id: blockId, userId, deletedAt: null },
    select: { id: true, planDate: true },
  });
  if (!block) return { kind: "not-found" };

  const linked = await prisma.workout.findFirst({
    where: { userId, planBlockId: block.id, deletedAt: null },
    select: { id: true },
  });
  if (linked) return { kind: "existing", workoutId: linked.id };

  const planned = await plannedProgramFor(
    userId,
    keyFromPlanDate(block.planDate)
  );
  if (!planned) return { kind: "no-session" };

  try {
    const workout = await createWorkoutFromProgram(
      userId,
      planned.programId,
      block.planDate,
      block.id
    );
    if (!workout) return { kind: "no-session" };
    return { kind: "created", workoutId: workout.id };
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    // Another tab started it a moment ago: open that one.
    const other = await prisma.workout.findFirst({
      where: { userId, planBlockId: block.id },
      select: { id: true },
    });
    if (!other) throw err;
    return { kind: "existing", workoutId: other.id };
  }
}

export type FinishResult = {
  /** False when the workout was already finished (duplicate event). */
  finished: boolean;
  blockId: string | null;
};

/**
 * Finishes a workout once and marks its plan block done once. A workout that
 * wasn't started from a block claims the first open workout block of its day.
 */
export async function finishWorkoutSession(
  userId: string,
  workoutId: string,
  now = new Date()
): Promise<FinishResult | null> {
  const workout = await prisma.workout.findFirst({
    where: { id: workoutId, userId, deletedAt: null },
    select: {
      id: true,
      date: true,
      createdAt: true,
      durationMin: true,
      planBlockId: true,
    },
  });
  if (!workout) return null;

  const elapsed = Math.round(
    (now.getTime() - workout.createdAt.getTime()) / 60000
  );
  const res = await prisma.workout.updateMany({
    where: { id: workout.id, userId, finishedAt: null },
    data: {
      finishedAt: now,
      ...(workout.durationMin == null && elapsed > 0 && elapsed <= 600
        ? { durationMin: elapsed }
        : {}),
    },
  });
  if (res.count === 0) return { finished: false, blockId: workout.planBlockId };

  let blockId = workout.planBlockId;
  if (!blockId) {
    const linkedIds = (
      await prisma.workout.findMany({
        where: { userId, planBlockId: { not: null } },
        select: { planBlockId: true },
      })
    ).map(w => w.planBlockId!);
    const candidate = await prisma.planBlock.findFirst({
      where: {
        userId,
        deletedAt: null,
        kind: "workout",
        status: "planned",
        planDate: storedDayRange(keyFromPlanDate(workout.date)),
        id: { notIn: linkedIds },
      },
      orderBy: { startTime: "asc" },
      select: { id: true },
    });
    if (candidate) {
      try {
        await prisma.workout.updateMany({
          where: { id: workout.id, userId },
          data: { planBlockId: candidate.id },
        });
        blockId = candidate.id;
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
  }

  if (blockId) {
    await prisma.planBlock.updateMany({
      where: { id: blockId, userId, status: "planned", deletedAt: null },
      data: { status: "done" },
    });
  }
  return { finished: true, blockId };
}
