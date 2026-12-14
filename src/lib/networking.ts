import {
  addDays,
  endOfDay,
  formatDate,
  formatDaysAgo,
  rangeFor,
  startOfDay,
  startOfWeek,
  toDateInputValue,
} from "@/lib/date";
import { RELATIONSHIPS } from "@/lib/contacts";
import {
  DEFAULT_RHYTHM_DAYS,
  STATUS_ORDER,
  contactStatus,
  daysUntilDue,
  needsAttention,
  rhythmDays,
  type ContactStatus,
} from "@/lib/networking-rhythm";

export const DEFAULT_CADENCE_DAYS = DEFAULT_RHYTHM_DAYS;

/** "01 Oct 2026 · Today" — the one date format for interaction logs. */
export function formatActivityDate(date: Date | string): string {
  const exact = formatDate(date);
  const ago = formatDaysAgo(date);
  return ago === exact ? exact : `${exact} · ${ago}`;
}

export const INTERACTION_TYPES = [
  "call",
  "meeting",
  "message",
  "event",
] as const;

export const INTERACTION_TYPE_LABELS: Record<string, string> = {
  call: "Call",
  meeting: "Meeting",
  message: "Message",
  event: "Event",
};

export type NetworkingPeriod = "weekly" | "monthly" | "90d";

export type ContactTouch = {
  lastTouch: Date | null;
  touchCadenceDays: number | null;
  snoozedUntil?: Date | null;
};

export type InsightContact = ContactTouch & {
  id: string;
  name: string;
  relationship: string | null;
};

export type InsightInteraction = {
  id: string;
  contactId: string;
  type: string;
  topics: string | null;
  summary: string | null;
  date: Date;
};

export type FrequencyPoint = { weekStart: string; count: number };
export type TypeMix = { type: string; count: number };
export type RelationshipMix = { relationship: string; count: number };
export type TopicPerson = { id: string; name: string; count: number };
export type TopicTrend = {
  topic: string;
  count: number;
  people: TopicPerson[];
};
export type OverdueContact = {
  id: string;
  name: string;
  relationship: string | null;
  lastTouch: Date | null;
  cadenceDays: number;
  /** Days past due; null for people never contacted. */
  daysOverdue: number | null;
};
export type HealthSlice = { status: ContactStatus; count: number };
export type PersonCount = { id: string; name: string; count: number };
export type FadingContact = PersonCount & { previous: number };
export type DayCount = { date: string; count: number };

export type NetworkingInsights = {
  touches: number;
  calls: number;
  uniquePeople: number;
  frequency: FrequencyPoint[];
  typeMix: TypeMix[];
  relationshipMix: RelationshipMix[];
  overdue: OverdueContact[];
  topics: TopicTrend[];
  health: HealthSlice[];
  mostInTouch: PersonCount[];
  fading: FadingContact[];
  days: DayCount[];
  /** Touches in the previous period of the same length. */
  previousTouches: number;
};

export function parseTopics(value: string | null | undefined): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  const topics: string[] = [];
  for (const part of value.split(",")) {
    const topic = part.trim();
    if (!topic) continue;
    const key = topic.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    topics.push(topic);
  }
  return topics;
}

export function serializeTopics(topics: string[]): string | null {
  const unique = parseTopics(topics.join(","));
  return unique.length === 0 ? null : unique.join(", ");
}

/**
 * Past their rhythm (or never contacted). People with no rhythm (0) or a
 * snooze still running are never overdue.
 */
export function isOverdue(
  lastTouch: Date | null | undefined,
  cadenceDays: number | null | undefined,
  now: Date,
  snoozedUntil?: Date | null
): boolean {
  return needsAttention(
    contactStatus(
      {
        lastTouch: lastTouch ?? null,
        touchCadenceDays: cadenceDays ?? null,
        snoozedUntil,
      },
      now
    )
  );
}

export function countOverdueContacts(
  contacts: ContactTouch[],
  now: Date
): number {
  return contacts.filter(c =>
    isOverdue(c.lastTouch, c.touchCadenceDays, now, c.snoozedUntil)
  ).length;
}

/** The period of equal length right before `range`. */
export function previousRange(range: { from: Date; to: Date }) {
  const span = range.to.getTime() - range.from.getTime();
  return {
    from: new Date(range.from.getTime() - span - 1),
    to: new Date(range.from.getTime() - 1),
  };
}

export function rangeForNetworkingPeriod(
  period: NetworkingPeriod,
  ref = new Date()
) {
  const at = new Date(ref);
  if (period === "90d") {
    return {
      from: addDays(startOfDay(new Date(at)), -89),
      to: endOfDay(new Date(at)),
    };
  }
  return rangeFor(period, at);
}

export function networkingHealth(
  overdueCount: number
): "good" | "warn" | "bad" {
  if (overdueCount > 5) return "bad";
  if (overdueCount === 0) return "good";
  return "warn";
}

