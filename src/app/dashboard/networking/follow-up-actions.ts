"use server";

import { prisma } from "@/lib/db";
import { getUserId, str } from "@/lib/actions";
import { failure, success, type ActionResult } from "@/lib/action-result";
import { parseFollowUpForm } from "@/lib/networking-forms";
import { invalidateNetworking } from "./invalidate";

export async function createFollowUp(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const parsed = parseFollowUpForm(formData);
  if (!parsed.ok) return failure(parsed.error);
  const { contactId, note, dueDate } = parsed.data;
  const owns = await prisma.contact.findFirst({
    where: { id: contactId, userId, deletedAt: null },
    select: { id: true },
  });
  if (!owns) return failure("Person not found");
  await prisma.followUp.create({
    data: { userId, contactId, note, dueDate },
  });
  invalidateNetworking(userId, contactId);
  return success("Follow-up added");
}

/** `done` = "true" marks it done; anything else reopens it. */
export async function setFollowUpDone(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const done = str(formData.get("done")) === "true";
  const followUp = await prisma.followUp.findFirst({
    where: { id, userId },
    select: { contactId: true },
  });
  if (!followUp) return failure("Follow-up not found");
  await prisma.followUp.updateMany({
    where: { id, userId },
    data: { done, completedAt: done ? new Date() : null },
  });
  invalidateNetworking(userId, followUp.contactId);
  return success(done ? "Follow-up done" : "Follow-up reopened");
}

export async function updateFollowUp(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const parsed = parseFollowUpForm(formData);
  if (!parsed.ok) return failure(parsed.error);
  const { contactId, note, dueDate } = parsed.data;
  const res = await prisma.followUp.updateMany({
    where: { id, userId, contactId },
    data: { note, dueDate },
  });
  if (res.count === 0) return failure("Follow-up not found");
  invalidateNetworking(userId, contactId);
  return success("Follow-up updated");
}

export async function deleteFollowUp(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const contactId = str(formData.get("contactId"));
  const res = await prisma.followUp.deleteMany({
    where: { id, userId, contactId },
  });
  if (res.count === 0) return failure("Follow-up not found");
  invalidateNetworking(userId, contactId);
  return success("Follow-up deleted");
}
