import type { MobileDevice } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  localDateKey,
  localMinutes,
  safeZone,
  storedDayRange,
} from "@/lib/local-date";
import { formatMinutesToTime } from "@/lib/plan/time";
import { parseDisabledModules } from "@/lib/modules";
import { dueSlots } from "@/lib/reminders/dispatch";
import {
  getReminderSettings,
  loadReminderContext,
} from "@/lib/reminders/context";
import { buildReminderMessage } from "@/lib/reminders/messages";
import { openSecret } from "@/lib/reminders/secret-box";
import { preferences, quiet, type Topic } from "./prefs";
import { ping } from "./push";
async function deliver(
  device: MobileDevice,
  dateKey: string,
  occurrence: string,
  topics: Topic[],
  now: Date
) {
  const { userId, id } = device;
  const prefix = "push:" + id + ":" + occurrence + ":";
  const existing = await prisma.reminderDelivery.findFirst({
    where: { userId, dateKey, slot: { startsWith: prefix } },
  });
  if (existing && existing.status !== "retry") return 0;
  const slot = prefix + topics.join(",");
  if (existing) {
    if (
      existing.attempts >= 3 ||
      (existing.nextAttemptAt && existing.nextAttemptAt > now)
    )
      return 0;
    const updated = await prisma.reminderDelivery.updateMany({
      where: {
        userId,
        id: existing.id,
        status: "retry",
        attempts: existing.attempts,
      },
      data: {
        slot,
        claimedAt: now,
        status: "claimed",
        attempts: { increment: 1 },
      },
    });
    if (!updated.count) return 0;
  } else {
    try {
      await prisma.reminderDelivery.create({
        data: {
          userId,
          dateKey,
          slot,
          claimedAt: now,
          status: "claimed",
          attempts: 1,
        },
      });
    } catch (e) {
      if (e instanceof Error && "code" in e && e.code === "P2002") return 0;
      throw e;
    }
  }
  const endpoint = openSecret(device.endpointEnc);
  const code = endpoint ? await ping(endpoint).catch(() => 0) : 410;
  const sent = code >= 200 && code < 300;
  const retry = (code === 429 || code >= 500) && (existing?.attempts ?? 0) < 2;
  await prisma.reminderDelivery.updateMany({
    where: { userId, dateKey, slot },
    data: {
      status: sent ? "sent" : retry ? "retry" : code ? "failed" : "ambiguous",
      sentAt: sent ? now : null,
      nextAttemptAt: retry ? new Date(now.getTime() + 600000) : null,
    },
  });
  if (code === 404 || code === 410)
    await prisma.mobileDevice.deleteMany({ where: { id, userId } });
  return Number(sent);
}
export async function pushDue(now = new Date()) {
  const accounts = await prisma.user.findMany({
    where: { devices: { some: {} } },
    select: { timezone: true, disabledModules: true, devices: true },
  });
  const devices = accounts.flatMap(({ devices, ...user }) =>
    devices.map(device => ({ ...device, user }))
  );
  let sent = 0,
    failed = 0;
  for (const d of devices) {
    try {
      const zone = safeZone(d.user.timezone),
        minutes = localMinutes(now, zone),
        day = localDateKey(now, zone);
      const prefs = preferences.parse(JSON.parse(d.preferences)),
        disabled = parseDisabledModules(d.user.disabledModules);
      if (quiet(prefs, formatMinutesToTime(minutes))) continue;
      const wants = (t: Topic) =>
        prefs.topics.includes(t) && !disabled.includes(t);
      const userId = d.userId,
        settings = await getReminderSettings(userId);
      const range = storedDayRange(day);
      const slots = dueSlots(now, zone, settings);
      const ctx = await loadReminderContext(userId, "night", now, settings);
      const upcoming = ctx.plan.blocks.filter(
        b =>
          b.open &&
          !ctx.supersededIds.has(b.id) &&
          b.startMinutes <= minutes &&
          minutes - b.startMinutes < 60
      );
      for (const b of upcoming) {
        const topic =
          b.kind === "prayer"
            ? "religious"
            : b.kind === "workout"
              ? "exercise"
              : null;
        if (
          !topic ||
          !wants(topic) ||
          (topic === "exercise" && ctx.workoutLogged)
        )
          continue;
        if (topic === "religious") {
          const prayers = await prisma.prayerLog.findMany({
            where: { userId, date: range },
          });
          if (
            prayers.some(
              p =>
                p.prayer === b.linkId ||
                b.title.toLowerCase().includes(p.prayer)
            )
          )
            continue;
        }
        sent += await deliver(d, day, b.id, [topic], now);
      }
      for (const slot of slots) {
        const topics: Topic[] = [];
        const context =
          slot === "night"
            ? ctx
            : await loadReminderContext(userId, slot, now, settings);
        const category = slot === "sundayReview" ? "review" : "plan";
        if (wants(category) && buildReminderMessage(context).kind === "send")
          topics.push(category);
        if (slot === "night" && wants("habits") && ctx.unloggedHabits)
          topics.push("habits");
        if (
          slot === "afternoon" &&
          wants("todos") &&
          (await prisma.todo.count({
            where: {
              userId,
              deletedAt: null,
              inBacklog: false,
              status: "open",
              dayDate: range,
            },
          }))
        )
          topics.push("todos");
        if (
          slot === "morning" &&
          wants("goals") &&
          (await prisma.goal.count({
            where: {
              userId,
              deletedAt: null,
              status: "active",
              targetDate: range,
            },
          }))
        )
          topics.push("goals");
        if (
          slot === "morning" &&
          wants("networking") &&
          (await prisma.followUp.count({
            where: { userId, done: false, dueDate: { lt: range.lt } },
          }))
        )
          topics.push("networking");
        if (topics.length) sent += await deliver(d, day, slot, topics, now);
      }
    } catch {
      failed++;
    }
  }
  return { sent, failed };
}
