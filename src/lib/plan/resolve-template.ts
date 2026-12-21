import { addDaysToKey, eachDateKey, weekdayOfKey } from "@/lib/local-date";

/**
 * Decides which template (if any) fills a local date. Pure: callers load the
 * schedule, overrides and templates for one account and pass them in.
 *
 * Priority: date override (most specific / most recent wins) > weekday
 * schedule > nothing. A day-off override always means "leave the day empty".
 */

export type ScheduleRow = { weekday: number; templateId: string };

export type OverrideRow = {
  id: string;
  startDate: string;
  endDate: string;
  templateId: string | null;
  dayOff: boolean;
  label?: string | null;
  createdAt?: Date | string;
};

export type TemplateRef = { id: string; name: string };

export type ResolvedDay =
  | {
      dateKey: string;
      kind: "template";
      templateId: string;
      templateName: string;
      source: "override" | "weekday";
      overrideId?: string;
      conflicts: string[];
    }
  | {
      dateKey: string;
      kind: "day-off";
      overrideId: string;
      label: string | null;
      conflicts: string[];
    }
  | { dateKey: string; kind: "none"; conflicts: string[] };

function rangeLength(o: OverrideRow): number {
  return o.endDate < o.startDate
    ? 0
    : eachDateKey(o.startDate, o.endDate).length;
}

function createdMs(o: OverrideRow): number {
  return o.createdAt ? new Date(o.createdAt).getTime() : 0;
}

/** Overrides covering `dateKey`, best first: shortest range, then newest. */
export function overridesFor(
  dateKey: string,
  overrides: readonly OverrideRow[]
): OverrideRow[] {
  return overrides
    .filter(o => o.startDate <= dateKey && dateKey <= o.endDate)
    .sort(
      (a, b) =>
        rangeLength(a) - rangeLength(b) ||
        createdMs(b) - createdMs(a) ||
        a.id.localeCompare(b.id)
    );
}

export function resolveTemplateForDate(
  dateKey: string,
  schedule: readonly ScheduleRow[],
  overrides: readonly OverrideRow[],
  templates: readonly TemplateRef[]
): ResolvedDay {
  const byId = new Map(templates.map(t => [t.id, t]));
  const conflicts: string[] = [];
  const covering = overridesFor(dateKey, overrides);

  if (covering.length > 1) {
    conflicts.push(
      `${covering.length} overrides cover this date; the shortest range wins.`
    );
  }

  for (const o of covering) {
    if (o.dayOff) {
      return {
        dateKey,
        kind: "day-off",
        overrideId: o.id,
        label: o.label ?? null,
        conflicts,
      };
    }
    const t = o.templateId ? byId.get(o.templateId) : undefined;
    if (t) {
      return {
        dateKey,
        kind: "template",
        templateId: t.id,
        templateName: t.name,
        source: "override",
        overrideId: o.id,
        conflicts,
      };
    }
    // Override points at a deleted template: report it and fall through.
    conflicts.push(
      `Override${o.label ? ` “${o.label}”` : ""} uses a deleted template.`
    );
  }

  const weekday = weekdayOfKey(dateKey);
  const row = schedule.find(s => s.weekday === weekday);
  if (row) {
    const t = byId.get(row.templateId);
    if (t) {
      return {
        dateKey,
        kind: "template",
        templateId: t.id,
        templateName: t.name,
        source: "weekday",
        conflicts,
      };
    }
    conflicts.push("The weekday template was deleted.");
  }

  return { dateKey, kind: "none", conflicts };
}

/** Resolved plan for `days` consecutive dates starting at `fromKey`. */
export function resolveRange(
  fromKey: string,
  days: number,
  schedule: readonly ScheduleRow[],
  overrides: readonly OverrideRow[],
  templates: readonly TemplateRef[]
): ResolvedDay[] {
  const out: ResolvedDay[] = [];
  for (let i = 0; i < days; i++) {
    out.push(
      resolveTemplateForDate(
        addDaysToKey(fromKey, i),
        schedule,
        overrides,
        templates
      )
    );
  }
  return out;
}

/** Problems that should block enabling automatic application. */
export function scheduleConflicts(resolved: readonly ResolvedDay[]): string[] {
  const out: string[] = [];
  for (const day of resolved) {
    for (const c of day.conflicts) out.push(`${day.dateKey}: ${c}`);
  }
  return out;
}
