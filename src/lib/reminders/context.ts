import { prisma } from "@/lib/db";
import {
  hhmmToMinutes,
  isoWeekKey,
  localDateKey,
  localMinutes,
  safeZone,
  storedDayRange,
} from "@/lib/local-date";
import { moduleFilter, parseDisabledModules } from "@/lib/modules";
import { loadEffectivePlan, buildEffectivePlan } from "@/lib/plan/effective";
import { getHabitGrid } from "@/lib/queries/habits";
import type { MessageContext, ReminderPrivacy, ReminderSlot } from "./messages";

export type ReminderSettings = {
  morningTime: string;
  afternoonTime: string;
  nightTime: string;
  sundayReviewTime: string;
  privacy: ReminderPrivacy;
  quietWhenEmpty: boolean;
};

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  morningTime: "06:00",
  afternoonTime: "16:30",
  nightTime: "22:30",
  sundayReviewTime: "20:30",
  privacy: "private",
  quietWhenEmpty: true,
};

export function slotTime(s: ReminderSettings, slot: ReminderSlot): string {
  return {
    morning: s.morningTime,
    afternoon: s.afternoonTime,
    night: s.nightTime,
    sundayReview: s.sundayReviewTime,
  }[slot];
}

export async function getReminderSettings(
  userId: string
): Promise<ReminderSettings> {
  const row = await prisma.reminderConfig.findUnique({ where: { userId } });
  if (!row) return DEFAULT_REMINDER_SETTINGS;
  return {
    morningTime: row.morningTime,
    afternoonTime: row.afternoonTime,
    nightTime: row.nightTime,
    sundayReviewTime: row.sundayReviewTime,
    privacy: row.privacy === "titles" ? "titles" : "private",
    quietWhenEmpty: row.quietWhenEmpty,
  };
}

/** Public base URL for links in outbound messages (no trailing slash). */
export function appBaseUrl(): string {
  return (process.env.NEXTAUTH_URL ?? "").replace(/\/+$/, "");
}

/**
 * Everything a message needs, read fresh for one account at `now` (or at the
 * slot's time for a preview). Only this account's rows are ever read.
 */
export async function loadReminderContext(
  userId: string,
  slot: ReminderSlot,
  now: Date,
  settings: ReminderSettings,
  opts: { previewAtSlotTime?: boolean } = {}
): Promise<MessageContext> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { timezone: true, disabledModules: true },
  });
  const zone = safeZone(user.timezone);
  const modules = moduleFilter(parseDisabledModules(user.disabledModules));
  const dateKey = localDateKey(now, zone);
  const nowMinutes = opts.previewAtSlotTime
    ? (hhmmToMinutes(slotTime(settings, slot)) ?? localMinutes(now, zone))
    : localMinutes(now, zone);

  const [plan, workouts, review, habits] = await Promise.all([
    modules.has("plan")
      ? loadEffectivePlan(userId, dateKey)
      : buildEffectivePlan(dateKey, "normal", []),
    modules.has("exercise")
      ? prisma.workout.count({
          where: { userId, deletedAt: null, date: storedDayRange(dateKey) },
        })
      : 0,
    prisma.weeklyReview.findUnique({
      where: { userId_weekKey: { userId, weekKey: isoWeekKey(dateKey) } },
      select: { completedAt: true },
    }),
    modules.has("habits") && slot === "night"
      ? getHabitGrid(userId, dateKey, dateKey)
      : [],
  ]);

  // A block is superseded when the todo or follow-up it stood for is done or gone.
  const todoIds = plan.blocks
    .filter(b => b.linkType === "todo" && b.linkId)
    .map(b => b.linkId!);
  const followUpIds = plan.blocks
    .filter(b => b.linkType === "followup" && b.linkId)
    .map(b => b.linkId!);
  const [openTodos, openFollowUps] = await Promise.all([
    todoIds.length
      ? prisma.todo.findMany({
          where: {
            userId,
            id: { in: todoIds },
            deletedAt: null,
            status: "open",
          },
          select: { id: true },
        })
      : [],
    followUpIds.length
      ? prisma.followUp.findMany({
          where: { userId, id: { in: followUpIds }, done: false },
          select: { id: true },
        })
      : [],
  ]);
  const stillOpen = new Set([
    ...openTodos.map(t => t.id),
    ...openFollowUps.map(f => f.id),
  ]);
  const supersededIds = new Set(
    plan.blocks
      .filter(
        b =>
          (b.linkType === "todo" || b.linkType === "followup") &&
          b.linkId &&
          !stillOpen.has(b.linkId)
      )
      .map(b => b.id)
  );

  const base = appBaseUrl();
  return {
    slot,
    plan,
    nowMinutes,
    workoutLogged: workouts > 0,
    supersededIds,
    unloggedHabits: habits.filter(
      h => !h.source && h.days[dateKey] === "unlogged"
    ).length,
    reviewCompleted: Boolean(review?.completedAt) || !modules.has("review"),
    privacy: settings.privacy,
    quietWhenEmpty: settings.quietWhenEmpty,
    dayUrl: `${base}/dashboard/plan?day=${dateKey}`,
    reviewUrl: `${base}/dashboard/review`,
  };
}
