import { describe, expect, it } from "vitest";
import {
  dailyLastWeightAverage,
  parseReflection,
  serializeReflection,
} from "./review-summary";
import { reviewPromptDue } from "./reminders/review-prompt";
import { isoWeekKey, mondayOfWeekKey, planDateFromKey } from "./local-date";

const at = (key: string, hh: string) => new Date(`${key}T${hh}:00`); // server-local, like stored weigh-ins

describe("weekly weight average", () => {
  it("uses each day's last weigh-in and counts the days", () => {
    const logs = [
      { date: at("2026-12-14", "07:00"), createdAt: new Date(1), weightKg: 81 },
      { date: at("2026-12-14", "21:00"), createdAt: new Date(2), weightKg: 82 },
      { date: at("2026-12-16", "07:00"), createdAt: new Date(3), weightKg: 80 },
    ];
    expect(dailyLastWeightAverage(logs, "2026-12-14", "2026-12-20")).toEqual({
      average: 81,
      samples: 2,
    });
  });

  it("breaks same-time ties by creation order", () => {
    const d = planDateFromKey("2026-12-15");
    const logs = [
      { date: d, createdAt: new Date(10), weightKg: 79 },
      { date: d, createdAt: new Date(20), weightKg: 78.4 },
    ];
    expect(
      dailyLastWeightAverage(logs, "2026-12-15", "2026-12-15").average
    ).toBe(78.4);
  });

  it("leaves missing measurements blank", () => {
    expect(dailyLastWeightAverage([], "2026-12-14", "2026-12-20")).toEqual({
      average: null,
      samples: 0,
    });
  });
});

describe("reflection", () => {
  it("keeps known non-empty fields only", () => {
    const raw = serializeReflection({ worship: "Fajr on time", family: "  " });
    expect(parseReflection(raw)).toEqual({ worship: "Fajr on time" });
    expect(parseReflection("not json")).toEqual({});
    expect(parseReflection('{"other":"x"}')).toEqual({});
    expect(serializeReflection({})).toBeNull();
  });
});

describe("week boundaries", () => {
  it("rolls over the year on Monday–Sunday weeks", () => {
    expect(isoWeekKey("2027-01-03")).toBe("2026-W53");
    expect(mondayOfWeekKey("2026-W53")).toBe("2026-12-28");
    expect(isoWeekKey("2027-01-04")).toBe("2027-W01");
  });
});

describe("Sunday review prompt timing", () => {
  const HEL = "Europe/Helsinki";
  it("is due on Sunday from the chosen local time", () => {
    // Sunday 20 Dec 2026, 20:30 in Helsinki = 18:30 UTC.
    expect(
      reviewPromptDue(new Date("2026-12-20T18:30:00Z"), HEL, "20:30")
    ).toBe(true);
    expect(
      reviewPromptDue(new Date("2026-12-20T18:15:00Z"), HEL, "20:30")
    ).toBe(false);
    // Monday 00:10 in Helsinki is no longer Sunday.
    expect(
      reviewPromptDue(new Date("2026-12-20T22:10:00Z"), HEL, "20:30")
    ).toBe(false);
  });
});
