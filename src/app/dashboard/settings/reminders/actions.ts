"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getUserId, str } from "@/lib/actions";
import { success, failure, type ActionResult } from "@/lib/action-result";
import { hhmmToMinutes } from "@/lib/local-date";
import {
  parseDiscordWebhook,
  sendDiscordMessage,
} from "@/lib/reminders/discord";
import { openSecret, sealSecret } from "@/lib/reminders/secret-box";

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

/** Saves a Discord webhook (encrypted). Delivery stays off until enabled. */
export async function connectDiscord(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const parsed = parseDiscordWebhook(str(formData.get("webhook")));
  if (!parsed)
    return failure(
      "That isn't a Discord webhook URL (https://discord.com/api/webhooks/…)."
    );
  const data = {
    discordWebhookEnc: sealSecret(parsed.url),
    discordWebhookHint: parsed.hint,
  };
  await prisma.reminderConfig.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
  });
  revalidatePath("/dashboard/settings/reminders");
  return success("Discord channel connected. Send a test, then switch it on.");
}

async function configFor(userId: string) {
  return prisma.reminderConfig.findUnique({
    where: { userId },
    select: { discordWebhookEnc: true },
  });
}

export async function setDiscordEnabled(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const enabled = str(formData.get("enabled")) === "true";
  const cfg = await configFor(userId);
  if (enabled && !cfg?.discordWebhookEnc)
    return failure("Connect a Discord channel first.");
  await prisma.reminderConfig.updateMany({
    where: { userId },
    data: { discordEnabled: enabled, discordPausedAt: null },
  });
  revalidatePath("/dashboard/settings/reminders");
  return success(enabled ? "Discord reminders on" : "Discord reminders off");
}

export async function setDiscordPaused(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const paused = str(formData.get("paused")) === "true";
  await prisma.reminderConfig.updateMany({
    where: { userId },
    data: { discordPausedAt: paused ? new Date() : null },
  });
  revalidatePath("/dashboard/settings/reminders");
  return success(paused ? "Paused" : "Resumed");
}

/** Forgets the webhook and switches delivery off. */
export async function disconnectDiscord(): Promise<ActionResult> {
  const userId = await getUserId();
  await prisma.reminderConfig.updateMany({
    where: { userId },
    data: {
      discordEnabled: false,
      discordPausedAt: null,
      discordWebhookEnc: null,
      discordWebhookHint: null,
    },
  });
  revalidatePath("/dashboard/settings/reminders");
  return success("Discord disconnected");
}

/** Sends a fixed test line (no personal data) to the connected channel. */
export async function sendDiscordTest(): Promise<ActionResult> {
  const userId = await getUserId();
  const cfg = await configFor(userId);
  const url = cfg?.discordWebhookEnc ? openSecret(cfg.discordWebhookEnc) : null;
  if (!url) return failure("Connect a Discord channel first.");
  const res = await sendDiscordMessage(
    url,
    "Control: test mesajı. Hatırlatmalar bu kanala gelecek."
  );
  if (res.kind === "sent") return success("Test message sent");
  if (res.kind === "rate-limited")
    return failure("Discord is rate limiting; try again in a moment.");
  if (res.kind === "ambiguous")
    return failure("No answer from Discord in time; check the channel.");
  return failure(`Discord refused the message (${res.code}).`);
}