export function buildNetworkingInsights(
  contacts: InsightContact[],
  interactions: InsightInteraction[],
  range: { from: Date; to: Date },
  now: Date
): NetworkingInsights {
  const inPeriod = interactions.filter(
    it => it.date >= range.from && it.date <= range.to
  );
  const prev = previousRange(range);
  const inPrevious = interactions.filter(
    it => it.date >= prev.from && it.date <= prev.to
  );
  const contactById = new Map(contacts.map(c => [c.id, c]));

  const typeCounts = new Map<string, number>(
    INTERACTION_TYPES.map(t => [t, 0])
  );
  const relCounts = new Map<string, number>(RELATIONSHIPS.map(r => [r, 0]));
  const unique = new Set<string>();
  const weekCounts = new Map<string, number>();

  // startOfWeek/startOfDay mutate a Date argument, so always pass copies.
  let weekCursor = startOfWeek(new Date(range.from));
  const lastWeek = startOfWeek(new Date(range.to));
  while (weekCursor <= lastWeek) {
    weekCounts.set(toDateInputValue(weekCursor), 0);
    weekCursor = addDays(weekCursor, 7);
  }

  for (const it of inPeriod) {
    unique.add(it.contactId);
    typeCounts.set(it.type, (typeCounts.get(it.type) ?? 0) + 1);
    const rel = contactById.get(it.contactId)?.relationship ?? "other";
    const relKey = RELATIONSHIPS.includes(rel as (typeof RELATIONSHIPS)[number])
      ? rel
      : "other";
    relCounts.set(relKey, (relCounts.get(relKey) ?? 0) + 1);
    const weekKey = toDateInputValue(startOfWeek(new Date(it.date)));
    if (weekCounts.has(weekKey)) {
      weekCounts.set(weekKey, (weekCounts.get(weekKey) ?? 0) + 1);
    }
  }

  const topicMap = new Map<
    string,
    { topic: string; count: number; people: Map<string, number> }
  >();
  for (const it of inPeriod) {
    const contact = contactById.get(it.contactId);
    for (const topic of parseTopics(it.topics)) {
      const key = topic.toLowerCase();
      let entry = topicMap.get(key);
      if (!entry) {
        entry = { topic, count: 0, people: new Map() };
        topicMap.set(key, entry);
      }
      entry.count += 1;
      if (contact) {
        entry.people.set(contact.id, (entry.people.get(contact.id) ?? 0) + 1);
      }
    }
  }

  const topics: TopicTrend[] = [...topicMap.values()]
    .map(entry => ({
      topic: entry.topic,
      count: entry.count,
      people: [...entry.people.entries()]
        .map(([id, count]) => ({
          id,
          name: contactById.get(id)?.name ?? id,
          count,
        }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic));

  const overdue: OverdueContact[] = contacts
    .filter(c =>
      isOverdue(c.lastTouch, c.touchCadenceDays, now, c.snoozedUntil)
    )
    .map(c => {
      const until = daysUntilDue(c, now);
      return {
        id: c.id,
        name: c.name,
        relationship: c.relationship,
        lastTouch: c.lastTouch,
        cadenceDays: rhythmDays(c.touchCadenceDays),
        daysOverdue: until === null ? null : -until,
      };
    })
    .sort(
      (a, b) =>
        (b.daysOverdue ?? -1) - (a.daysOverdue ?? -1) ||
        a.name.localeCompare(b.name)
    );

  const healthCounts = new Map<ContactStatus, number>();
  for (const c of contacts) {
    const status = contactStatus(c, now);
    healthCounts.set(status, (healthCounts.get(status) ?? 0) + 1);
  }
  const health = STATUS_ORDER.map(status => ({
    status,
    count: healthCounts.get(status) ?? 0,
  }));

  const countBy = (rows: InsightInteraction[]) => {
    const m = new Map<string, number>();
    for (const it of rows) m.set(it.contactId, (m.get(it.contactId) ?? 0) + 1);
    return m;
  };
  const curByPerson = countBy(inPeriod);
  const prevByPerson = countBy(inPrevious);
  const nameOf = (id: string) => contactById.get(id)?.name ?? "Unknown";

  const mostInTouch = [...curByPerson.entries()]
    .filter(([id]) => contactById.has(id))
    .map(([id, count]) => ({ id, name: nameOf(id), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 5);

  // Fading: in touch at least twice before, at most half as often now.
  const fading = [...prevByPerson.entries()]
    .filter(([id, previous]) => {
      const current = curByPerson.get(id) ?? 0;
      return contactById.has(id) && previous >= 2 && current * 2 <= previous;
    })
    .map(([id, previous]) => ({
      id,
      name: nameOf(id),
      count: curByPerson.get(id) ?? 0,
      previous,
    }))
    .sort(
      (a, b) =>
        b.previous - b.count - (a.previous - a.count) ||
        a.name.localeCompare(b.name)
    )
    .slice(0, 5);

  const dayCounts = new Map<string, number>();
  for (
    let d = startOfDay(new Date(range.from));
    d <= range.to && d <= now;
    d = addDays(d, 1)
  ) {
    dayCounts.set(toDateInputValue(d), 0);
  }
  for (const it of inPeriod) {
    const key = toDateInputValue(it.date);
    if (dayCounts.has(key)) dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
  }

  return {
    touches: inPeriod.length,
    calls: inPeriod.filter(it => it.type === "call").length,
    uniquePeople: unique.size,
    frequency: [...weekCounts.entries()].map(([weekStart, count]) => ({
      weekStart,
      count,
    })),
    typeMix: INTERACTION_TYPES.map(type => ({
      type,
      count: typeCounts.get(type) ?? 0,
    })),
    relationshipMix: RELATIONSHIPS.map(relationship => ({
      relationship,
      count: relCounts.get(relationship) ?? 0,
    })),
    overdue,
    topics,
    health,
    mostInTouch,
    fading,
    days: [...dayCounts.entries()].map(([date, count]) => ({ date, count })),
    previousTouches: inPrevious.length,
  };
}
