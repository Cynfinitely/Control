import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  hhmmToMinutes,
  localDateKey,
  localMinutes,
  localWeekday,
  safeZone,
} from "@/lib/local-date";
import { ensureDayMaterialized } from "@/lib/plan/materialize";
import {
  getReminderSettings,
  loadReminderContext,
  slotTime,
  type ReminderSettings,
} from "./context";
import {
  buildReminderMessage,
  REMINDER_SLOTS,
  type ReminderSlot,
} from "./messages";
import { sendDiscordMessage, redact, type SendResult } from "./discord";
import { openSecret } from "./secret-box";
import { processReviewPrompts } from "./review-prompt";

/**
 * The 15-minute dispatcher (#19). For every account with Discord delivery on
 * and not paused, each slot whose local time has come (within a grace window,
 * DST-aware) is claimed once per local date by inserting a ReminderDelivery
 * row; the unique key makes concurrent workers and repeated runs safe. The
 * message is built from live data only after the claim, and ambiguous
 * outcomes (timeouts) are recorded, never blindly re-sent.
 */

/** How long after its time a slot may still go out (covers late cron runs). */
export const SLOT_WINDOW_MIN = 90;
/** A claim older than this with no outcome is treated as ambiguous. */
const STALE_CLAIM_MS = 10 * 60_000;
const MAX_ATTEMPTS = 3;
/** Wait in-run for a short 429 instead of deferring to the next tick. */
const MAX_INLINE_WAIT_MS = 5_000;

export type DispatchOptions = {
  now?: Date;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** Called with users whose day was auto-filled, so caches can be refreshed. */
  onMaterialized?: (userId: string) => void;
};

export type DispatchSummary = {
  materialized: number;
  reviewPrompts: number;
  sent: number;
  skipped: number;
  retry: number;
  failed: number;
  ambiguous: number;
};

/** Slots due for this user at `now`: local time reached, within the window. */
export function dueSlots(
  now: Date,
  zone: string,
  settings: ReminderSettings
): ReminderSlot[] {
  const minutes = localMinutes(now, zone);
  const sunday = localWeekday(now, zone) === 0;
  return REMINDER_SLOTS.filter(slot => {
    if (slot === "sundayReview" && !sunday) return false;
    const at = hhmmToMinutes(slotTime(settings, slot));
    return at !== null && minutes >= at && minutes < at + SLOT_WINDOW_MIN;
  });
}

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
  );
}

/**
 * Takes the claim for (user, date, slot). True only for the one caller that
 * should send now: a fresh claim, or a due retry it managed to flip.
 */
async function claim(
  userId: string,
  dateKey: string,
  slot: ReminderSlot,
  now: Date
): Promise<boolean> {
  try {
    await prisma.reminderDelivery.create({
      data: {
        userId,
        dateKey,
        slot,
        status: "claimed",
        attempts: 1,
        claimedAt: now,
      },
    });
    return true;
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
  }
  const row = await prisma.reminderDelivery.findUnique({
    where: { userId_dateKey_slot: { userId, dateKey, slot } },
  });
  if (!row) return false;
  if (
    row.status === "claimed" &&
    now.getTime() - row.claimedAt.getTime() > STALE_CLAIM_MS
  ) {
    // The worker that claimed it vanished: it may or may not have sent.
    await prisma.reminderDelivery.updateMany({
      where: {
        id: row.id,
        userId,
        status: "claimed",
        claimedAt: row.claimedAt,
      },
      data: { status: "ambiguous", lastError: "worker did not finish" },
    });
    return false;
  }
  if (row.status !== "retry" || (row.nextAttemptAt && row.nextAttemptAt > now))
    return false;
  const res = await prisma.reminderDelivery.updateMany({
    where: { id: row.id, userId, status: "retry", attempts: row.attempts },
    data: { status: "claimed", attempts: row.attempts + 1, claimedAt: now },
  });
  return res.count === 1;
}

async function record(
  userId: string,
  dateKey: string,
  slot: ReminderSlot,
  data: Prisma.ReminderDeliveryUpdateManyMutationInput
) {
  await prisma.reminderDelivery.updateMany({
    where: { userId, dateKey, slot },
    data,
  });
}

async function sendWithBackoff(
  url: string,
  text: string,
  opts: DispatchOptions
): Promise<SendResult> {
  let result = await sendDiscordMessage(url, text, {
    fetchImpl: opts.fetchImpl,
  });
  if (
    result.kind === "rate-limited" &&
    result.retryAfterMs <= MAX_INLINE_WAIT_MS
  ) {
    await (opts.sleep ?? (ms => new Promise(r => setTimeout(r, ms))))(
      result.retryAfterMs
    );
    result = await sendDiscordMessage(url, text, { fetchImpl: opts.fetchImpl });
  }
  return result;
}

