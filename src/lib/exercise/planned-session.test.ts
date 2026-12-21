import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  createTestDatabase,
  sqliteClientAvailable,
} from "@/lib/isolation/test-db";

describe.skipIf(!sqliteClientAvailable())("planned workouts", () => {
  let prisma: PrismaClient;
  let mod: typeof import("./planned-session");
  let local: typeof import("@/lib/local-date");
  let cleanup = () => {};
  let user = "";
  let other = "";
  let programA = "";
  let programB = "";

  beforeAll(async () => {
    ({ cleanup } = createTestDatabase("planned-session"));
    ({ prisma } = await import("@/lib/db"));
    mod = await import("./planned-session");
    local = await import("@/lib/local-date");
    user = (
      await prisma.user.create({ data: { email: "u@t", passwordHash: "x" } })
    ).id;
    other = (
      await prisma.user.create({ data: { email: "o@t", passwordHash: "x" } })
    ).id;
    programA = (
      await prisma.workoutProgram.create({
        data: {
          userId: user,
          name: "Full body A",
          exercises: {
            create: [
              {
                name: "Farmer hold",
                plannedSets: 2,
                plannedSeconds: 20,
                perSide: true,
              },
              {
                name: "One-arm row",
                plannedSets: 3,
                plannedReps: 8,
                perSide: true,
              },
              { name: "Push-up", plannedSets: 3, plannedReps: 12 },
            ],
          },
        },
      })
    ).id;
    programB = (
      await prisma.workoutProgram.create({
        data: {
          userId: user,
          name: "Full body B",
          exercises: {
            create: [{ name: "Squat", plannedSets: 3, plannedReps: 10 }],
          },
        },
      })
    ).id;
    await prisma.workoutRotation.create({
      data: {
        userId: user,
        programAId: programA,
        programBId: programB,
        weekdays: "1,3,5",
        anchorDate: "2026-12-14",
      },
    });
  }, 120_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    cleanup();
  });

  const block = (userId: string, key: string, title = "Workout") =>
    prisma.planBlock.create({
      data: {
        userId,
        planDate: local.planDateFromKey(key),
        title,
        kind: "workout",
        startTime: "07:00",
        endTime: "07:40",
      },
    });

  it("opens the scheduled A/B program from a morning block, once", async () => {
    const b = await block(user, "2026-12-14"); // Monday → A
    const first = await mod.startOrOpenPlannedWorkout(user, b.id);
    expect(first.kind).toBe("created");
    const again = await mod.startOrOpenPlannedWorkout(user, b.id);
    expect(again).toEqual({
      kind: "existing",
      workoutId: (first as { workoutId: string }).workoutId,
    });
    const w = await prisma.workout.findFirstOrThrow({
      where: { userId: user, planBlockId: b.id },
      include: { exercises: { orderBy: { order: "asc" } } },
    });
    expect(w.programId).toBe(programA);
    expect(w.exercises[0]).toMatchObject({ plannedSeconds: 20, perSide: true });
    expect(w.exercises[1]).toMatchObject({ plannedReps: 8, perSide: true });
  });

  it("logs 20 s per hand and bodyweight sets without a weight", async () => {
    const w = await prisma.workout.findFirstOrThrow({
      where: { userId: user, programId: programA },
      include: { exercises: { orderBy: { order: "asc" } } },
    });
    const [hold, , pushup] = w.exercises;
    await prisma.exerciseSet.createMany({
      data: [
        { workoutExerciseId: hold.id, durationSec: 20, side: "left" },
        { workoutExerciseId: hold.id, durationSec: 20, side: "right" },
        { workoutExerciseId: pushup.id, reps: 12 },
      ],
    });
    const sets = await prisma.exerciseSet.findMany({
      where: { workoutExerciseId: { in: [hold.id, pushup.id] } },
    });
    expect(sets.every(s => s.weightKg === null)).toBe(true);
  });

  it("completes the block once, even with duplicate finish events", async () => {
    const w = await prisma.workout.findFirstOrThrow({
      where: { userId: user, programId: programA },
    });
    const results = await Promise.all([
      mod.finishWorkoutSession(user, w.id),
      mod.finishWorkoutSession(user, w.id),
    ]);
    expect(results.filter(r => r?.finished)).toHaveLength(1);
    const b = await prisma.planBlock.findUniqueOrThrow({
      where: { id: w.planBlockId! },
    });
    expect(b.status).toBe("done");
    expect((await mod.finishWorkoutSession(user, w.id))?.finished).toBe(false);
  });

  it("a skipped Wednesday doesn't move Friday's session", async () => {
    const wed = await block(user, "2026-12-16");
    await prisma.planBlock.update({
      where: { id: wed.id },
      data: { status: "skipped" },
    });
    expect((await mod.plannedProgramFor(user, "2026-12-18"))?.slot).toBe("A");
    expect((await mod.plannedProgramFor(user, "2026-12-16"))?.slot).toBe("B");
  });

  it("an ad-hoc workout claims that day's open workout block on finish", async () => {
    const fri = await block(user, "2026-12-18");
    const w = await mod.createWorkoutFromProgram(
      user,
      programA,
      local.planDateFromKey("2026-12-18")
    );
    const res = await mod.finishWorkoutSession(user, w!.id);
    expect(res).toEqual({ finished: true, blockId: fri.id });
    expect(
      (await prisma.planBlock.findUniqueOrThrow({ where: { id: fri.id } }))
        .status
    ).toBe("done");
  });

  it("never opens another account's block or program", async () => {
    const mine = await block(user, "2026-12-21");
    expect(await mod.startOrOpenPlannedWorkout(other, mine.id)).toEqual({
      kind: "not-found",
    });
    const theirs = await block(other, "2026-12-21");
    expect(await mod.startOrOpenPlannedWorkout(other, theirs.id)).toEqual({
      kind: "no-session",
    });
    expect(
      await mod.createWorkoutFromProgram(other, programA, new Date())
    ).toBeNull();
  });
});
