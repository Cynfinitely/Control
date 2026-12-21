"use server";

import { prisma } from "@/lib/db";
import { getUserId, str } from "@/lib/actions";
import { revalidateUserCache } from "@/lib/cache";
import { success, failure, type ActionResult } from "@/lib/action-result";
import { isDateKey, storedDayRange } from "@/lib/local-date";
import {
  DAY_MODE_LABELS,
  isDayMode,
  previewModeChange,
  type DayMode,
  type ModePreview,
} from "@/lib/plan/modes";

function invalidate(userId: string) {
  revalidateUserCache(userId, "plan", "dashboard");
}

async function loadModeBlocks(userId: string, dateKey: string) {
  return prisma.planBlock.findMany({
    where: { userId, deletedAt: null, planDate: storedDayRange(dateKey) },
    select: {
      id: true,
      title: true,
      kind: true,
      status: true,
      startTime: true,
      endTime: true,
      flex: true,
      optional: true,
      originalStartTime: true,
      originalEndTime: true,
    },
    orderBy: { startTime: "asc" },
  });
}

export type ModePreviewResult =
  | { ok: true; preview: ModePreview; currentMode: DayMode }
  | { ok: false; error: string };

/** What switching the day would change, before anything is saved. */
export async function previewDayMode(
  dateKey: string,
  mode: string
): Promise<ModePreviewResult> {
  const userId = await getUserId();
  if (!isDateKey(dateKey) || !isDayMode(mode))
    return { ok: false, error: "Invalid day or mode." };
  const [blocks, state] = await Promise.all([
    loadModeBlocks(userId, dateKey),
    prisma.planDayState.findUnique({
      where: { userId_dateKey: { userId, dateKey } },
      select: { mode: true },
    }),
  ]);
  return {
    ok: true,
    preview: previewModeChange(blocks, mode),
    currentMode: isDayMode(state?.mode) ? state.mode : "normal",
  };
}

/** Applies a mode to one local date. The saved template is never changed. */
export async function applyDayMode(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const dateKey = str(formData.get("dateKey"));
  const mode = str(formData.get("mode"));
  if (!isDateKey(dateKey) || !isDayMode(mode))
    return failure("Invalid day or mode.");

  const selectedRaw = formData.getAll("selected").map(String);
  const selected =
    str(formData.get("hasSelection")) === "true"
      ? new Set(selectedRaw)
      : undefined;

  const blocks = await loadModeBlocks(userId, dateKey);
  const preview = previewModeChange(blocks, mode, selected);

  await prisma.$transaction([
    ...preview.changes.map(c =>
      // Guarded on status so a block completed meanwhile is left alone.
      prisma.planBlock.updateMany({
        where: { id: c.id, userId, status: "planned", deletedAt: null },
        data: {
          startTime: c.after.startTime,
          endTime: c.after.endTime,
          optional: c.after.optional,
          originalStartTime: c.after.originalStartTime,
          originalEndTime: c.after.originalEndTime,
        },
      })
    ),
    prisma.planDayState.upsert({
      where: { userId_dateKey: { userId, dateKey } },
      create: { userId, dateKey, mode },
      update: { mode },
    }),
  ]);
  invalidate(userId);
  return success(
    `${DAY_MODE_LABELS[mode]} mode · ${preview.changes.length} block${preview.changes.length === 1 ? "" : "s"} changed`
  );
}
