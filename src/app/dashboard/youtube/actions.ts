"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { getUserId, str } from "@/lib/actions";
import { revalidateUserCache } from "@/lib/cache";
import { success, failure, type ActionResult } from "@/lib/action-result";
import { isDateKey, planDateFromKey, storedDayRange } from "@/lib/local-date";
import { isValidTimeRange } from "@/lib/plan/time";
import { findOverlappingBlock } from "@/lib/plan/overlap";
import { PRODUCTION_KINDS, VIDEO_FORMATS, VIDEO_STAGES } from "@/lib/youtube";
import { getUserTodayKey } from "@/lib/user-zone";

function invalidate(userId: string) {
  revalidateUserCache(userId, "youtube", "plan", "dashboard");
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform(v => (v === "" ? null : v));

const videoSchema = z
  .object({
    title: z.string().trim().min(1, "Give the video a title.").max(150),
    series: optionalText(80),
    format: z.enum(VIDEO_FORMATS),
    stage: z.enum(VIDEO_STAGES),
    url: optionalText(300).refine(
      v => v === null || /^https?:\/\//i.test(v),
      "The link must start with http:// or https://."
    ),
    publishedDate: z
      .string()
      .transform(v => (v === "" ? null : v))
      .refine(v => v === null || isDateKey(v), "Pick a valid date."),
  })
  .transform(v => ({
    ...v,
    // A published video always has a date; others never keep one.
    publishedDate: v.stage === "published" ? v.publishedDate : null,
  }));

function readVideo(formData: FormData) {
  return videoSchema.safeParse({
    title: str(formData.get("title")),
    series: str(formData.get("series")),
    format: str(formData.get("format")) || "long",
    stage: str(formData.get("stage")) || "idea",
    url: str(formData.get("url")),
    publishedDate: str(formData.get("publishedDate")),
  });
}

export async function createVideo(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const parsed = readVideo(formData);
  if (!parsed.success) return failure(parsed.error.issues[0].message);
  const data = parsed.data;
  if (data.stage === "published" && !data.publishedDate)
    data.publishedDate = await getUserTodayKey(userId);
  await prisma.video.create({ data: { userId, ...data } });
  invalidate(userId);
  return success("Video added");
}

export async function updateVideo(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const parsed = readVideo(formData);
  if (!parsed.success) return failure(parsed.error.issues[0].message);
  const data = parsed.data;
  if (data.stage === "published" && !data.publishedDate)
    data.publishedDate = await getUserTodayKey(userId);
  const res = await prisma.video.updateMany({
    where: { id, userId },
    data,
  });
  if (res.count === 0) return failure("Video not found.");
  invalidate(userId);
  return success("Video updated");
}

export async function deleteVideo(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const res = await prisma.video.deleteMany({
    where: { id: str(formData.get("id")), userId },
  });
  if (res.count === 0) return failure("Video not found.");
  invalidate(userId);
  return success("Video deleted · logged time kept");
}

const logSchema = z.object({
  kind: z.enum(PRODUCTION_KINDS),
  minutes: z.coerce
    .number()
    .int("Minutes must be a whole number.")
    .min(1, "Log at least 1 minute.")
    .max(24 * 60),
  dateKey: z.string().refine(isDateKey, "Pick a date."),
});

/** Logs actual production time, optionally for a video and a plan block. */
export async function logProduction(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const parsed = logSchema.safeParse({
    kind: str(formData.get("kind")),
    minutes: str(formData.get("minutes")),
    dateKey: str(formData.get("dateKey")) || (await getUserTodayKey(userId)),
  });
  if (!parsed.success) return failure(parsed.error.issues[0].message);

  const videoId = str(formData.get("videoId")) || null;
  if (videoId) {
    const video = await prisma.video.findFirst({
      where: { id: videoId, userId },
      select: { id: true },
    });
    if (!video) return failure("Video not found.");
  }
  const planBlockId = str(formData.get("planBlockId")) || null;
  if (planBlockId) {
    const block = await prisma.planBlock.findFirst({
      where: { id: planBlockId, userId, deletedAt: null },
      select: { id: true },
    });
    if (!block) return failure("Plan block not found.");
  }

  await prisma.productionLog.create({
    data: {
      userId,
      videoId,
      planBlockId,
      ...parsed.data,
      note: str(formData.get("note")).slice(0, 200) || null,
    },
  });
  invalidate(userId);
  return success(`${parsed.data.minutes} min logged`);
}

export async function deleteProductionLog(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const res = await prisma.productionLog.deleteMany({
    where: { id: str(formData.get("id")), userId },
  });
  if (res.count === 0) return failure("Entry not found.");
  invalidate(userId);
  return success("Entry deleted");
}

const snapshotSchema = z.object({
  dateKey: z.string().refine(isDateKey, "Pick the measurement date."),
  subscribers: z.coerce.number().int().min(0, "Subscribers can't be negative."),
  watchHours: z
    .string()
    .transform(v => (v.trim() === "" ? null : Number(v.replace(",", "."))))
    .refine(
      v => v === null || (Number.isFinite(v) && v >= 0),
      "Invalid watch hours."
    ),
  windowDays: z
    .string()
    .transform(v => (v.trim() === "" ? null : Number(v)))
    .refine(
      v => v === null || (Number.isInteger(v) && v > 0 && v <= 3660),
      "Invalid window."
    ),
});

/** One snapshot per date; entering the same date again replaces it. */
export async function saveSnapshot(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const parsed = snapshotSchema.safeParse({
    dateKey: str(formData.get("dateKey")),
    subscribers: str(formData.get("subscribers")),
    watchHours: str(formData.get("watchHours")),
    windowDays: str(formData.get("windowDays")),
  });
  if (!parsed.success) return failure(parsed.error.issues[0].message);
  const v = parsed.data;
  if (v.watchHours !== null && v.windowDays === null)
    return failure("Say which window the watch hours cover (e.g. 28 days).");
  await prisma.channelSnapshot.upsert({
    where: { userId_dateKey: { userId, dateKey: v.dateKey } },
    create: { userId, ...v },
    update: {
      subscribers: v.subscribers,
      watchHours: v.watchHours,
      windowDays: v.windowDays,
    },
  });
  invalidate(userId);
  return success("Snapshot saved");
}

export async function deleteSnapshot(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const res = await prisma.channelSnapshot.deleteMany({
    where: { id: str(formData.get("id")), userId },
  });
  if (res.count === 0) return failure("Snapshot not found.");
  invalidate(userId);
  return success("Snapshot deleted");
}

export async function setSubscriberGoal(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const raw = str(formData.get("goal"));
  const goal = raw === "" ? null : Number(raw);
  if (goal !== null && (!Number.isInteger(goal) || goal <= 0))
    return failure("The goal must be a positive whole number.");
  await prisma.user.update({
    where: { id: userId },
    data: { subscriberGoal: goal },
  });
  invalidate(userId);
  return success(goal ? "Goal saved" : "Goal removed");
}

/** Schedules a content block for a video on the daily plan. */
export async function planVideoBlock(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const videoId = str(formData.get("videoId"));
  const dateKey = str(formData.get("dateKey"));
  const startTime = str(formData.get("startTime"));
  const endTime = str(formData.get("endTime"));
  const kind = str(formData.get("kind")) || "recording";
  if (!isDateKey(dateKey)) return failure("Pick a date.");
  if (!isValidTimeRange(startTime, endTime))
    return failure("End time must be after the start time.");

  const video = await prisma.video.findFirst({
    where: { id: videoId, userId },
    select: { id: true, title: true },
  });
  if (!video) return failure("Video not found.");

  const existing = await prisma.planBlock.findMany({
    where: { userId, deletedAt: null, planDate: storedDayRange(dateKey) },
    select: { id: true, title: true, startTime: true, endTime: true },
  });
  const clash = findOverlappingBlock(existing, { startTime, endTime });
  if (clash) {
    const hit = existing.find(b => b.id === clash.id)!;
    return failure(
      `That time overlaps “${hit.title}” (${hit.startTime}–${hit.endTime}).`
    );
  }

  await prisma.planBlock.create({
    data: {
      userId,
      planDate: planDateFromKey(dateKey),
      title: `${kind === "editing" ? "Edit" : kind === "community" ? "Community" : "Record"}: ${video.title}`,
      startTime,
      endTime,
      kind: "content",
      linkType: "video",
      linkId: video.id,
    },
  });
  invalidate(userId);
  return success("Block added to the plan");
}
