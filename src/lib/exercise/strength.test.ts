import { describe, expect, it } from "vitest";
import {
  bestSet,
  detectPRs,
  estimate1RM,
  exerciseHistory,
  formatSetsSummary,
  normalizeExerciseName,
  prTimeline,
  sessionVolume,
} from "./strength";

const set = (id: string, reps: number | null, weightKg: number | null) => ({
  id,
  reps,
  weightKg,
});

describe("normalizeExerciseName", () => {
  it("merges case and spacing variants", () => {
    expect(normalizeExerciseName("  Bench   Press ")).toBe("bench press");
    expect(normalizeExerciseName("bench press")).toBe("bench press");
  });
});

describe("estimate1RM", () => {
  it("uses Epley for 2–12 reps", () => {
    expect(estimate1RM(100, 5)).toBe(116.7);
  });
  it("returns the weight for a single", () => {
    expect(estimate1RM(140, 1)).toBe(140);
  });
  it("ignores unloaded or high-rep sets", () => {
    expect(estimate1RM(null, 10)).toBeNull();
    expect(estimate1RM(60, 20)).toBeNull();
    expect(estimate1RM(60, 0)).toBeNull();
  });
});

describe("sessionVolume", () => {
  it("sums reps × kg over loaded sets", () => {
    expect(
      sessionVolume([set("a", 10, 50), set("b", 8, 55), set("c", 12, null)])
    ).toBe(940);
  });
});

describe("bestSet", () => {
  it("picks the highest e1RM", () => {
    expect(bestSet([set("a", 10, 60), set("b", 3, 80)])?.id).toBe("b");
  });
  it("falls back to reps for bodyweight work", () => {
    expect(bestSet([set("a", 8, null), set("b", 12, null)])?.id).toBe("b");
  });
  it("returns null for empty sets", () => {
    expect(bestSet([set("a", null, null)])).toBeNull();
  });
});

describe("detectPRs", () => {
  const history = [set("h1", 5, 100), set("h2", 8, 90)];

  it("flags a heavier set as a weight and e1RM record", () => {
    expect(detectPRs(history, [set("s1", 5, 105)])).toEqual([
      { setId: "s1", kinds: ["e1rm", "weight"] },
    ]);
  });

  it("flags more reps at the same weight as an e1RM record only", () => {
    expect(detectPRs(history, [set("s1", 7, 100)])).toEqual([
      { setId: "s1", kinds: ["e1rm"] },
    ]);
  });

  it("does not repeat a badge for matching sets in one session", () => {
    const prs = detectPRs(history, [set("s1", 5, 105), set("s2", 5, 105)]);
    expect(prs.map(p => p.setId)).toEqual(["s1"]);
  });

  it("tracks rep records for bodyweight work", () => {
    expect(detectPRs([set("h", 10, null)], [set("s", 12, null)])).toEqual([
      { setId: "s", kinds: ["reps"] },
    ]);
  });

  it("awards nothing without history", () => {
    expect(detectPRs([], [set("s1", 5, 105)])).toEqual([]);
  });
});

describe("exerciseHistory", () => {
  it("groups by normalized name into sessions, oldest first", () => {
    const out = exerciseHistory([
      {
        workoutId: "w2",
        date: new Date("2026-02-01"),
        name: "Bench Press",
        sets: [set("b", 5, 105)],
      },
      {
        workoutId: "w1",
        date: new Date("2026-01-01"),
        name: "bench press",
        sets: [set("a", 5, 100)],
      },
      {
        workoutId: "w1",
        date: new Date("2026-01-01"),
        name: "Squat",
        sets: [],
      },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].name).toBe("Bench Press");
    expect(out[0].sessions.map(s => s.workoutId)).toEqual(["w1", "w2"]);
    expect(out[0].bestE1rm).toBe(122.5);
    expect(out[0].sessions[1].volume).toBe(525);
  });
});

describe("formatSetsSummary", () => {
  it("summarises the best set", () => {
    expect(
      formatSetsSummary([set("a", 8, 60), set("b", 8, 60), set("c", 8, 60)])
    ).toBe("3 × 8 @ 60 kg");
  });
  it("handles bodyweight and empty sessions", () => {
    expect(formatSetsSummary([set("a", 10, null)])).toBe("1 × 10");
    expect(formatSetsSummary([])).toBeNull();
  });
});

describe("prTimeline", () => {
  it("lists record sets newest first, per exercise", () => {
    const events = prTimeline([
      {
        workoutId: "w1",
        date: new Date("2026-01-01"),
        name: "Squat",
        sets: [set("a", 5, 100)],
      },
      {
        workoutId: "w2",
        date: new Date("2026-01-08"),
        name: "squat",
        sets: [set("b", 5, 110), set("c", 5, 105)],
      },
      {
        workoutId: "w3",
        date: new Date("2026-01-15"),
        name: "Squat",
        sets: [set("d", 5, 105)],
      },
    ]);
    expect(events.map(e => e.set.id)).toEqual(["b"]);
    expect(events[0].kinds).toEqual(["e1rm", "weight"]);
  });
});
