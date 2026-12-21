import { blockDurationMinutes } from "@/lib/plan/time";

/**
 * YouTube production tracking (#17): videos through idea → recording →
 * editing → published, planned vs actual production time, and manual
 * channel snapshots. No YouTube credentials; everything is entered by hand.
 */

export const VIDEO_STAGES = [
  "idea",
  "recording",
  "editing",
  "published",
] as const;
export type VideoStage = (typeof VIDEO_STAGES)[number];

export const VIDEO_FORMATS = ["long", "short", "live", "other"] as const;
export type VideoFormat = (typeof VIDEO_FORMATS)[number];

export const PRODUCTION_KINDS = ["recording", "editing", "community"] as const;
export type ProductionKind = (typeof PRODUCTION_KINDS)[number];

export const STAGE_LABELS: Record<VideoStage, string> = {
  idea: "Idea",
  recording: "Recording",
  editing: "Editing",
  published: "Published",
};

export const FORMAT_LABELS: Record<VideoFormat, string> = {
  long: "Long-form",
  short: "Short",
  live: "Live stream",
  other: "Other",
};

export const KIND_LABELS: Record<ProductionKind, string> = {
  recording: "Recording",
  editing: "Editing",
  community: "Community",
};

const oneOf =
  <T extends string>(list: readonly T[]) =>
  (v: unknown): v is T =>
    typeof v === "string" && (list as readonly string[]).includes(v);

export const isVideoStage = oneOf(VIDEO_STAGES);
export const isVideoFormat = oneOf(VIDEO_FORMATS);
export const isProductionKind = oneOf(PRODUCTION_KINDS);

type Range = { start: string; end: string };

const inRange = (key: string | null | undefined, r: Range) =>
  !!key && key >= r.start && key <= r.end;

export type VideoLite = {
  id: string;
  format: string;
  stage: string;
  publishedDate: string | null;
};

/** Videos published in the range, counted once each by format. */
export function publishedByFormat(
  videos: readonly VideoLite[],
  range: Range
): Record<VideoFormat, number> & { total: number } {
  const out = { long: 0, short: 0, live: 0, other: 0, total: 0 };
  for (const v of videos) {
    if (v.stage !== "published" || !inRange(v.publishedDate, range)) continue;
    const f = isVideoFormat(v.format) ? v.format : "other";
    out[f]++;
    out.total++;
  }
  return out;
}

export type LogLite = { kind: string; minutes: number; dateKey: string };

/** Actual minutes per kind for logs dated in the range. */
export function actualMinutes(
  logs: readonly LogLite[],
  range: Range
): Record<ProductionKind, number> & { total: number } {
  const out = { recording: 0, editing: 0, community: 0, total: 0 };
  for (const l of logs) {
    if (!inRange(l.dateKey, range)) continue;
    const k = isProductionKind(l.kind) ? l.kind : "community";
    out[k] += l.minutes;
    out.total += l.minutes;
  }
  return out;
}

/** Planned minutes: content blocks in the range that weren't skipped. */
export function plannedMinutes(
  blocks: readonly {
    dateKey: string;
    startTime: string;
    endTime: string;
    status: string;
  }[],
  range: Range
): number {
  let total = 0;
  for (const b of blocks) {
    if (!inRange(b.dateKey, range) || b.status === "skipped") continue;
    total += blockDurationMinutes(b.startTime, b.endTime) ?? 0;
  }
  return total;
}

export type SnapshotLite = {
  dateKey: string;
  subscribers: number;
  watchHours: number | null;
  windowDays: number | null;
};

/**
 * Subscriber change over the range: last snapshot at or before the end minus
 * the last snapshot before the start (or the first inside the range). Null
 * when there aren't two different snapshots to compare.
 */
export function subscriberChange(
  snapshots: readonly SnapshotLite[],
  range: Range
): { from: SnapshotLite; to: SnapshotLite; change: number } | null {
  const sorted = [...snapshots].sort((a, b) =>
    a.dateKey.localeCompare(b.dateKey)
  );
  const before = sorted.filter(s => s.dateKey < range.start).at(-1);
  const inside = sorted.filter(s => inRange(s.dateKey, range));
  const from = before ?? inside[0];
  const to = inside.at(-1);
  if (!from || !to || from === to) return null;
  return { from, to, change: to.subscribers - from.subscribers };
}

/**
 * Latest watch-hours figure per measurement window. Rolling windows overlap,
 * so these are shown side by side and never added up.
 */
export function latestWatchHours(
  snapshots: readonly SnapshotLite[]
): { windowDays: number | null; watchHours: number; dateKey: string }[] {
  const byWindow = new Map<string, SnapshotLite>();
  for (const s of snapshots) {
    if (s.watchHours == null) continue;
    const key = String(s.windowDays ?? "unspecified");
    const prev = byWindow.get(key);
    if (!prev || s.dateKey > prev.dateKey) byWindow.set(key, s);
  }
  return [...byWindow.values()]
    .map(s => ({
      windowDays: s.windowDays,
      watchHours: s.watchHours!,
      dateKey: s.dateKey,
    }))
    .sort((a, b) => (a.windowDays ?? 0) - (b.windowDays ?? 0));
}

export function goalProgress(
  latest: number | null,
  goal: number | null
): { pct: number; remaining: number } | null {
  if (latest == null || !goal || goal <= 0) return null;
  return {
    pct: Math.min(100, Math.round((latest / goal) * 100)),
    remaining: Math.max(0, goal - latest),
  };
}

export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
