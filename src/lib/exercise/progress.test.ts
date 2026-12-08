import { describe, expect, it } from "vitest";
import {
  activityGroup,
  formatPaceSec,
  paceSecPerKm,
  parseProgressRange,
  periodIndex,
  periodsFor,
  previousSpan,
} from "./progress";

const now = new Date(2026, 5, 10, 12); // Wed 10 Jun 2026, local time

describe("periodsFor", () => {
  it("builds Monday-start weeks ending this week", () => {
    const p = periodsFor("4w", now);
    expect(p).toHaveLength(4);
    expect(p[3].start.getDay()).toBe(1);
    expect(p[3].start.getDate()).toBe(8);
    expect(periodIndex(p, now)).toBe(3);
  });
  it("builds calendar months", () => {
    const p = periodsFor("6m", now);
    expect(p).toHaveLength(6);
    expect(p[5].start.getMonth()).toBe(5);
    expect(p[0].start.getMonth()).toBe(0);
    expect(p[5].end.getMonth()).toBe(6);
  });
});

describe("previousSpan", () => {
  it("is the same length right before", () => {
    const p = periodsFor("4w", now);
    const prev = previousSpan(p);
    expect(prev.end).toEqual(p[0].start);
    expect(p[0].start.getTime() - prev.start.getTime()).toBe(
      p[3].end.getTime() - p[0].start.getTime()
    );
  });
});

describe("helpers", () => {
  it("parses ranges with a default", () => {
    expect(parseProgressRange("6m")).toBe("6m");
    expect(parseProgressRange("bogus")).toBe("12w");
  });
  it("groups activities", () => {
    expect(activityGroup("gym")).toBe("Gym");
    expect(activityGroup("swim")).toBe("Cardio");
    expect(activityGroup("other")).toBe("Other");
  });
  it("computes pace", () => {
    expect(paceSecPerKm(5000, 28)).toBe(336);
    expect(formatPaceSec(336)).toBe("5:36 /km");
    expect(paceSecPerKm(0, 28)).toBeNull();
  });
});
