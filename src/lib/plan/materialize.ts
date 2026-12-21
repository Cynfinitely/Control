import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { planDateFromKey, storedDayRange } from "@/lib/local-date";
import { resolveTemplateForDate, type ResolvedDay } from "./resolve-template";

/**
 * Automatic application of the weekly template schedule (#12).
 *
 * A day is filled at most once. The PlanDayState row is the claim: whoever
 * creates it (or flips its materializedAt from null) copies the template, and
 * every other caller — a second tab, the cron job, a retry — sees the claim and
 * stops. A day the user cleared on purpose, or that already has (or had)
 * blocks, is never filled.
 */

export type MaterializeResult =
  | { status: "created"; templateId: string; blocks: number }
  | {
      status: "skipped";
      reason:
        | "disabled"
        | "already-materialized"
        | "cleared"
        | "has-blocks"
        | "no-template"
        | "day-off"
        | "claimed-elsewhere";
    };

/** Loads one account's schedule, overrides and templates and resolves `dateKey`. */
export async function resolveDayForUser(
  userId: string,
  dateKey: string
): Promise<ResolvedDay> {
  const [schedule, overrides, templates] = await Promise.all([
    prisma.planTemplateSchedule.findMany({
      where: { userId },
      select: { weekday: true, templateId: true },
    }),
    prisma.planDateOverride.findMany({
      where: { userId, startDate: { lte: dateKey }, endDate: { gte: dateKey } },
    }),
    prisma.planTemplate.findMany({
      where: { userId },
      select: { id: true, name: true },
    }),
  ]);
  return resolveTemplateForDate(dateKey, schedule, overrides, templates);
}

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
  );
}

/** Takes the one-time claim on a day. False when someone else already has it. */
async function claimDay(
  userId: string,
  dateKey: string,
  templateId: string
): Promise<boolean> {
  const now = new Date();
  try {
    await prisma.planDayState.create({
      data: { userId, dateKey, materializedAt: now, templateId },
    });
    return true;
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
  }
  // A state row exists (e.g. a mode was set first): claim it only if untouched.
  const res = await prisma.planDayState.updateMany({
    where: { userId, dateKey, materializedAt: null, clearedAt: null },
    data: { materializedAt: now, templateId },
  });
  return res.count === 1;
}

export async function ensureDayMaterialized(
  userId: string,
  dateKey: string
): Promise<MaterializeResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { planAutoApply: true },
  });
  if (!user?.planAutoApply) return { status: "skipped", reason: "disabled" };

  const state = await prisma.planDayState.findUnique({
    where: { userId_dateKey: { userId, dateKey } },
    select: { materializedAt: true, clearedAt: true },
  });
  if (state?.clearedAt) return { status: "skipped", reason: "cleared" };
  if (state?.materializedAt)
    return { status: "skipped", reason: "already-materialized" };

  // Any block for the day — even a deleted one — means the user already
  // shaped it by hand; never pour a template on top.
  const existing = await prisma.planBlock.count({
    where: { userId, planDate: storedDayRange(dateKey) },
  });
  if (existing > 0) return { status: "skipped", reason: "has-blocks" };

  const resolved = await resolveDayForUser(userId, dateKey);
  if (resolved.kind === "day-off")
    return { status: "skipped", reason: "day-off" };
  if (resolved.kind === "none")
    return { status: "skipped", reason: "no-template" };

  const template = await prisma.planTemplate.findFirst({
    where: { id: resolved.templateId, userId },
    include: { blocks: { orderBy: { sortOrder: "asc" } } },
  });
  if (!template || template.blocks.length === 0)
    return { status: "skipped", reason: "no-template" };

  if (!(await claimDay(userId, dateKey, template.id)))
    return { status: "skipped", reason: "claimed-elsewhere" };

  const planDate = planDateFromKey(dateKey);
  try {
    await prisma.planBlock.createMany({
      data: template.blocks.map((b, i) => ({
        userId,
        planDate,
        title: b.title,
        startTime: b.startTime,
        endTime: b.endTime,
        kind: b.kind,
        status: "planned",
        linkType: b.linkType,
        color: b.color,
        flex: b.flex,
        sortOrder: i,
      })),
    });
  } catch (err) {
    // Release the claim so a later run can try again.
    await prisma.planDayState.updateMany({
      where: { userId, dateKey },
      data: { materializedAt: null, templateId: null },
    });
    throw err;
  }

  return {
    status: "created",
    templateId: template.id,
    blocks: template.blocks.length,
  };
}

/** Marks a day as deliberately emptied so automation never refills it. */
export async function markDayCleared(
  userId: string,
  dateKey: string
): Promise<void> {
  const now = new Date();
  await prisma.planDayState.upsert({
    where: { userId_dateKey: { userId, dateKey } },
    create: { userId, dateKey, clearedAt: now },
    update: { clearedAt: now },
  });
}
