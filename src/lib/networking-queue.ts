import { startOfDay } from "@/lib/date";
import {
  contactStatus,
  daysBetween,
  daysUntilDue,
  nextBirthday,
  rhythmDays,
  type BirthdayInfo,
  type ContactStatus,
} from "@/lib/networking-rhythm";

export const BIRTHDAY_WINDOW_DAYS = 14;
export const FOLLOW_UP_WINDOW_DAYS = 7;
/** Pinned people sort as if this much further past their rhythm. */
const PIN_BOOST = 0.5;

export type QueueContact = {
  id: string;
  name: string;
  relationship: string | null;
  org: string | null;
  role: string | null;
  phone: string | null;
  email: string | null;
  pinned: boolean;
  birthday: Date | null;
  touchCadenceDays: number | null;
  snoozedUntil: Date | null;
  lastTouch: Date | null;
  lastTouchType: string | null;
  /** Latest note or topics, used as a conversation starter. */
  lastNote: string | null;
};

export type QueueFollowUp = {
  id: string;
  contactId: string;
  note: string;
  dueDate: Date | null;
};

export type ReachOutItem = {
  contact: QueueContact;
  status: ContactStatus;
  /** Days past due; null when never contacted. */
  daysOverdue: number | null;
  score: number;
};

export type FollowUpItem = QueueFollowUp & {
  contact: QueueContact;
  /** Negative = overdue by n days, 0 = today, positive = upcoming. */
  daysUntil: number | null;
};

export type ComingUpItem =
  | { kind: "birthday"; contact: QueueContact; birthday: BirthdayInfo }
  | { kind: "followup"; followUp: FollowUpItem }
  | { kind: "due"; contact: QueueContact; daysUntil: number };

export type TodayQueue = {
  followUpsDue: FollowUpItem[];
  reachOut: ReachOutItem[];
  comingUp: ComingUpItem[];
  counts: {
    followUpsDue: number;
    drifting: number;
    birthdaysThisWeek: number;
    people: number;
  };
};

function comingUpDays(item: ComingUpItem): number {
  if (item.kind === "birthday") return item.birthday.daysUntil;
  if (item.kind === "followup") return item.followUp.daysUntil ?? 0;
  return item.daysUntil;
}

export function buildTodayQueue({
  contacts,
  followUps,
  now,
}: {
  contacts: QueueContact[];
  followUps: QueueFollowUp[];
  now: Date;
}): TodayQueue {
  const byId = new Map(contacts.map(c => [c.id, c]));
  const today = startOfDay(now);

  const followUpItems: FollowUpItem[] = followUps
    .filter(f => byId.has(f.contactId))
    .map(f => ({
      ...f,
      contact: byId.get(f.contactId)!,
      daysUntil: f.dueDate ? daysBetween(today, f.dueDate) : null,
    }));

  // Undated follow-ups are "whenever", so they sit in the due list.
  const followUpsDue = followUpItems
    .filter(f => f.daysUntil === null || f.daysUntil <= 0)
    .sort(
      (a, b) =>
        (a.daysUntil ?? 1) - (b.daysUntil ?? 1) ||
        a.contact.name.localeCompare(b.contact.name)
    );
  const withFollowUpDue = new Set(followUpsDue.map(f => f.contactId));

  const reachOut: ReachOutItem[] = [];
  const comingUp: ComingUpItem[] = [];
  let birthdaysThisWeek = 0;

  for (const contact of contacts) {
    const status = contactStatus(contact, now);
    const rhythm = rhythmDays(contact.touchCadenceDays);
    const until = daysUntilDue(contact, now);

    if (
      (status === "drifting" || status === "never") &&
      // A due follow-up already puts them on the list.
      !withFollowUpDue.has(contact.id)
    ) {
      const daysOverdue = until === null ? null : -until;
      // Never-contacted people rank just below someone a full rhythm overdue.
      const ratio =
        daysOverdue === null ? 0.9 : 1 + daysOverdue / Math.max(rhythm, 1);
      reachOut.push({
        contact,
        status,
        daysOverdue,
        score: ratio + (contact.pinned ? PIN_BOOST : 0),
      });
    } else if (status === "due-soon" && until !== null && until >= 0) {
      comingUp.push({ kind: "due", contact, daysUntil: until });
    }

    const birthday = nextBirthday(contact.birthday, now);
    if (birthday && birthday.daysUntil <= BIRTHDAY_WINDOW_DAYS) {
      comingUp.push({ kind: "birthday", contact, birthday });
      if (birthday.daysUntil <= 7) birthdaysThisWeek += 1;
    }
  }

  for (const f of followUpItems) {
    if (
      f.daysUntil !== null &&
      f.daysUntil > 0 &&
      f.daysUntil <= FOLLOW_UP_WINDOW_DAYS
    ) {
      comingUp.push({ kind: "followup", followUp: f });
    }
  }

  reachOut.sort(
    (a, b) => b.score - a.score || a.contact.name.localeCompare(b.contact.name)
  );
  // Birthdays first on a tie: they can't move.
  const kindRank = { birthday: 0, followup: 1, due: 2 } as const;
  comingUp.sort(
    (a, b) =>
      comingUpDays(a) - comingUpDays(b) || kindRank[a.kind] - kindRank[b.kind]
  );

  return {
    followUpsDue,
    reachOut,
    comingUp,
    counts: {
      followUpsDue: followUpsDue.length,
      drifting: reachOut.length,
      birthdaysThisWeek,
      people: contacts.length,
    },
  };
}

/** "Due today", "2 days late", "In 3 days", "No date". */
export function followUpDueLabel(daysUntil: number | null): string {
  if (daysUntil === null) return "No date";
  if (daysUntil === 0) return "Due today";
  if (daysUntil === -1) return "1 day late";
  if (daysUntil < 0) return `${-daysUntil} days late`;
  if (daysUntil === 1) return "Tomorrow";
  return `In ${daysUntil} days`;
}

function spanLabel(days: number): string {
  if (days >= 60) return `${Math.round(days / 30)} months`;
  if (days >= 14) return `${Math.round(days / 7)} weeks`;
  return days === 1 ? "1 day" : `${days} days`;
}

/** Why someone is on the list, in plain words. */
export function reachOutReason(item: ReachOutItem): string {
  if (item.status === "never" || item.daysOverdue === null) {
    return "You haven't logged anything with them yet";
  }
  const rhythm = rhythmDays(item.contact.touchCadenceDays);
  const since = rhythm + item.daysOverdue;
  return `${spanLabel(since)} since you were in touch · ${spanLabel(item.daysOverdue)} past your rhythm`;
}
