"use server";

import { prisma } from "@/lib/db";
import { getUserId, str } from "@/lib/actions";
import { addDays, startOfDay } from "@/lib/date";
import { failure, success, type ActionResult } from "@/lib/action-result";
import { MAX_RHYTHM_DAYS, parseSnoozeDays } from "@/lib/networking-forms";
import { plural } from "@/lib/networking-rhythm";
import { invalidateNetworking } from "./invalidate";

async function updateOwned(
  id: string,
  userId: string,
  data: {
    touchCadenceDays?: number | null;
    snoozedUntil?: Date | null;
    pinned?: boolean;
  }
): Promise<boolean> {
  const res = await prisma.contact.updateMany({
    where: { id, userId, deletedAt: null },
    data,
  });
  return res.count > 0;
}

/** `days`: "" = default rhythm, "0" = no rhythm, otherwise days. */
export async function setRhythm(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const raw = str(formData.get("days"));
  if (raw !== "" && !/^\d+$/.test(raw)) return failure("Invalid rhythm");
  const days = raw === "" ? null : Number(raw);
  if (days !== null && days > MAX_RHYTHM_DAYS) return failure("Invalid rhythm");
  if (!(await updateOwned(id, userId, { touchCadenceDays: days }))) {
    return failure("Person not found");
  }
  invalidateNetworking(userId, id);
  return success("Rhythm updated");
}

/** `days` = 0 clears the snooze. */
export async function snoozeContact(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const days = parseSnoozeDays(formData.get("days"));
  const snoozedUntil = days > 0 ? addDays(startOfDay(new Date()), days) : null;
  if (!(await updateOwned(id, userId, { snoozedUntil }))) {
    return failure("Person not found");
  }
  invalidateNetworking(userId, id);
  return success(days > 0 ? `Snoozed for ${plural(days, "day")}` : "Unsnoozed");
}

export async function setPinned(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const pinned = str(formData.get("pinned")) === "true";
  if (!(await updateOwned(id, userId, { pinned }))) {
    return failure("Person not found");
  }
  invalidateNetworking(userId, id);
  return success(pinned ? "Pinned" : "Unpinned");
}
