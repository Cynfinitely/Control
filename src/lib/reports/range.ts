import {
  addDays,
  endOfDay,
  formatDate,
  startOfDay,
  startOfMonth,
  startOfWeek,
  toDateInputValue,
} from "@/lib/date";
import { getMonthKey, getWeekKey, periodLabel } from "@/lib/period";

/**
 * Report ranges. Anchored presets (day…year) cover one calendar unit that
 * contains `anchor`; rolling presets end today; custom is any from/to.
 * The URL is the only state, so every range is shareable.
 */
export const REPORT_PRESETS = [
  "day",
  "week",
  "month",
  "quarter",
  "year",
  "7d",
  "30d",
  "90d",
  "custom",
] as const;
export type ReportPreset = (typeof REPORT_PRESETS)[number];
type AnchoredPreset = "day" | "week" | "month" | "quarter" | "year";
type RollingPreset = "7d" | "30d" | "90d";

export type Granularity = "day" | "week" | "month";

export type ReportRangeParams = {
  range?: string;
  anchor?: string;
  from?: string;
  to?: string;
  /** Legacy `?period=daily|weekly|monthly` links. */
  period?: string;
};

export type ReportSpan = { from: Date; to: Date; days: number; label: string };

export type ReportRange = {
  preset: ReportPreset;
  /** Nominal start and end of the range (a current month runs to its last day). */
  from: Date;
  to: Date;
  /** Data cut-off: the earlier of `to` and the end of today. */
  end: Date;
  label: string;
  sublabel: string;
  /** Days from `from` to `end`, inclusive. */
  days: number;
  granularity: Granularity;
  /** The equal-length span just before, compared against. */
  previous: ReportSpan;
  /** True while the range still includes today. */
  isCurrent: boolean;
  canGoNext: boolean;
};

export const DEFAULT_REPORT_PRESET: ReportPreset = "week";
export const MAX_REPORT_DAYS = 366;

const ROLLING_DAYS: Record<RollingPreset, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};
const LEGACY_PERIODS: Record<string, ReportPreset> = {
  daily: "day",
  weekly: "week",
  monthly: "month",
};

function isAnchored(p: ReportPreset): p is AnchoredPreset {
  return (
    p === "day" ||
    p === "week" ||
    p === "month" ||
    p === "quarter" ||
    p === "year"
  );
}

function isRolling(p: ReportPreset): p is RollingPreset {
  return p in ROLLING_DAYS;
}

/** Inclusive calendar-day count; rounding keeps DST days whole. */
export function daysBetween(from: Date, to: Date): number {
  return (
    Math.round(
      (startOfDay(to).getTime() - startOfDay(from).getTime()) / 86400000
    ) + 1
  );
}

