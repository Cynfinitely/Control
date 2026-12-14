"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getUserId, str } from "@/lib/actions";
import {
  failure,
  success,
  wrapFormAction,
  type ActionResult,
} from "@/lib/action-result";
import { parseContactForm, parseLogForm } from "@/lib/networking-forms";
import { invalidateNetworking } from "./invalidate";

/** createContact also returns the new contact so the UI can offer "Log". */
export type CreateContactResult = ActionResult & {
  contactId?: string;
  name?: string;
};

export async function createContact(
  formData: FormData
): Promise<CreateContactResult> {
  const userId = await getUserId();
  const parsed = parseContactForm(formData);
  if (!parsed.ok) return failure(parsed.error);
  const created = await prisma.contact.create({
    data: { userId, ...parsed.data },
  });
  invalidateNetworking(userId);
  // No message: the form shows its own toast with a "Log" action.
  return { ok: true, contactId: created.id, name: created.name };
}

export async function updateContact(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const parsed = parseContactForm(formData);
  if (!parsed.ok) return failure(parsed.error);
  const res = await prisma.contact.updateMany({
    where: { id, userId, deletedAt: null },
    data: parsed.data,
  });
  if (res.count === 0) return failure("Person not found");
  invalidateNetworking(userId, id);
  return success("Saved");
}

export async function deleteContact(formData: FormData) {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  await prisma.contact.updateMany({
    where: { id, userId },
    data: { deletedAt: new Date() },
  });
  invalidateNetworking(userId);
  redirect("/dashboard/networking?tab=people");
}

async function logTouch(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const parsed = parseLogForm(formData);
  if (!parsed.ok) return failure(parsed.error);
  const input = parsed.data;
  if (!input.contactId && !input.name) return failure("Pick a person");
  if (input.followUpDate && !input.followUpNote) {
    return failure("Say what to follow up on");
  }

  const contactId = await prisma.$transaction(async tx => {
    let id = input.contactId;
    if (!id) {
      const created = await tx.contact.create({
        data: { userId, name: input.name, relationship: input.relationship },
      });
      id = created.id;
    } else {
      // Logging ends any snooze: you're back in touch.
      const owned = await tx.contact.updateMany({
        where: { id, userId, deletedAt: null },
        data: { snoozedUntil: null },
      });
      if (owned.count === 0) return null;
    }

    const interaction = await tx.interaction.create({
      data: {
        userId,
        contactId: id,
        type: input.type,
        summary: input.summary,
        topics: input.topics,
        date: input.date ?? new Date(),
      },
    });
    if (input.followUpNote) {
      await tx.followUp.create({
        data: {
          userId,
          contactId: id,
          interactionId: interaction.id,
          note: input.followUpNote,
          dueDate: input.followUpDate,
        },
      });
    }
    return id;
  });

  if (!contactId) return failure("Person not found");
  invalidateNetworking(userId, contactId);
  return success(input.followUpNote ? "Logged · follow-up set" : "Logged");
}

export const logTouchForm = wrapFormAction(logTouch, "Logged");

async function updateInteraction(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const parsed = parseLogForm(formData);
  if (!parsed.ok) return failure(parsed.error);
  const input = parsed.data;
  const res = await prisma.interaction.updateMany({
    where: { id, userId, contactId: input.contactId },
    data: {
      type: input.type,
      summary: input.summary,
      topics: input.topics,
      ...(input.date ? { date: input.date } : {}),
    },
  });
  if (res.count === 0) return failure("Log not found");
  invalidateNetworking(userId, input.contactId);
  return success("Log updated");
}

export const updateInteractionForm = wrapFormAction(
  updateInteraction,
  "Log updated"
);

export async function deleteInteraction(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const contactId = str(formData.get("contactId"));
  const res = await prisma.interaction.deleteMany({
    where: { id, userId, contactId },
  });
  if (res.count === 0) return failure("Log not found");
  invalidateNetworking(userId, contactId);
  return success("Log deleted");
}
