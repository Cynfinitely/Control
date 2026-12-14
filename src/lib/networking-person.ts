import { parseTopics } from "@/lib/networking";
import { daysBetween } from "@/lib/networking-rhythm";

export type StatInteraction = { date: Date; topics: string | null };

export type PersonStats = {
  touches: number;
  firstTouch: Date | null;
  /** Average days between touches; null with fewer than two. */
  averageGapDays: number | null;
  topTopics: { topic: string; count: number }[];
};

export function personStats(
  interactions: StatInteraction[],
  topicLimit = 8
): PersonStats {
  const sorted = interactions
    .slice()
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const first = sorted[0]?.date ?? null;
  const last = sorted.at(-1)?.date ?? null;
  const averageGapDays =
    sorted.length >= 2 && first && last
      ? Math.round(daysBetween(first, last) / (sorted.length - 1))
      : null;

  const topics = new Map<string, { topic: string; count: number }>();
  for (const it of sorted) {
    for (const topic of parseTopics(it.topics)) {
      const key = topic.toLowerCase();
      const entry = topics.get(key) ?? { topic, count: 0 };
      entry.count += 1;
      topics.set(key, entry);
    }
  }

  return {
    touches: sorted.length,
    firstTouch: first,
    averageGapDays,
    topTopics: [...topics.values()]
      .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic))
      .slice(0, topicLimit),
  };
}

/** Short conversation starter from a log: its note, else its topics. */
export function conversationStarter(
  summary: string | null | undefined,
  topics: string | null | undefined,
  max = 120
): string | null {
  const note = summary?.replace(/\s+/g, " ").trim();
  if (note) return note.length > max ? `${note.slice(0, max - 1)}…` : note;
  const list = parseTopics(topics);
  return list.length > 0 ? list.join(", ") : null;
}

/** Two initials for avatars: "Ada Lovelace" → "AL", "sam" → "S". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = [...parts[0]][0] ?? "";
  const last = parts.length > 1 ? ([...parts.at(-1)!][0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** Stable palette slot for a person, so their avatar colour never changes. */
export function avatarSlot(id: string, slots: number): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % slots;
}
