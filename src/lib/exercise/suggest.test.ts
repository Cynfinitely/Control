import { describe, expect, it } from "vitest";
import { filterNames, rankExerciseNames } from "./suggest";

const now = new Date("2026-06-01T00:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

describe("rankExerciseNames", () => {
  it("puts recent, frequent names first and merges variants", () => {
    const out = rankExerciseNames(
      [
        { name: "Old lift", date: daysAgo(200) },
        { name: "Old lift", date: daysAgo(190) },
        { name: "squat", date: daysAgo(10) },
        { name: "Squat ", date: daysAgo(3) },
        { name: "Curl", date: daysAgo(5) },
      ],
      now,
      ["Squat", "Plank"]
    );
    expect(out).toEqual(["Squat", "Curl", "Old lift", "Plank"]);
  });
});

describe("filterNames", () => {
  const names = ["Bench press", "Incline bench press", "Squat", "Front squat"];
  it("ranks prefix, then word, then substring matches", () => {
    expect(filterNames(names, "squ")).toEqual(["Squat", "Front squat"]);
    expect(filterNames(names, "bench")).toEqual([
      "Bench press",
      "Incline bench press",
    ]);
  });
  it("hides an exact match and returns all for an empty query", () => {
    expect(filterNames(names, "squat")).toEqual(["Front squat"]);
    expect(filterNames(names, "")).toHaveLength(4);
  });
});
