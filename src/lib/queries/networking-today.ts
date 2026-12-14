import { prisma } from "@/lib/db";
import { cachedQuery } from "@/lib/cache";
import { coerceDate, startOfWeek } from "@/lib/date";
import { buildTodayQueue, type TodayQueue } from "@/lib/networking-queue";
import { personStats, type PersonStats } from "@/lib/networking-person";
import {
  getPeopleRows,
  getRecentActivity,
  networkingTags,
  type ActivityItem,
  type PersonRow,
} from "@/lib/queries/networking";

export type OpenFollowUp = {
  id: string;
  contactId: string;
  note: string;
  dueDate: Date | null;
};

export async function getOpenFollowUps(
  userId: string
): Promise<OpenFollowUp[]> {
  const rows = await cachedQuery(
    ["networking-open-followups", userId],
    networkingTags(userId),
    () =>
      prisma.followUp.findMany({
        where: { userId, done: false, contact: { deletedAt: null } },
        orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
        select: { id: true, contactId: true, note: true, dueDate: true },
      })
  );
  return rows.map(r => ({
    ...r,
    dueDate: r.dueDate ? coerceDate(r.dueDate) : null,
  }));
}

export type TodayData = {
  queue: TodayQueue;
  recent: ActivityItem[];
  loggedThisWeek: number;
  people: PersonRow[];
};

export async function getTodayData(
  userId: string,
  now = new Date()
): Promise<TodayData> {
  const weekStart = startOfWeek(new Date(now));
  const [people, followUps, recent, loggedThisWeek] = await Promise.all([
    getPeopleRows(userId, now),
    getOpenFollowUps(userId),
    getRecentActivity(userId, 5),
    cachedQuery(
      ["networking-week-count", userId, weekStart.toISOString()],
      networkingTags(userId),
      () =>
        prisma.interaction.count({
          where: {
            userId,
            date: { gte: weekStart },
            contact: { deletedAt: null },
          },
        })
    ),
  ]);

  const queue = buildTodayQueue({
    contacts: people.map(p => ({
      id: p.id,
      name: p.name,
      relationship: p.relationship,
      org: p.org,
      role: p.role,
      phone: p.phone,
      email: p.email,
      pinned: p.pinned,
      birthday: p.birthday,
      touchCadenceDays: p.touchCadenceDays,
      snoozedUntil: p.snoozedUntil,
      lastTouch: p.lastTouch,
      lastTouchType: p.lastTouchType,
      lastNote: p.lastNote,
    })),
    followUps,
    now,
  });

  return { queue, recent, loggedThisWeek, people };
}

export type PersonFollowUp = {
  id: string;
  note: string;
  dueDate: Date | null;
  done: boolean;
  completedAt: Date | null;
  createdAt: Date;
};

export type PersonDetail = {
  contact: {
    id: string;
    name: string;
    relationship: string | null;
    org: string | null;
    role: string | null;
    email: string | null;
    phone: string | null;
    tags: string | null;
    notes: string | null;
    howWeMet: string | null;
    birthday: Date | null;
    pinned: boolean;
    snoozedUntil: Date | null;
    touchCadenceDays: number | null;
    createdAt: Date;
  };
  activity: ActivityItem[];
  followUps: PersonFollowUp[];
  applications: { id: string; company: string; role: string; stage: string }[];
  stats: PersonStats;
};

/** Everything the person page shows. Not cached: it is one person's page. */
export async function getPersonDetail(
  userId: string,
  id: string
): Promise<PersonDetail | null> {
  const contact = await prisma.contact.findFirst({
    where: { id, userId, deletedAt: null },
    include: {
      interactions: { orderBy: { date: "desc" } },
      followUps: {
        where: { userId },
        orderBy: [{ done: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }],
      },
      jobApplications: {
        where: { userId, deletedAt: null },
        orderBy: { updatedAt: "desc" },
        select: { id: true, company: true, role: true, stage: true },
      },
    },
  });
  if (!contact) return null;

  return {
    contact: {
      id: contact.id,
      name: contact.name,
      relationship: contact.relationship,
      org: contact.org,
      role: contact.role,
      email: contact.email,
      phone: contact.phone,
      tags: contact.tags,
      notes: contact.notes,
      howWeMet: contact.howWeMet,
      birthday: contact.birthday,
      pinned: contact.pinned,
      snoozedUntil: contact.snoozedUntil,
      touchCadenceDays: contact.touchCadenceDays,
      createdAt: contact.createdAt,
    },
    activity: contact.interactions.map(it => ({
      id: it.id,
      type: it.type,
      topics: it.topics,
      summary: it.summary,
      date: it.date,
      contactId: contact.id,
      contactName: contact.name,
    })),
    followUps: contact.followUps.map(f => ({
      id: f.id,
      note: f.note,
      dueDate: f.dueDate,
      done: f.done,
      completedAt: f.completedAt,
      createdAt: f.createdAt,
    })),
    applications: contact.jobApplications,
    stats: personStats(contact.interactions),
  };
}
