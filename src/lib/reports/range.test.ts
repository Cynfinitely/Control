import { describe, expect, it } from "vitest";
import { toDateInputValue as day } from "@/lib/date";
import {
  activeShortcut,
  buildReportUrl,
  daysBetween,
  parseReportRange,
  shiftReportRange,
} from "./range";

// Wednesday 3 December 2026, mid-afternoon.
const NOW = new Date(2026, 11, 3, 15, 0);

describe("parseReportRange", () => {
  it("defaults to this week, compared with the same elapsed days last week", () => {
    const r = parseReportRange({}, NOW);
    expect(r.preset).toBe("week");
    expect(day(r.from)).toBe("2026-11-30");
    expect(day(r.to)).toBe("2026-12-06");
    expect(day(r.end)).toBe("2026-12-03");
    expect(r.days).toBe(4);
    expect(r.isCurrent).toBe(true);
    expect(r.canGoNext).toBe(false);
    expect(day(r.previous.from)).toBe("2026-11-23");
    expect(day(r.previous.to)).toBe("2026-11-26");
    expect(r.previous.days).toBe(4);
  });

  it("compares a finished month with the whole month before", () => {
    const r = parseReportRange({ range: "month", anchor: "2026-10-15" }, NOW);
    expect(day(r.from)).toBe("2026-10-01");
    expect(day(r.to)).toBe("2026-10-31");
    expect(r.label).toBe("October 2026");
    expect(r.isCurrent).toBe(false);
    expect(r.canGoNext).toBe(true);
    expect(day(r.previous.from)).toBe("2026-09-01");
    expect(day(r.previous.to)).toBe("2026-09-30");
  });

  it("caps the previous elapsed slice at the end of a shorter month", () => {
    const r = parseReportRange(
      { range: "month" },
      new Date(2026, 2, 31, 12) // 31 March
    );
    expect(day(r.previous.from)).toBe("2026-02-01");
    expect(day(r.previous.to)).toBe("2026-02-28");
  });

  it("handles quarters and years across the year boundary", () => {
    const q = parseReportRange({ range: "quarter", anchor: "2026-01-10" }, NOW);
    expect(q.label).toBe("Q1 2026");
    expect(day(q.previous.from)).toBe("2025-10-01");
    expect(day(q.previous.to)).toBe("2025-12-31");
    const y = parseReportRange({ range: "year" }, NOW);
    expect(day(y.from)).toBe("2026-01-01");
    expect(y.granularity).toBe("month");
  });

  it("labels today and yesterday", () => {
    expect(parseReportRange({ range: "day" }, NOW).label).toBe("Today");
    expect(
      parseReportRange({ range: "day", anchor: "2026-12-02" }, NOW).label
    ).toBe("Yesterday");
  });

  it("clamps a future anchor to the current period", () => {
    const r = parseReportRange({ range: "month", anchor: "2027-05-01" }, NOW);
    expect(day(r.from)).toBe("2026-12-01");
  });

  it("builds rolling ranges ending today with an equal span before", () => {
    const r = parseReportRange({ range: "30d" }, NOW);
    expect(day(r.from)).toBe("2026-11-04");
    expect(day(r.to)).toBe("2026-12-03");
    expect(r.days).toBe(30);
    expect(day(r.previous.to)).toBe("2026-11-03");
    expect(r.previous.days).toBe(30);
    expect(r.granularity).toBe("day");
    expect(r.canGoNext).toBe(false);
  });

  it("swaps, clamps and caps custom ranges", () => {
    const swapped = parseReportRange(
      { range: "custom", from: "2026-11-20", to: "2026-11-10" },
      NOW
    );
    expect(day(swapped.from)).toBe("2026-11-10");
    expect(day(swapped.to)).toBe("2026-11-20");

    const future = parseReportRange(
      { range: "custom", from: "2026-11-20", to: "2027-01-10" },
      NOW
    );
    expect(day(future.to)).toBe("2026-12-03");

    const long = parseReportRange(
      { range: "custom", from: "2020-01-01", to: "2026-12-01" },
      NOW
    );
    expect(daysBetween(long.from, long.to)).toBe(366);
  });

  it("picks bucket size from the span length", () => {
    expect(parseReportRange({ range: "month" }, NOW).granularity).toBe("day");
    expect(parseReportRange({ range: "90d" }, NOW).granularity).toBe("week");
    expect(parseReportRange({ range: "year" }, NOW).granularity).toBe("month");
  });

  it("maps legacy period links", () => {
    expect(parseReportRange({ period: "daily" }, NOW).preset).toBe("day");
    expect(parseReportRange({ period: "monthly" }, NOW).preset).toBe("month");
    expect(parseReportRange({ range: "bogus" }, NOW).preset).toBe("week");
  });
});

describe("shiftReportRange", () => {
  it("steps calendar units by anchor", () => {
    const r = parseReportRange({ range: "month" }, NOW);
    expect(shiftReportRange(r, -1)).toEqual({
      range: "month",
      anchor: "2026-11-01",
    });
  });

  it("steps rolling and custom ranges by their own length", () => {
    const r = parseReportRange({ range: "7d" }, NOW);
    expect(shiftReportRange(r, -1)).toEqual({
      range: "custom",
      from: "2026-11-20",
      to: "2026-11-26",
    });
  });
});

describe("buildReportUrl and shortcuts", () => {
  it("keeps the default range out of the URL", () => {
    expect(buildReportUrl({ range: "week" })).toBe("/dashboard/reports");
    expect(buildReportUrl({ range: "month", anchor: "2026-11-01" })).toBe(
      "/dashboard/reports?range=month&anchor=2026-11-01"
    );
    expect(
      buildReportUrl({ range: "custom", from: "2026-11-01", to: "2026-11-09" })
    ).toBe("/dashboard/reports?range=custom&from=2026-11-01&to=2026-11-09");
  });

  it("recognises the shortcut behind a range", () => {
    const lastMonth = parseReportRange(
      { range: "month", anchor: "2026-11-17" },
      NOW
    );
    expect(activeShortcut(lastMonth, NOW)?.id).toBe("last-month");
    expect(activeShortcut(parseReportRange({}, NOW), NOW)?.id).toBe("week");
    expect(
      activeShortcut(
        parseReportRange(
          { range: "custom", from: "2026-11-02", to: "2026-11-05" },
          NOW
        ),
        NOW
      )
    ).toBeNull();
  });
});
