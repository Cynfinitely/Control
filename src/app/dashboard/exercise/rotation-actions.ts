"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getUserId, str } from "@/lib/actions";
import { revalidateUserCache } from "@/lib/cache";
import { success, failure, type ActionResult } from "@/lib/action-result";
import { isDateKey } from "@/lib/local-date";
import { serializeWeekdays } from "@/lib/exercise/rotation";
import {
  finishWorkoutSession,
  startOrOpenPlannedWorkout,
} from "@/lib/exercise/planned-session";
import { getUserTodayKey } from "@/lib/user-zone";

const minutes = z.coerce.number().int().min(0).max(180);

const rotationSchema = z
  .object({
    programAId: z.string().min(1, "Pick program A."),
    programBId: z.string().min(1, "Pick program B."),
    weekdays: z
      .array(z.coerce.number().int().min(0).max(6))
      .min(1, "Pick at least one training day."),
    anchorDate: z.string().refine(isDateKey, "Pick the anchor week."),
    warmupMin: minutes,
    workMin: minutes.refine(v => v > 0, "Working time must be above 0."),
    cooldownMin: minutes,
  })
  .refine(v => v.programAId !== v.programBId, {
    message: "Pick two different programs.",
  });

function invalidate(userId: string) {
  revalidateUserCache(userId, "dashboard", "exercise", "plan");
  revalidatePath("/dashboard/exercise");
}

export async function saveRotation(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const parsed = rotationSchema.safeParse({
    programAId: str(formData.get("programAId")),
    programBId: str(formData.get("programBId")),
    weekdays: formData.getAll("weekday"),
    anchorDate:
      str(formData.get("anchorDate")) || (await getUserTodayKey(userId)),
    warmupMin: str(formData.get("warmupMin")) || "5",
    workMin: str(formData.get("workMin")) || "30",
    cooldownMin: str(formData.get("cooldownMin")) || "5",
  });
  if (!parsed.success)
    return failure(parsed.error.issues[0]?.message ?? "Invalid rotation.");
  const v = parsed.data;

  const owned = await prisma.workoutProgram.count({
    where: {
      userId,
      archivedAt: null,
      id: { in: [v.programAId, v.programBId] },
    },
  });
  if (owned !== 2) return failure("Pick two of your active programs.");

  const data = {
    programAId: v.programAId,
    programBId: v.programBId,
    weekdays: serializeWeekdays(v.weekdays),
    anchorDate: v.anchorDate,
    warmupMin: v.warmupMin,
    workMin: v.workMin,
    cooldownMin: v.cooldownMin,
  };
  await prisma.workoutRotation.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
  });
  invalidate(userId);
  return success("A/B rotation saved");
}

export async function deleteRotation(): Promise<ActionResult> {
  const userId = await getUserId();
  await prisma.workoutRotation.deleteMany({ where: { userId } });
  invalidate(userId);
  return success("Rotation removed. Your programs are unchanged.");
}

/** From a workout plan block: open its session, starting today's A/B program if needed. */
export async function startPlannedWorkout(
  formData: FormData
): Promise<ActionResult | void> {
  const userId = await getUserId();
  const blockId = str(formData.get("blockId"));
  const res = await startOrOpenPlannedWorkout(userId, blockId);
  if (res.kind === "not-found") return failure("Block not found.");
  if (res.kind === "no-session") redirect("/dashboard/exercise");
  invalidate(userId);
  redirect(`/dashboard/exercise/${res.workoutId}`);
}

/** Ends the session (any time, e.g. after one round) and completes its block once. */
export async function finishWorkout(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const workoutId = str(formData.get("workoutId"));
  const res = await finishWorkoutSession(userId, workoutId);
  if (!res) return failure("Workout not found.");
  invalidate(userId);
  revalidatePath(`/dashboard/exercise/${workoutId}`);
  if (!res.finished) return success("Already finished");
  return success(
    res.blockId ? "Workout finished · plan block done" : "Workout finished"
  );
}
