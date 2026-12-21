import { describe, expect, it } from "vitest";
import {
  coveragePct,
  derivedState,
  formatCounts,
  weeklyCounts,
  type HabitState,
} from "./habits";
import { eachDateKey, localDateKey } from "./local-date";

describe("habit states", () => {
  const week = eachDateKey("2026-12-14", "2026-12-20");

  it("counts yes, no and unlogged separately (missing days stay unlogged)", () => {
    const answers: Record<string, HabitState> = {
      "2026-12-14": "yes",
      "2026-12-15": "yes",
      "2026-12-16": "no",
      "2026-12-18": "yes",
      "2026-12-19": "yes",
    };
    const counts = weeklyCounts(week, d => answers[d] ?? "unlogged");
    expect(counts).toEqual({ yes: 4, no: 1, unlogged: 2 });
    expect(formatCounts(counts)).toBe("4 yes, 1 no, 2 unlogged");
    expect(coveragePct(counts)).toBe(71);
  });

  it("derives exercise from logged workouts; a rest day is not a no", () => {
    const data = {
      workoutDays: new Set(["2026-12-14"]),
      prayerDays: new Map(),
    };
    expect(derivedState("exercise", "2026-12-14", data)).toBe("yes");
    expect(derivedState("exercise", "2026-12-15", data)).toBe("unlogged");
  });

  it("derives prayer: all five on time is yes, any missed is no", () => {
    const data = {
      workoutDays: new Set<string>(),
      prayerDays: new Map([
        ["2026-12-14", { onTime: 5, missed: 0 }],
        ["2026-12-15", { onTime: 4, missed: 1 }],
        ["2026-12-16", { onTime: 3, missed: 0 }],
      ]),
    };
    expect(derivedState("prayer", "2026-12-14", data)).toBe("yes");
    expect(derivedState("prayer", "2026-12-15", data)).toBe("no");
    expect(derivedState("prayer", "2026-12-16", data)).toBe("unlogged");
    expect(derivedState("prayer", "2026-12-17", data)).toBe("unlogged");
  });

  it("answers land on the user's local date at a timezone boundary", () => {
    // 23:30 UTC on Sunday is already Monday in Helsinki.
    const now = new Date("2026-12-20T23:30:00Z");
    expect(localDateKey(now, "Europe/Helsinki")).toBe("2026-12-21");
    expect(localDateKey(now, "America/New_York")).toBe("2026-12-20");
  });
});
