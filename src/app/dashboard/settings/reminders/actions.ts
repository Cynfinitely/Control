"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getUserId, str } from "@/lib/actions";
import { success, failure, type ActionResult } from "@/lib/action-result";
import { hhmmToMinutes } from "@/lib/local-date";

const time = z
  .string()
  .refine(v => hhmmToMinutes(v) !== null, "Use a time like 06:00.");

const settingsSchema = z.object({
  morningTime: time,
  afternoonTime: time,
  nightTime: time,
  sundayReviewTime: time,
  privacy: z.enum(["private", "titles"]),
  quietWhenEmpty: z.boolean(),
});

/** Saves when the plan reminders go out and what they may contain. */
export async function saveReminderSettings(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const parsed = settingsSchema.safeParse({
    morningTime: str(formData.get("morningTime")),
    afternoonTime: str(formData.get("afternoonTime")),
    nightTime: str(formData.get("nightTime")),
    sundayReviewTime: str(formData.get("sundayReviewTime")),
    privacy: str(formData.get("privacy")) || "private",
    quietWhenEmpty: str(formData.get("quietWhenEmpty")) === "true",
  });
  if (!parsed.success) return failure(parsed.error.issues[0].message);
  const { morningTime, afternoonTime, nightTime } = parsed.data;
  const m = [morningTime, afternoonTime, nightTime].map(t => hhmmToMinutes(t)!);
  if (!(m[0] < m[1] && m[1] < m[2]))
    return failure("Morning, afternoon and night must be in that order.");

  await prisma.reminderConfig.upsert({
    where: { userId },
    create: { userId, ...parsed.data },
    update: parsed.data,
  });
  revalidatePath("/dashboard/settings/reminders");
  return success("Reminder settings saved");
}