/** Sends (or records why not) one claimed slot. */
async function deliver(
  userId: string,
  dateKey: string,
  slot: ReminderSlot,
  webhook: string,
  settings: ReminderSettings,
  now: Date,
  opts: DispatchOptions,
  summary: DispatchSummary
) {
  let message: ReturnType<typeof buildReminderMessage>;
  try {
    message = buildReminderMessage(
      await loadReminderContext(userId, slot, now, settings)
    );
  } catch {
    // Nothing was sent yet, so a later tick may safely try again.
    summary.retry++;
    await record(userId, dateKey, slot, {
      status: "retry",
      lastError: "could not build message",
      nextAttemptAt: new Date(now.getTime() + 2 * 60_000),
    });
    return;
  }
  if (message.kind === "quiet") {
    summary.skipped++;
    await record(userId, dateKey, slot, {
      status: "skipped",
      lastError: message.reason,
    });
    return;
  }

  const result = await sendWithBackoff(webhook, message.text, opts);
  const attempts =
    (
      await prisma.reminderDelivery.findUnique({
        where: { userId_dateKey_slot: { userId, dateKey, slot } },
        select: { attempts: true },
      })
    )?.attempts ?? 1;

  switch (result.kind) {
    case "sent":
      summary.sent++;
      await record(userId, dateKey, slot, {
        status: "sent",
        sentAt: new Date(),
        lastError: null,
      });
      return;
    case "rate-limited":
    case "transient": {
      const code = result.kind === "rate-limited" ? "HTTP 429" : result.code;
      if (attempts >= MAX_ATTEMPTS) {
        summary.failed++;
        await record(userId, dateKey, slot, {
          status: "failed",
          lastError: code,
        });
        return;
      }
      const delay =
        result.kind === "rate-limited"
          ? result.retryAfterMs
          : 2 ** attempts * 60_000;
      summary.retry++;
      await record(userId, dateKey, slot, {
        status: "retry",
        lastError: code,
        nextAttemptAt: new Date(now.getTime() + delay),
      });
      return;
    }
    case "permanent":
      summary.failed++;
      await record(userId, dateKey, slot, {
        status: "failed",
        lastError: result.code,
      });
      return;
    case "ambiguous":
      summary.ambiguous++;
      await record(userId, dateKey, slot, {
        status: "ambiguous",
        lastError: result.code,
      });
  }
}

export async function dispatchDue(
  opts: DispatchOptions = {}
): Promise<DispatchSummary> {
  const now = opts.now ?? new Date();
  const summary: DispatchSummary = {
    materialized: 0,
    reviewPrompts: 0,
    sent: 0,
    skipped: 0,
    retry: 0,
    failed: 0,
    ambiguous: 0,
  };

  // 1. Fill today's plan from the weekly schedule before any reminder reads it.
  const autoUsers = await prisma.user.findMany({
    where: { planAutoApply: true },
    select: { id: true, timezone: true },
  });
  for (const u of autoUsers) {
    const res = await ensureDayMaterialized(
      u.id,
      localDateKey(now, safeZone(u.timezone))
    );
    if (res.status === "created") {
      summary.materialized++;
      opts.onMaterialized?.(u.id);
    }
  }

  // 2. In-app Sunday review prompts (#18).
  summary.reviewPrompts = (await processReviewPrompts(now)).created;

  // 3. Discord deliveries.
  const configs = await prisma.reminderConfig.findMany({
    where: {
      discordEnabled: true,
      discordPausedAt: null,
      discordWebhookEnc: { not: null },
    },
    select: {
      userId: true,
      discordWebhookEnc: true,
      user: { select: { timezone: true } },
    },
  });

  for (const cfg of configs) {
    const userId = cfg.userId;
    try {
      const zone = safeZone(cfg.user.timezone);
      const settings = await getReminderSettings(userId);
      const slots = dueSlots(now, zone, settings);
      if (slots.length === 0) continue;
      const webhook = openSecret(cfg.discordWebhookEnc!);
      const dateKey = localDateKey(now, zone);
      for (const slot of slots) {
        if (!(await claim(userId, dateKey, slot, now))) continue;
        if (!webhook) {
          summary.failed++;
          await record(userId, dateKey, slot, {
            status: "failed",
            lastError: "webhook unreadable; reconnect it",
          });
          continue;
        }
        await deliver(
          userId,
          dateKey,
          slot,
          webhook,
          settings,
          now,
          opts,
          summary
        );
      }
    } catch (err) {
      // Never let one account stop the others; never log URLs or bodies.
      console.error(
        "Reminder dispatch failed for one account:",
        redact(err instanceof Error ? err.message : String(err))
      );
    }
  }
  return summary;
}