function parseDay(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00`);
  return isNaN(d.getTime()) ? null : startOfDay(d);
}

function unitStart(preset: AnchoredPreset, ref: Date): Date {
  if (preset === "day") return startOfDay(ref);
  if (preset === "week") return startOfWeek(ref);
  if (preset === "month") return startOfMonth(ref);
  if (preset === "quarter")
    return new Date(ref.getFullYear(), Math.floor(ref.getMonth() / 3) * 3, 1);
  return new Date(ref.getFullYear(), 0, 1);
}

function shiftUnit(preset: AnchoredPreset, start: Date, n: number): Date {
  if (preset === "day") return addDays(start, n);
  if (preset === "week") return addDays(start, n * 7);
  const months = preset === "month" ? n : preset === "quarter" ? n * 3 : n * 12;
  return new Date(start.getFullYear(), start.getMonth() + months, 1);
}

function unitEnd(preset: AnchoredPreset, start: Date): Date {
  return endOfDay(addDays(shiftUnit(preset, start, 1), -1));
}

function spanLabel(from: Date, to: Date): string {
  return daysBetween(from, to) === 1
    ? formatDate(from)
    : `${formatDate(from)} – ${formatDate(to)}`;
}

function granularityFor(days: number): Granularity {
  if (days <= 31) return "day";
  if (days <= 120) return "week";
  return "month";
}

function anchoredLabels(
  preset: AnchoredPreset,
  from: Date,
  to: Date,
  now: Date
): { label: string; sublabel: string } {
  const range = spanLabel(from, to);
  if (preset === "day") {
    const today = startOfDay(now).getTime();
    const label =
      from.getTime() === today
        ? "Today"
        : from.getTime() === addDays(startOfDay(now), -1).getTime()
          ? "Yesterday"
          : from.toLocaleDateString("en-GB", { weekday: "long" });
    return { label, sublabel: range };
  }
  if (preset === "week")
    return { label: periodLabel("weekly", getWeekKey(from)), sublabel: range };
  if (preset === "month")
    return {
      label: periodLabel("monthly", getMonthKey(from)),
      sublabel: range,
    };
  if (preset === "quarter")
    return {
      label: `Q${Math.floor(from.getMonth() / 3) + 1} ${from.getFullYear()}`,
      sublabel: range,
    };
  return { label: String(from.getFullYear()), sublabel: range };
}

function resolvePreset(params: ReportRangeParams): ReportPreset {
  if (REPORT_PRESETS.includes(params.range as ReportPreset))
    return params.range as ReportPreset;
  if (params.period && LEGACY_PERIODS[params.period])
    return LEGACY_PERIODS[params.period];
  return DEFAULT_REPORT_PRESET;
}

export function parseReportRange(
  params: ReportRangeParams,
  now = new Date()
): ReportRange {
  const preset = resolvePreset(params);
  const today = startOfDay(now);
  const todayEnd = endOfDay(now);

  let from: Date;
  let to: Date;
  let label: string;
  let sublabel: string;

  if (isAnchored(preset)) {
    const anchor = parseDay(params.anchor) ?? today;
    from = unitStart(preset, anchor > today ? today : anchor);
    to = unitEnd(preset, from);
    ({ label, sublabel } = anchoredLabels(preset, from, to, now));
  } else if (isRolling(preset)) {
    to = todayEnd;
    from = addDays(today, -(ROLLING_DAYS[preset] - 1));
    label = `Last ${ROLLING_DAYS[preset]} days`;
    sublabel = spanLabel(from, to);
  } else {
    let a = parseDay(params.from) ?? today;
    let b = parseDay(params.to) ?? a;
    if (a > b) [a, b] = [b, a];
    if (b > today) b = today;
    if (a > b) a = b;
    if (daysBetween(a, b) > MAX_REPORT_DAYS)
      a = addDays(b, -(MAX_REPORT_DAYS - 1));
    from = a;
    to = endOfDay(b);
    label = spanLabel(from, to);
    sublabel = `${daysBetween(from, to)} days`;
  }

  const end = to > todayEnd ? todayEnd : to;
  const days = daysBetween(from, end);
  const isCurrent = to >= today;

  let prevFrom: Date;
  let prevTo: Date;
  if (isAnchored(preset)) {
    // A period still in progress is compared to the same elapsed slice of the
    // one before (1–3 Dec vs 1–3 Nov), so totals are like for like.
    prevFrom = shiftUnit(preset, from, -1);
    const fullPrevEnd = unitEnd(preset, prevFrom);
    const elapsedEnd = endOfDay(addDays(prevFrom, days - 1));
    prevTo = end < to && elapsedEnd < fullPrevEnd ? elapsedEnd : fullPrevEnd;
  } else {
    prevTo = endOfDay(addDays(from, -1));
    prevFrom = addDays(from, -days);
  }

  return {
    preset,
    from,
    to,
    end,
    label,
    sublabel,
    days,
    granularity: granularityFor(daysBetween(from, to)),
    previous: {
      from: prevFrom,
      to: prevTo,
      days: daysBetween(prevFrom, prevTo),
      label: spanLabel(prevFrom, prevTo),
    },
    isCurrent,
    canGoNext: !isRolling(preset) && to < today,
  };
}

/** Params for the range one step earlier (-1) or later (+1). */
export function shiftReportRange(
  range: ReportRange,
  offset: number
): ReportRangeParams {
  const { preset } = range;
  if (isAnchored(preset)) {
    return {
      range: preset,
      anchor: toDateInputValue(shiftUnit(preset, range.from, offset)),
    };
  }
  const length = daysBetween(range.from, range.to);
  return {
    range: "custom",
    from: toDateInputValue(addDays(range.from, offset * length)),
    to: toDateInputValue(addDays(startOfDay(range.to), offset * length)),
  };
}

/** Canonical params that reproduce `range` (used to compare shortcuts). */
function paramsFor(range: ReportRange): ReportRangeParams {
  if (isAnchored(range.preset))
    return { range: range.preset, anchor: toDateInputValue(range.from) };
  if (isRolling(range.preset)) return { range: range.preset };
  return {
    range: "custom",
    from: toDateInputValue(range.from),
    to: toDateInputValue(range.to),
  };
}

export function buildReportUrl(
  params: ReportRangeParams,
  basePath = "/dashboard/reports"
): string {
  const qs = new URLSearchParams();
  const preset = REPORT_PRESETS.includes(params.range as ReportPreset)
    ? (params.range as ReportPreset)
    : DEFAULT_REPORT_PRESET;
  if (preset !== DEFAULT_REPORT_PRESET || params.anchor)
    qs.set("range", preset);
  if (isAnchored(preset) && params.anchor) qs.set("anchor", params.anchor);
  if (preset === "custom") {
    if (params.from) qs.set("from", params.from);
    if (params.to) qs.set("to", params.to);
  }
  const query = qs.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export type ReportShortcut = {
  id: string;
  label: string;
  group: "Quick" | "Calendar" | "Rolling";
  params: ReportRangeParams;
};

/** The preset menu. Built from `now` so "Last month" etc. resolve to anchors. */
export function reportShortcuts(now = new Date()): ReportShortcut[] {
  const today = startOfDay(now);
  const anchorOf = (preset: AnchoredPreset, back: number) =>
    toDateInputValue(shiftUnit(preset, unitStart(preset, today), back));
  return [
    { id: "today", label: "Today", group: "Quick", params: { range: "day" } },
    {
      id: "yesterday",
      label: "Yesterday",
      group: "Quick",
      params: { range: "day", anchor: anchorOf("day", -1) },
    },
    {
      id: "week",
      label: "This week",
      group: "Calendar",
      params: { range: "week" },
    },
    {
      id: "last-week",
      label: "Last week",
      group: "Calendar",
      params: { range: "week", anchor: anchorOf("week", -1) },
    },
    {
      id: "month",
      label: "This month",
      group: "Calendar",
      params: { range: "month" },
    },
    {
      id: "last-month",
      label: "Last month",
      group: "Calendar",
      params: { range: "month", anchor: anchorOf("month", -1) },
    },
    {
      id: "quarter",
      label: "This quarter",
      group: "Calendar",
      params: { range: "quarter" },
    },
    {
      id: "year",
      label: "This year",
      group: "Calendar",
      params: { range: "year" },
    },
    {
      id: "7d",
      label: "Last 7 days",
      group: "Rolling",
      params: { range: "7d" },
    },
    {
      id: "30d",
      label: "Last 30 days",
      group: "Rolling",
      params: { range: "30d" },
    },
    {
      id: "90d",
      label: "Last 90 days",
      group: "Rolling",
      params: { range: "90d" },
    },
  ];
}

/** The shortcut that produces exactly `range`, if any. */
export function activeShortcut(
  range: ReportRange,
  now = new Date()
): ReportShortcut | null {
  const target = buildReportUrl(paramsFor(range));
  return (
    reportShortcuts(now).find(
      s => buildReportUrl(paramsFor(parseReportRange(s.params, now))) === target
    ) ?? null
  );
}

/** Params that return to the current period of the same kind. */
export function currentRangeParams(range: ReportRange): ReportRangeParams {
  return isAnchored(range.preset) ? { range: range.preset } : { range: "7d" };
}
