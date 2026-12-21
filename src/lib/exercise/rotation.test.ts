import { describe, expect, it } from "vitest";
import {
  formatBudget,
  parseWeekdays,
  sessionOn,
  upcomingSessions,
  type RotationConfig,
} from "./rotation";
import {
  completedRounds,
  completedSets,
  formatPlan,
  nextSetPrefill,
} from "./session";

const config: RotationConfig = {
  weekdays: [1, 3, 5], // Mon, Wed, Fri
  anchorDate: "2026-12-14", // Monday; first session is A
  programAId: "A",
  programBId: "B",
};

const slots = (from: string, n: number) =>
  upcomingSessions(config, from, n).map(s => s.slot);

describe("A/B rotation", () => {
  it("alternates A/B/A then B/A/B on Mon/Wed/Fri", () => {
    expect(slots("2026-12-14", 6)).toEqual(["A", "B", "A", "B", "A", "B"]);
    expect(
      upcomingSessions(config, "2026-12-14", 3).map(s => s.dateKey)
    ).toEqual(["2026-12-14", "2026-12-16", "2026-12-18"]);
  });

  it("counts calendar weeks across New Year", () => {
    // Week of 28 Dec 2026 is 2 weeks after the anchor: A/B/A again.
    expect(slots("2026-12-28", 3)).toEqual(["A", "B", "A"]);
    // Week of 4 Jan 2027: B/A/B.
    expect(slots("2027-01-04", 3)).toEqual(["B", "A", "B"]);
  });

  it("is unaffected by DST changes", () => {
    const dst: RotationConfig = { ...config, anchorDate: "2026-03-23" };
    // Helsinki DST starts Sun 29 Mar 2026.
    expect(upcomingSessions(dst, "2026-03-23", 6).map(s => s.slot)).toEqual([
      "A",
      "B",
      "A",
      "B",
      "A",
      "B",
    ]);
  });

  it("never doubles up after a skipped Wednesday", () => {
    // Wednesday's B is missed; Friday keeps its own A, and only one session
    // is scheduled per training day.
    expect(sessionOn(config, "2026-12-16")?.slot).toBe("B");
    expect(sessionOn(config, "2026-12-18")?.slot).toBe("A");
    expect(sessionOn(config, "2026-12-17")).toBeNull(); // Thursday: rest
  });

  it("works before the anchor week too", () => {
    expect(slots("2026-12-07", 3)).toEqual(["B", "A", "B"]);
  });

  it("parses weekdays Monday-first and ignores junk", () => {
    expect(parseWeekdays("5,1,0,3,x,9,1")).toEqual([1, 3, 5, 0]);
  });

  it("formats the time budget", () => {
    expect(formatBudget({ warmupMin: 5, workMin: 20, cooldownMin: 5 })).toBe(
      "Warm-up 5 · Work 20 · Cool-down 5 (30 min)"
    );
  });
});

describe("per-side and timed sets", () => {
  it("describes 20 seconds per hand and 8 reps per arm", () => {
    expect(formatPlan(3, null, 20, true)).toBe("3 × 20 s per side");
    expect(formatPlan(3, 8, null, true)).toBe("3 × 8 per side");
    expect(formatPlan(3, 10)).toBe("3 × 10");
  });

  it("prefills the timed target and alternates sides", () => {
    expect(nextSetPrefill([], null, 20, true)).toEqual({
      reps: "",
      weightKg: "",
      durationSec: "20",
      side: "left",
    });
    const left = { reps: null, weightKg: null, durationSec: 20, side: "left" };
    expect(nextSetPrefill([left], null, 20, true).side).toBe("right");
  });

  it("never assumes a weight for bodyweight movements", () => {
    const pushup = { reps: 12, weightKg: null, durationSec: null };
    expect(nextSetPrefill([pushup], 12).weightKg).toBe("");
  });

  it("counts a per-side set once both sides are logged", () => {
    const sets = [{ side: "left" }, { side: "right" }, { side: "left" }];
    expect(completedSets(sets, true)).toBe(1);
    expect(completedSets(sets, false)).toBe(3);
    expect(
      completedRounds([
        { sets, perSide: true },
        { sets: [{ side: null }, { side: null }], perSide: false },
      ])
    ).toBe(1);
  });
});
