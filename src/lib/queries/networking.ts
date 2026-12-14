import { prisma } from "@/lib/db";
import { cacheTag, cachedQuery } from "@/lib/cache";
import { coerceDate } from "@/lib/date";
import {
  parseTopics,
  previousRange,
  type InsightContact,
  type InsightInteraction,
} from "@/lib/networking";
import {
  STATUS_ORDER,
  contactStatus,
  needsAttention,
  type ContactStatus,
} from "@/lib/networking-rhythm";
import { conversationStarter } from "@/lib/networking-person";

export type ComposerContact = {
  id: string;
  name: string;
  relationship: string | null;
};

export type ActivityItem = {
  id: string;
  type: string;
  topics: string | null;
  summary: string | null;
  date: Date;
  contactId: string;
  contactName: string;
};

export type PersonRow = {
  id: string;
  name: string;
  relationship: string | null;
  org: string | null;
  role: string | null;
  tags: string | null;
  notes: string | null;
  howWeMet: string | null;
  phone: string | null;
  email: string | null;
  birthday: Date | null;
  pinned: boolean;
  snoozedUntil: Date | null;
  touchCadenceDays: number | null;
  lastTouch: Date | null;
  lastTouchType: string | null;
  lastCall: Date | null;
  /** Latest note or topics, as a conversation starter. */
  lastNote: string | null;
  touchCount: number;
  status: ContactStatus;
  overdue: boolean;
};

export function networkingTags(userId: string) {
  return [cacheTag("networking", userId), cacheTag("dashboard", userId)];
}

function reviveActivity(row: {
  id: string;
  type: string;
  topics: string | null;
  summary: string | null;
  date: Date | string;
  contactId: string;
  contact: { name: string };
}): ActivityItem {
  return {
    id: row.id,
    type: row.type,
    topics: row.topics,
    summary: row.summary,
    date: coerceDate(row.date),
    contactId: row.contactId,
    contactName: row.contact.name,
  };
}

export async function getComposerContacts(
  userId: string
): Promise<ComposerContact[]> {
  const rows = await cachedQuery(
    ["networking-composer-contacts", userId],
    networkingTags(userId),
    () =>
      prisma.contact.findMany({
        where: { userId, deletedAt: null },
        orderBy: { name: "asc" },
        select: { id: true, name: true, relationship: true },
      })
  );
  return rows;
}

export async function getSuggestedTopics(userId: string): Promise<string[]> {
  const rows = await cachedQuery(
    ["networking-topics", userId],
    networkingTags(userId),
    () =>
      prisma.interaction.findMany({
        where: { userId, topics: { not: null } },
        select: { topics: true },
        take: 200,
        orderBy: { date: "desc" },
      })
  );
  const seen = new Set<string>();
  const topics: string[] = [];
  for (const row of rows) {
    for (const topic of parseTopics(row.topics)) {
      const key = topic.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      topics.push(topic);
    }
  }
  return topics.sort((a, b) => a.localeCompare(b));
}

export async function getRecentActivity(
  userId: string,
  take = 40
): Promise<ActivityItem[]> {
  const rows = await cachedQuery(
    ["networking-activity", userId, String(take)],
    networkingTags(userId),
    () =>
      prisma.interaction.findMany({
        where: { userId, contact: { deletedAt: null } },
        orderBy: { date: "desc" },
        take,
        select: {
          id: true,
          type: true,
          topics: true,
          summary: true,
          date: true,
          contactId: true,
          contact: { select: { name: true } },
        },
      })
  );
  return rows.map(reviveActivity);
}

