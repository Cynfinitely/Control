import { describe, expect, it } from "vitest";
import {
  addDaysToKey,
  calendarWeekDistance,
  eachDateKey,
  isDateKey,
  isValidIanaZone,
  isoWeekKey,
  keyFromPlanDate,
  localDateKey,
  localDayInstantRange,
  localMinutes,
  localWeekday,
  mondayOf,
  mondayOfWeekKey,
  planDateFromKey,
  safeZone,
  weekBounds,
  weekdayOfKey,
} from "./local-date";

const HEL = "Europe/Helsinki";

describe("local-date", () => {
  it("validates IANA zones and falls back to UTC", () => {
    expect(isValidIanaZone(HEL)).toBe(true);
    expect(isValidIanaZone("Mars/Base")).toBe(false);
    expect(safeZone("nope")).toBe("UTC");
  });

  it("validates date keys", () => {
    expect(isDateKey("2026-02-28")).toBe(true);
    expect(isDateKey("2026-02-30")).toBe(false);
    expect(isDateKey("26-1-1")).toBe(false);
  });

  it("resolves the local date across midnight in Helsinki", () => {
    // 22:30 UTC on 31 Dec is 00:30 on 1 Jan in Helsinki (UTC+2).
    const now = new Date("2026-12-31T22:30:00Z");
    expect(localDateKey(now, HEL)).toBe("2027-01-01");
    expect(localDateKey(now, "UTC")).toBe("2026-12-31");
    expect(localWeekday(now, HEL)).toBe(5); // Friday
    expect(localMinutes(now, HEL)).toBe(30);
  });

  it("follows Helsinki DST transitions", () => {
    // 2026-03-29: clocks go 03:00 → 04:00 (UTC+2 → UTC+3).
    expect(localMinutes(new Date("2026-03-29T03:00:00Z"), HEL)).toBe(6 * 60);
    expect(localMinutes(new Date("2026-03-28T04:00:00Z"), HEL)).toBe(6 * 60);
    const range = localDayInstantRange("2026-03-29", HEL);
    expect(range.lt.getTime() - range.gte.getTime()).toBe(23 * 3600_000);
  });

  it("computes Monday-based weeks", () => {
    expect(mondayOf("2026-12-20")).toBe("2026-12-14"); // Sunday
    expect(weekBounds("2026-12-21")).toEqual({
      start: "2026-12-21",
      end: "2026-12-27",
    });
    expect(weekdayOfKey("2026-12-22")).toBe(2); // Tuesday
  });

  it("counts calendar weeks across New Year", () => {
    expect(calendarWeekDistance("2026-12-28", "2027-01-04")).toBe(1);
    expect(calendarWeekDistance("2026-12-31", "2027-01-03")).toBe(0);
    expect(calendarWeekDistance("2027-01-04", "2026-12-28")).toBe(-1);
  });

  it("formats and parses ISO week keys", () => {
    expect(isoWeekKey("2027-01-01")).toBe("2026-W53");
    expect(mondayOfWeekKey("2026-W53")).toBe("2026-12-28");
    expect(mondayOfWeekKey("bad")).toBeNull();
  });

  it("round-trips stored plan dates", () => {
    expect(keyFromPlanDate(planDateFromKey("2026-03-29"))).toBe("2026-03-29");
    expect(addDaysToKey("2026-02-28", 1)).toBe("2026-03-01");
    expect(eachDateKey("2026-12-30", "2027-01-02")).toHaveLength(4);
  });
});
