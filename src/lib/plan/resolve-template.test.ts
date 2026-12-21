import { describe, expect, it } from "vitest";
import {
  resolveRange,
  resolveTemplateForDate,
  scheduleConflicts,
  type OverrideRow,
  type ScheduleRow,
} from "./resolve-template";

const templates = [
  { id: "work", name: "Workday" },
  { id: "tue", name: "Tuesday" },
  { id: "weekend", name: "Weekend" },
];

// Mon, Wed, Thu, Fri = Workday; Tue = its own schedule; Sat = Weekend.
const schedule: ScheduleRow[] = [
  { weekday: 1, templateId: "work" },
  { weekday: 2, templateId: "tue" },
  { weekday: 3, templateId: "work" },
  { weekday: 4, templateId: "work" },
  { weekday: 5, templateId: "work" },
  { weekday: 6, templateId: "weekend" },
];

const leave: OverrideRow = {
  id: "leave",
  startDate: "2026-12-21",
  endDate: "2027-01-01",
  templateId: null,
  dayOff: true,
  label: "Leave",
};

describe("resolveTemplateForDate", () => {
  it("reuses one template on several weekdays and a separate Tuesday", () => {
    expect(
      resolveTemplateForDate("2026-12-14", schedule, [], templates)
    ).toMatchObject({
      kind: "template",
      templateId: "work",
      source: "weekday",
    });
    expect(
      resolveTemplateForDate("2026-12-15", schedule, [], templates)
    ).toMatchObject({
      kind: "template",
      templateId: "tue",
    });
    expect(
      resolveTemplateForDate("2026-12-20", schedule, [], templates).kind
    ).toBe("none");
  });

  it("treats a Tuesday during leave as a day off", () => {
    const day = resolveTemplateForDate(
      "2026-12-22",
      schedule,
      [leave],
      templates
    );
    expect(day).toMatchObject({ kind: "day-off", label: "Leave" });
  });

  it("returns to the weekday schedule after leave ends", () => {
    const range = resolveRange("2027-01-01", 5, schedule, [leave], templates);
    expect(range.map(d => d.kind)).toEqual([
      "day-off", // Fri 1 Jan: last day of leave (inclusive)
      "template", // Sat
      "none", // Sun
      "template", // Mon
      "template", // Tue
    ]);
    expect(range[4]).toMatchObject({ templateId: "tue" });
  });

  it("lets a single-date override beat a longer range", () => {
    const office: OverrideRow = {
      id: "office",
      startDate: "2026-12-23",
      endDate: "2026-12-23",
      templateId: "work",
      dayOff: false,
    };
    const day = resolveTemplateForDate(
      "2026-12-23",
      schedule,
      [leave, office],
      templates
    );
    expect(day).toMatchObject({ kind: "template", source: "override" });
    expect(day.conflicts).toHaveLength(1);
  });

  it("reports a deleted template and falls back", () => {
    const orphan: OverrideRow = {
      id: "o",
      startDate: "2026-12-14",
      endDate: "2026-12-14",
      templateId: null,
      dayOff: false,
    };
    const day = resolveTemplateForDate(
      "2026-12-14",
      schedule,
      [orphan],
      templates
    );
    expect(day).toMatchObject({ kind: "template", templateId: "work" });
    expect(day.conflicts[0]).toMatch(/deleted template/);

    const gone = resolveTemplateForDate(
      "2026-12-15",
      schedule,
      [],
      templates.filter(t => t.id !== "tue")
    );
    expect(gone.kind).toBe("none");
    expect(scheduleConflicts([gone])).toEqual([
      "2026-12-15: The weekday template was deleted.",
    ]);
  });

  it("uses the calendar date, unaffected by Helsinki DST", () => {
    // 29 Mar 2026 (DST starts) is a Sunday; 30 Mar a Monday.
    const range = resolveRange("2026-03-28", 3, schedule, [], templates);
    expect(
      range.map(d => (d.kind === "template" ? d.templateId : d.kind))
    ).toEqual(["weekend", "none", "work"]);
  });
});