export async function getPeopleRows(
  userId: string,
  now = new Date()
): Promise<PersonRow[]> {
  const rows = await cachedQuery(
    ["networking-people", userId],
    networkingTags(userId),
    () =>
      prisma.contact.findMany({
        where: { userId, deletedAt: null },
        orderBy: { name: "asc" },
        include: {
          interactions: {
            orderBy: { date: "desc" },
            take: 10,
            select: { date: true, type: true, summary: true, topics: true },
          },
          _count: { select: { interactions: true } },
        },
      })
  );

  const people: PersonRow[] = rows.map(c => {
    const last = c.interactions[0];
    const lastCall = c.interactions.find(i => i.type === "call");
    const lastTouch = last ? coerceDate(last.date) : null;
    const snoozedUntil = c.snoozedUntil ? coerceDate(c.snoozedUntil) : null;
    const withWords = c.interactions.find(i => i.summary || i.topics);
    const status = contactStatus(
      { lastTouch, touchCadenceDays: c.touchCadenceDays, snoozedUntil },
      now
    );
    return {
      id: c.id,
      name: c.name,
      relationship: c.relationship,
      org: c.org,
      role: c.role,
      tags: c.tags,
      notes: c.notes,
      howWeMet: c.howWeMet,
      phone: c.phone,
      email: c.email,
      birthday: c.birthday ? coerceDate(c.birthday) : null,
      pinned: c.pinned,
      snoozedUntil,
      touchCadenceDays: c.touchCadenceDays,
      lastTouch,
      lastTouchType: last?.type ?? null,
      lastCall: lastCall ? coerceDate(lastCall.date) : null,
      lastNote: withWords
        ? conversationStarter(withWords.summary, withWords.topics)
        : null,
      touchCount: c._count.interactions,
      status,
      overdue: needsAttention(status),
    };
  });

  const rank = (s: ContactStatus) => STATUS_ORDER.indexOf(s);
  people.sort((a, b) => {
    if (a.status !== b.status) return rank(a.status) - rank(b.status);
    if (a.lastTouch && b.lastTouch) {
      // Within "drifting", the longest silence first; elsewhere most recent.
      const delta = a.lastTouch.getTime() - b.lastTouch.getTime();
      if (delta !== 0) return a.status === "drifting" ? delta : -delta;
    } else if (a.lastTouch || b.lastTouch) {
      return a.lastTouch ? 1 : -1;
    }
    return a.name.localeCompare(b.name);
  });

  return people;
}

export async function getOverduePeople(
  userId: string,
  now = new Date(),
  take?: number
): Promise<PersonRow[]> {
  const people = await getPeopleRows(userId, now);
  const overdue = people.filter(p => p.overdue);
  return take ? overdue.slice(0, take) : overdue;
}

/** Contacts plus interactions for `range` and the period before it. */
export async function getInsightsSource(
  userId: string,
  range: { from: Date; to: Date }
): Promise<{ contacts: InsightContact[]; interactions: InsightInteraction[] }> {
  const from = previousRange(range).from;
  const [contactRows, interactionRows] = await Promise.all([
    cachedQuery(
      ["networking-insight-contacts", userId],
      networkingTags(userId),
      () =>
        prisma.contact.findMany({
          where: { userId, deletedAt: null },
          select: {
            id: true,
            name: true,
            relationship: true,
            touchCadenceDays: true,
            snoozedUntil: true,
            interactions: {
              orderBy: { date: "desc" },
              take: 1,
              select: { date: true },
            },
          },
        })
    ),
    cachedQuery(
      [
        "networking-insight-interactions",
        userId,
        from.toISOString(),
        range.to.toISOString(),
      ],
      networkingTags(userId),
      () =>
        prisma.interaction.findMany({
          where: {
            userId,
            date: { gte: from, lte: range.to },
            contact: { deletedAt: null },
          },
          select: {
            id: true,
            contactId: true,
            type: true,
            topics: true,
            summary: true,
            date: true,
          },
        })
    ),
  ]);

  return {
    contacts: contactRows.map(c => ({
      id: c.id,
      name: c.name,
      relationship: c.relationship,
      touchCadenceDays: c.touchCadenceDays,
      snoozedUntil: c.snoozedUntil ? coerceDate(c.snoozedUntil) : null,
      lastTouch: c.interactions[0] ? coerceDate(c.interactions[0].date) : null,
    })),
    interactions: interactionRows.map(it => ({
      id: it.id,
      contactId: it.contactId,
      type: it.type,
      topics: it.topics,
      summary: it.summary,
      date: coerceDate(it.date),
    })),
  };
}
