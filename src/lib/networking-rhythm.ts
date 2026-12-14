import { DateTime } from "luxon";
import { addDays, startOfDay } from "@/lib/date";

/** `touchCadenceDays` null means this default; 0 means "no rhythm". */
export const DEFAULT_RHYTHM_DAYS = 30;
export const NO_RHYTHM = 0;

export const RHYTHM_PRESETS = [
  { days: 7, label: "Weekly", short: "1w" },
  { days: 14, label: "Every 2 weeks", short: "2w" },
  { days: 30, label: "Monthly", short: "1m" },
  { days: 90, label: "Quarterly", short: "3m" },
  { days: 182, label: "Twice a year", short: "6m" },
  { days: 365, label: "Yearly", short: "1y" },
  { days: NO_RHYTHM, label: "No rhythm", short: "Off" },
] as const;

/** Share of the rhythm after which someone counts as "due soon". */
export const DUE_SOON_RATIO = 0.8;

export type ContactStatus =
  "never" | "drifting" | "due-soon" | "on-track" | "snoozed" | "untracked";

export const STATUS_LABELS: Record<ContactStatus, string> = {
  never: "Not in touch yet",
  drifting: "Drifting",
  "due-soon": "Due soon",
  "on-track": "On track",
  snoozed: "Snoozed",
  untracked: "No rhythm",
};

/** Statuses that ask for attention, most urgent first. */
export const STATUS_ORDER: ContactStatus[] = [
  "drifting",
  "never",
  "due-soon",
  "on-track",
  "snoozed",
  "untracked",
];

export type RhythmInput = {
  lastTouch: Date | null;
  touchCadenceDays: number | null;
  snoozedUntil?: Date | null;
};

const DAY_MS = 86_400_000;

/** Effective rhythm in days; 0 when the person is not tracked. */
export function rhythmDays(cadence: number | null | undefined): number {
  if (cadence === null || cadence === undefined) return DEFAULT_RHYTHM_DAYS;
  return cadence > 0 ? Math.round(cadence) : NO_RHYTHM;
}

export function rhythmLabel(cadence: number | null | undefined): string {
  const days = rhythmDays(cadence);
  const preset = RHYTHM_PRESETS.find(p => p.days === days);
  if (preset) return preset.label;
  return `Every ${days} days`;
}

/** Whole calendar days between two instants (local days). */
export function daysBetween(from: Date, to: Date): number {
  return Math.round(
    (startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS
  );
}

export function isSnoozed(
  snoozedUntil: Date | null | undefined,
  now: Date
): boolean {
  return Boolean(snoozedUntil && snoozedUntil.getTime() > now.getTime());
}

export function contactStatus(c: RhythmInput, now: Date): ContactStatus {
  const rhythm = rhythmDays(c.touchCadenceDays);
  if (rhythm === NO_RHYTHM) return "untracked";
  if (isSnoozed(c.snoozedUntil, now)) return "snoozed";
  if (!c.lastTouch) return "never";
  const since = daysBetween(c.lastTouch, now);
  if (since > rhythm) return "drifting";
  if (since >= Math.ceil(rhythm * DUE_SOON_RATIO)) return "due-soon";
  return "on-track";
}

/** Status shown as needing attention (counts toward "overdue"). */
export function needsAttention(status: ContactStatus): boolean {
  return status === "drifting" || status === "never";
}

/** Date the next touch is due, or null when untracked / never touched. */
export function nextDueDate(c: RhythmInput): Date | null {
  const rhythm = rhythmDays(c.touchCadenceDays);
  if (rhythm === NO_RHYTHM || !c.lastTouch) return null;
  return addDays(startOfDay(c.lastTouch), rhythm);
}

/** Positive = days until due, negative = days overdue, null = no due date. */
export function daysUntilDue(c: RhythmInput, now: Date): number | null {
  const due = nextDueDate(c);
  return due ? daysBetween(now, due) : null;
}

/** Elapsed share of the rhythm, clamped to [0, 1.5] for meters. */
export function rhythmProgress(c: RhythmInput, now: Date): number | null {
  const rhythm = rhythmDays(c.touchCadenceDays);
  if (rhythm === NO_RHYTHM || !c.lastTouch) return null;
  const since = Math.max(0, daysBetween(c.lastTouch, now));
  return Math.min(1.5, since / rhythm);
}

/** "12 days overdue", "Due in 3 days", "Due today", "Snoozed until 20 Dec". */
export function statusDetail(c: RhythmInput, now: Date): string {
  const status = contactStatus(c, now);
  if (status === "untracked") return "No rhythm set";
  if (status === "snoozed" && c.snoozedUntil) {
    return `Snoozed until ${shortDay(c.snoozedUntil)}`;
  }
  if (status === "never") return "No logs yet";
  const until = daysUntilDue(c, now);
  if (until === null) return STATUS_LABELS[status];
  if (until < 0) return `${plural(-until, "day")} overdue`;
  if (until === 0) return "Due today";
  return `Due in ${plural(until, "day")}`;
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** "20 Dec" (adds the year when it differs from now's). */
export function shortDay(d: Date, now = new Date()): string {
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}

export type BirthdayInfo = {
  /** Next occurrence as YYYY-MM-DD (today counts). */
  dateKey: string;
  daysUntil: number;
  /** Age they turn, when the stored year looks real. */
  turning: number | null;
};

/**
 * Next birthday on or after today. Birthdays are stored as UTC midnight of the
 * entered day, so read month/day in UTC; "today" is taken in `zone`.
 * Feb 29 falls on Feb 28 in non-leap years.
 */
export function nextBirthday(
  birthday: Date | null | undefined,
  now: Date,
  zone?: string
): BirthdayInfo | null {
  if (!birthday || isNaN(birthday.getTime())) return null;
  const month = birthday.getUTCMonth() + 1;
  const day = birthday.getUTCDate();
  const birthYear = birthday.getUTCFullYear();
  const today = DateTime.fromJSDate(now, zone ? { zone } : {}).startOf("day");
  if (!today.isValid) return null;

  const onYear = (year: number) => {
    const leap = DateTime.fromObject({ year }).isInLeapYear;
    const d = month === 2 && day === 29 && !leap ? 28 : day;
    return DateTime.fromObject(
      { year, month, day: d },
      { zone: today.zone }
    ).startOf("day");
  };

  let next = onYear(today.year);
  if (next < today) next = onYear(today.year + 1);
  const daysUntil = Math.round(next.diff(today, "days").days);
  const turning =
    birthYear > 1900 && birthYear < next.year ? next.year - birthYear : null;
  return { dateKey: next.toISODate() ?? "", daysUntil, turning };
}

export function birthdayLabel(info: BirthdayInfo): string {
  const when =
    info.daysUntil === 0
      ? "Today"
      : info.daysUntil === 1
        ? "Tomorrow"
        : `In ${plural(info.daysUntil, "day")}`;
  return info.turning ? `${when} · turns ${info.turning}` : when;
}
