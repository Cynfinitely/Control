import { describe, expect, it } from "vitest";
import {
  bmi,
  bmiCategory,
  changeTone,
  etaToGoal,
  formatSigned,
  goalProgress,
  latestBySite,
  movingAverage,
  normalizeSite,
  trendPerWeek,
  weightAt,
} from "./body";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const p = (date: string, weightKg: number) => ({ date: d(date), weightKg });

describe("movingAverage", () => {
  it("averages over a trailing 7-day window", () => {
    const out = movingAverage([
      p("2026-01-01", 80),
      p("2026-01-04", 82),
      p("2026-01-07", 81),
      p("2026-01-08", 79),
    ]);
    expect(out.map(o => o.weightKg)).toEqual([80, 81, 81, 80.67]);
  });
});

describe("trendPerWeek", () => {
  it("returns the slope in kg per week", () => {
    expect(trendPerWeek([p("2026-01-01", 80), p("2026-01-15", 79)])).toBe(-0.5);
  });
  it("needs the minimum span", () => {
    const pts = [p("2026-01-01", 80), p("2026-01-03", 79)];
    expect(trendPerWeek(pts, 10)).toBeNull();
    expect(trendPerWeek(pts)).toBe(-3.5);
  });
  it("is null with too little data", () => {
    expect(trendPerWeek([p("2026-01-01", 80)])).toBeNull();
    expect(trendPerWeek([p("2026-01-01", 80), p("2026-01-01", 81)])).toBeNull();
  });
});

describe("etaToGoal", () => {
  const from = d("2026-01-01");
  it("projects the date at the current rate", () => {
    expect(etaToGoal(80, 78, -0.5, from)?.toISOString().slice(0, 10)).toBe(
      "2026-01-29"
    );
  });
  it("is null when trending away or already there", () => {
    expect(etaToGoal(80, 78, 0.5, from)).toBeNull();
    expect(etaToGoal(78, 78, -0.5, from)).toBeNull();
    expect(etaToGoal(80, 78, null, from)).toBeNull();
  });
});

describe("goalProgress", () => {
  it("is clamped to 0–100", () => {
    expect(goalProgress(90, 85, 80)).toBe(50);
    expect(goalProgress(90, 92, 80)).toBe(0);
    expect(goalProgress(90, 79, 80)).toBe(100);
    expect(goalProgress(60, 65, 70)).toBe(50);
  });
});

describe("changeTone", () => {
  it("follows the goal direction", () => {
    expect(changeTone(-1, 85, 80)).toBe("good");
    expect(changeTone(1, 85, 80)).toBe("bad");
    expect(changeTone(1, 60, 70)).toBe("good");
  });
  it("is neutral without a goal", () => {
    expect(changeTone(-1, 85, null)).toBe("neutral");
  });
});

describe("bmi", () => {
  it("computes and categorises", () => {
    expect(bmi(70, 175)).toBe(22.9);
    expect(bmiCategory(22.9)).toBe("Healthy");
    expect(bmiCategory(31)).toBe("Obese");
    expect(bmi(70, null)).toBeNull();
  });
});

describe("weightAt", () => {
  it("returns the latest entry on or before the cutoff", () => {
    const pts = [p("2026-01-01", 80), p("2026-01-05", 79), p("2026-01-10", 78)];
    expect(weightAt(pts, 7, d("2026-01-12"))?.weightKg).toBe(79);
    expect(weightAt(pts, 30, d("2026-01-12"))).toBeNull();
  });
});

describe("normalizeSite", () => {
  it("folds aliases, case, units and sides", () => {
    expect(normalizeSite("Waist")).toBe("waist");
    expect(normalizeSite("waist cm")).toBe("waist");
    expect(normalizeSite("Belly")).toBe("waist");
    expect(normalizeSite("Left bicep")).toBe("arm left");
    expect(normalizeSite("Arm (R)")).toBe("arm right");
  });
});

describe("latestBySite", () => {
  it("summarises per site in preset order", () => {
    const rows = [
      { id: "1", label: "Waist", valueCm: 90, date: d("2026-01-01") },
      { id: "2", label: "waist", valueCm: 88, date: d("2026-02-01") },
      { id: "3", label: "chest", valueCm: 100, date: d("2026-01-01") },
    ];
    const out = latestBySite(rows);
    expect(out.map(s => s.key)).toEqual(["waist", "chest"]);
    expect(out[0].latest.valueCm).toBe(88);
    expect(out[0].previous?.valueCm).toBe(90);
    expect(out[0].series).toEqual([90, 88]);
  });
});

describe("formatSigned", () => {
  it("formats signed deltas", () => {
    expect(formatSigned(1.24, "kg")).toBe("+1.2 kg");
    expect(formatSigned(-0.5, "cm")).toBe("−0.5 cm");
    expect(formatSigned(0, "kg")).toBe("±0 kg");
  });
});
