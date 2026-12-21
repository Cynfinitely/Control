"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { getUserId, str } from "@/lib/actions";
import { revalidateUserCache } from "@/lib/cache";
import { success, failure, type ActionResult } from "@/lib/action-result";
import { isDateKey, storedDayRange } from "@/lib/local-date";
import { ensureDayMaterialized, markDayCleared } from "@/lib/plan/materialize";
import { getPlanSchedule, previewSchedule } from "@/lib/queries/plan-schedule";
import { scheduleConflicts } from "@/lib/plan/resolve-template";
import { getUserTodayKey } from "@/lib/user-zone";

function invalidate(userId: string) {
  revalidateUserCache(userId, "plan", "dashboard");
}

const weekdaysSchema = z.array(z.coerce.number().int().min(0).max(6)).max(7);

/** Assigns one template to several weekdays (replacing that template's previous days). */
export async function setTemplateWeekdays(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const templateId = str(formData.get("templateId"));
  const parsed = weekdaysSchema.safeParse(formData.getAll("weekday"));
  if (!parsed.success) return failure("Pick valid weekdays.");
  const weekdays = [...new Set(parsed.data)];

  const template = await prisma.planTemplate.findFirst({
    where: { id: templateId, userId },
    select: { id: true, name: true },
  });
  if (!template) return failure("Template not found.");

  await prisma.$transaction([
    prisma.planTemplateSchedule.deleteMany({
      where: { userId, templateId, weekday: { notIn: weekdays } },
    }),
    ...weekdays.map(weekday =>
      prisma.planTemplateSchedule.upsert({
        where: { userId_weekday: { userId, weekday } },
        create: { userId, weekday, templateId },
        update: { templateId },
      })
    ),
  ]);
  invalidate(userId);
  return success(
    weekdays.length
      ? `“${template.name}” scheduled on ${weekdays.length} day${weekdays.length === 1 ? "" : "s"}`
      : `“${template.name}” removed from the week`
  );
}

const overrideSchema = z
  .object({
    startDate: z.string().refine(isDateKey, "Pick a start date."),
    endDate: z.string().refine(isDateKey, "Pick an end date."),
    target: z.string().min(1, "Pick a template or day off."),
    label: z.string().max(80).optional(),
  })
  .refine(v => v.endDate >= v.startDate, {
    message: "The end date must be on or after the start date.",
  });

/** Adds a date or inclusive range that beats the weekly schedule. */
export async function createDateOverride(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const startDate = str(formData.get("startDate"));
  const parsed = overrideSchema.safeParse({
    startDate,
    endDate: str(formData.get("endDate")) || startDate,
    target: str(formData.get("target")),
    label: str(formData.get("label")) || undefined,
  });
  if (!parsed.success)
    return failure(parsed.error.issues[0]?.message ?? "Invalid override.");
  const { endDate, target, label } = parsed.data;

  const dayOff = target === "day-off";
  let templateId: string | null = null;
  if (!dayOff) {
    const template = await prisma.planTemplate.findFirst({
      where: { id: target, userId },
      select: { id: true },
    });
    if (!template) return failure("Template not found.");
    templateId = template.id;
  }

  await prisma.planDateOverride.create({
    data: {
      userId,
      startDate,
      endDate,
      templateId,
      dayOff,
      label: label ?? null,
    },
  });
  invalidate(userId);
  return success(dayOff ? "Day off added" : "Override added");
}

export async function deleteDateOverride(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const res = await prisma.planDateOverride.deleteMany({
    where: { id, userId },
  });
  if (res.count === 0) return failure("Override not found.");
  invalidate(userId);
  return success("Override removed");
}

/** Turns automatic application on or off. Enabling shows conflicts first. */
export async function setPlanAutoApply(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const enable = str(formData.get("enabled")) === "true";
  const acknowledged = str(formData.get("acknowledge")) === "true";

  if (enable) {
    const data = await getPlanSchedule(userId);
    if (data.schedule.length === 0 && data.overrides.length === 0)
      return failure("Assign a template to at least one weekday first.");
    const conflicts = scheduleConflicts(
      previewSchedule(data, await getUserTodayKey(userId))
    );
    if (conflicts.length > 0 && !acknowledged)
      return failure(
        `Resolve these first (or confirm): ${conflicts.slice(0, 3).join(" ")}`
      );
  }

  await prisma.user.update({
    where: { id: userId },
    data: { planAutoApply: enable },
  });
  invalidate(userId);
  return success(
    enable ? "Automatic templates switched on" : "Automatic templates off"
  );
}

/**
 * Fills an empty day from the schedule if automation is on. Called by the
 * plan and Today pages for today and later dates; safe to repeat.
 */
export async function materializePlanDay(
  formData: FormData
): Promise<ActionResult & { created?: boolean }> {
  const userId = await getUserId();
  const dateKey = str(formData.get("dateKey"));
  if (!isDateKey(dateKey)) return failure("Invalid date.");
  if (dateKey < (await getUserTodayKey(userId)))
    return { ok: true, created: false };
  const result = await ensureDayMaterialized(userId, dateKey);
  if (result.status === "created") {
    invalidate(userId);
    return { ok: true, created: true };
  }
  return { ok: true, created: false };
}

/** Empties a day on purpose; the schedule will not refill it. */
export async function clearPlanDay(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const dateKey = str(formData.get("dateKey"));
  if (!isDateKey(dateKey)) return failure("Invalid date.");
  await prisma.planBlock.updateMany({
    where: { userId, deletedAt: null, planDate: storedDayRange(dateKey) },
    data: { deletedAt: new Date() },
  });
  await markDayCleared(userId, dateKey);
  invalidate(userId);
  return success("Day cleared");
}
