import { describe, expect, it } from "vitest";
import {
  formatMinutes,
  groupByWeek,
  weekStreak,
  weeklyBuckets,
} from "./overview";

// Local-time dates, matching how startOfWeek buckets.
const d = (y: number, m: number, day: number) => new Date(y, m - 1, day, 12);
// Wednesday 10 June 2026
const now = d(2026, 6, 10);

describe("weeklyBuckets", () => {
  it("buckets workouts into Monday-start weeks, oldest first", () => {
    const out = weeklyBuckets(
      [
        { date: d(2026, 6, 8), durationMin: 30 },
        { date: d(2026, 6, 8), durationMin: 20 },
        { date: d(2026, 6, 3), durationMin: 45, distanceM: 5000 },
        { date: d(2026, 5, 1), durationMin: 60 },
      ],
      now,
      3
    );
    expect(out.map(b => b.count)).toEqual([0, 1, 2]);
    expect(out[2].minutes).toBe(50);
    expect(out[2].activeDays).toBe(1);
    expect(out[1].distanceKm).toBe(5);
    expect(out[2].start.getDay()).toBe(1);
  });
});

describe("weekStreak", () => {
  const b = (count: number) => ({
    start: now,
    count,
    minutes: 0,
    distanceKm: 0,
    activeDays: 0,
  });
  it("does not break on an unfinished current week", () => {
    expect(weekStreak([b(1), b(2), b(1), b(0)])).toBe(3);
  });
  it("counts the current week once it qualifies", () => {
    expect(weekStreak([b(0), b(2), b(1)])).toBe(2);
  });
  it("respects a minimum", () => {
    expect(weekStreak([b(3), b(3), b(1)], 3)).toBe(2);
  });
});

describe("groupByWeek", () => {
  it("groups newest-first items by week", () => {
    const out = groupByWeek([
      { date: d(2026, 6, 9), durationMin: 30 },
      { date: d(2026, 6, 8), durationMin: null },
      { date: d(2026, 6, 4), durationMin: 10 },
    ]);
    expect(out.map(g => g.count)).toEqual([2, 1]);
    expect(out[0].minutes).toBe(30);
  });
});

describe("formatMinutes", () => {
  it("formats hours and minutes", () => {
    expect(formatMinutes(45)).toBe("45 min");
    expect(formatMinutes(60)).toBe("1 h");
    expect(formatMinutes(135)).toBe("2 h 15 min");
  });
});
