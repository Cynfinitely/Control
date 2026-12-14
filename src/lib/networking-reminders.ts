import { DateTime } from "luxon";
import { nextBirthday } from "@/lib/networking-rhythm";

export type ReminderContact = {
  id: string;
  name: string;
  birthday: Date | null;
};

export type ReminderFollowUp = {
  id: string;
  contactId: string;
  contactName: string;
  note: string;
  dueDate: Date | null;
};

export type NetworkingNotification = {
  title: string;
  body: string;
  dueAt: Date;
  sourceType: "followup" | "birthday";
  sourceId: string;
  dedupeKey: string;
  href: string;
};

/** Birthday notices go out the day before and on the day. */
export const BIRTHDAY_NOTICE_DAYS = [1, 0] as const;

function personHref(contactId: string) {
  return `/dashboard/networking/${contactId}`;
}

/**
 * Notifications that should exist right now. Safe to call repeatedly: the
 * dedupe keys make the insert idempotent.
 */
export function computeNetworkingNotifications({
  contacts,
  followUps,
  now,
  zone,
}: {
  contacts: ReminderContact[];
  followUps: ReminderFollowUp[];
  now: Date;
  zone?: string | null;
}): NetworkingNotification[] {
  const local = DateTime.fromJSDate(now, zone ? { zone } : {});
  const endOfToday = (local.isValid ? local : DateTime.fromJSDate(now))
    .endOf("day")
    .toJSDate();
  const out: NetworkingNotification[] = [];

  for (const f of followUps) {
    // Undated follow-ups are "whenever": they live on the Today list only.
    if (!f.dueDate || f.dueDate > endOfToday) continue;
    out.push({
      title: `Follow up with ${f.contactName}`,
      body: f.note,
      dueAt: f.dueDate < now ? f.dueDate : now,
      sourceType: "followup",
      sourceId: f.id,
      dedupeKey: `followup:${f.id}`,
      href: personHref(f.contactId),
    });
  }

  for (const c of contacts) {
    const info = nextBirthday(c.birthday, now, zone ?? undefined);
    if (!info) continue;
    if (!(BIRTHDAY_NOTICE_DAYS as readonly number[]).includes(info.daysUntil)) {
      continue;
    }
    const when = info.daysUntil === 0 ? "today" : "tomorrow";
    out.push({
      title: `${c.name}'s birthday is ${when}`,
      body: info.turning
        ? `They turn ${info.turning}. A quick message goes a long way.`
        : "A quick message goes a long way.",
      dueAt: now,
      sourceType: "birthday",
      sourceId: c.id,
      dedupeKey: `birthday:${c.id}:${info.dateKey}:${info.daysUntil}`,
      href: personHref(c.id),
    });
  }

  return out;
}
