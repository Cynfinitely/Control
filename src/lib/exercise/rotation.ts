import {
  addDaysToKey,
  calendarWeekDistance,
  weekdayOfKey,
} from "@/lib/local-date";

/**
 * Alternating A/B workout rotation (#14).
 *
 * Sessions are numbered by the calendar, not by what was logged: session n is
 * (calendar weeks since the anchor week) × (sessions per week) + (position of
 * the weekday inside the week). Even n is A, odd n is B. With Mon/Wed/Fri that
 * gives A/B/A then B/A/B. A missed session is simply missed: the next one keeps
 * its own letter, so nothing doubles up, and New Year or DST can't shift it.
 */

export type RotationConfig = {
  /** 0 = Sunday … 6 = Saturday. */
  weekdays: readonly number[];
  /** Any date in the week whose first session is A. */
  anchorDate: string;
  programAId: string;
  programBId: string;
};

export type RotationSlot = "A" | "B";

export type RotationSession = {
  dateKey: string;
  slot: RotationSlot;
  programId: string;
  index: number;
};

/** Monday-first order: Mon=0 … Sun=6. */
function isoPos(weekday: number): number {
  return (weekday + 6) % 7;
}

export function parseWeekdays(csv: string): number[] {
  const set = new Set<number>();
  for (const raw of csv.split(",")) {
    const n = Number(raw.trim());
    if (raw.trim() !== "" && Number.isInteger(n) && n >= 0 && n <= 6)
      set.add(n);
  }
  return [...set].sort((a, b) => isoPos(a) - isoPos(b));
}

export function serializeWeekdays(days: readonly number[]): string {
  return parseWeekdays(days.join(",")).join(",");
}

/** The session on `dateKey`, or null when it isn't a training day. */
export function sessionOn(
  config: RotationConfig,
  dateKey: string
): RotationSession | null {
  const days = parseWeekdays(config.weekdays.join(","));
  const weekday = weekdayOfKey(dateKey);
  const pos = days.indexOf(weekday);
  if (pos === -1 || days.length === 0) return null;
  const index =
    calendarWeekDistance(config.anchorDate, dateKey) * days.length + pos;
  const slot: RotationSlot = ((index % 2) + 2) % 2 === 0 ? "A" : "B";
  return {
    dateKey,
    slot,
    programId: slot === "A" ? config.programAId : config.programBId,
    index,
  };
}

/** The next `count` training sessions on or after `fromKey`. */
export function upcomingSessions(
  config: RotationConfig,
  fromKey: string,
  count: number
): RotationSession[] {
  const out: RotationSession[] = [];
  if (config.weekdays.length === 0) return out;
  for (let i = 0; out.length < count && i < count * 7 + 7; i++) {
    const s = sessionOn(config, addDaysToKey(fromKey, i));
    if (s) out.push(s);
  }
  return out;
}

export type TimeBudget = {
  warmupMin: number;
  workMin: number;
  cooldownMin: number;
};

export function totalBudget(b: TimeBudget): number {
  return b.warmupMin + b.workMin + b.cooldownMin;
}

/** "Warm-up 5 · Work 30 · Cool-down 5 (40 min)". */
export function formatBudget(b: TimeBudget): string {
  return `Warm-up ${b.warmupMin} · Work ${b.workMin} · Cool-down ${b.cooldownMin} (${totalBudget(b)} min)`;
}
