import { describe, expect, it } from "vitest";
import { compareMetric, formatDelta, formatMetricValue } from "./metrics";
import {
  buildBuckets,
  cumulative,
  seriesOf,
  splitRows,
  windowFor,
} from "./series";
import { overallScore, scoreFrom, weeklyAimRatio } from "./score";
import {
  busiestWeekday,
  changeInsight,
  longestGap,
  longestStreak,
  rankInsights,
} from "./insights";
import { parseReportRange } from "./range";
import type { Insight } from "./types";

const NOW = new Date(2026, 11, 3, 15, 0);
const d = (key: string, h = 12) =>
  new Date(`${key}T${String(h).padStart(2, "0")}:00:00`);

describe("series", () => {
  it("buckets by day and leaves future days as gaps", () => {
    const r = parseReportRange({ range: "week" }, NOW);
    const w = windowFor(r, NOW);
    expect(w.buckets).toHaveLength(7);
    const values = seriesOf(
      [d("2026-12-01"), d("2026-12-01"), d("2026-12-03")],
      w.buckets,
      x => x
    );
    expect(values).toEqual([0, 2, 0, 1, null, null, null]);
  });

  it("buckets by week starting on Monday and clips to the range", () => {
    const buckets = buildBuckets(
      d("2026-11-04", 0),
      d("2026-11-30", 23),
      "week"
    );
    expect(buckets[0].key).toBe("2026-11-04");
    expect(buckets[1].key).toBe("2026-11-09");
    expect(buckets.at(-1)!.key).toBe("2026-11-30");
  });

  it("averages to null where a bucket has no data", () => {
    const buckets = buildBuckets(
      d("2026-11-01", 0),
      d("2026-11-03", 23),
      "day"
    );
    const rows = [
      { at: d("2026-11-01"), v: 2 },
      { at: d("2026-11-01"), v: 4 },
    ];
    expect(
      seriesOf(
        rows,
        buckets,
        r => r.at,
        r => r.v,
        "avg"
      )
    ).toEqual([3, null, null]);
    expect(cumulative([1, 2, null])).toEqual([1, 3, null]);
  });

  it("splits rows into current and previous spans", () => {
    const w = windowFor(parseReportRange({ range: "week" }, NOW), NOW);
    const { cur, prev } = splitRows(
      [d("2026-12-02"), d("2026-11-24"), d("2026-11-28"), d("2026-11-01")],
      x => x,
      w
    );
    expect(cur).toHaveLength(1);
    // 28 Nov falls after the elapsed slice of last week, 1 Nov before it.
    expect(prev).toHaveLength(1);
  });
});

describe("metrics", () => {
  it("colours change by polarity", () => {
    expect(
      compareMetric({
        value: 12,
        previous: 10,
        polarity: "up",
        format: "count",
      })
    ).toMatchObject({
      direction: "up",
      tone: "good",
      pct: 20,
    });
    expect(
      compareMetric({
        value: 12,
        previous: 10,
        polarity: "down",
        format: "count",
      })?.tone
    ).toBe("bad");
    expect(
      compareMetric({
        value: 12,
        previous: 10,
        polarity: "neutral",
        format: "count",
      })?.tone
    ).toBe("neutral");
  });

  it("treats tiny changes as flat and never divides by zero", () => {
    expect(
      compareMetric({
        value: 101,
        previous: 100,
        polarity: "up",
        format: "count",
      })?.direction
    ).toBe("same");
    const fromZero = compareMetric({
      value: 5,
      previous: 0,
      polarity: "up",
      format: "count",
    });
    expect(fromZero?.pct).toBeNull();
    expect(fromZero?.delta).toBe(5);
    expect(
      compareMetric({ value: 5, polarity: "up", format: "count" })
    ).toBeNull();
  });

  it("formats percent changes as points", () => {
    const c = compareMetric({
      value: 60,
      previous: 50,
      polarity: "up",
      format: "percent",
    })!;
    expect(formatDelta(c, "percent")).toBe("+10 pts");
    expect(formatMetricValue(125, "minutes")).toBe("2h 05m");
    expect(formatMetricValue(null, "count")).toBe("–");
    expect(formatMetricValue(Number.NaN, "count")).toBe("–");
  });
});

describe("score", () => {
  it("weights and clamps ratios", () => {
    expect(
      scoreFrom([
        { ratio: 0.5, weight: 1 },
        { ratio: 2, weight: 1 },
      ])
    ).toBe(75);
    expect(scoreFrom([{ ratio: null, weight: 1 }])).toBeNull();
    expect(overallScore([80, null, 60])).toBe(70);
    expect(weeklyAimRatio(4, 7, 4)).toBe(1);
  });
});

describe("insights", () => {
  it("reports meaningful changes as wins or watch items", () => {
    const up = changeInsight("exercise", {
      id: "w",
      label: "Workouts",
      value: 6,
      previous: 4,
      format: "count",
      polarity: "up",
    });
    expect(up?.kind).toBe("win");
    expect(up?.title).toBe("Workouts up 50%");
    // Small numbers swing wildly; ignore them.
    expect(
      changeInsight("exercise", {
        id: "w",
        label: "Workouts",
        value: 2,
        previous: 1,
        format: "count",
        polarity: "up",
      })
    ).toBeNull();
  });

  it("finds streaks, gaps and weekday leans", () => {
    const active = new Set([
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
      "2026-11-09",
    ]);
    expect(longestStreak(active, d("2026-11-01", 0), d("2026-11-10", 23))).toBe(
      3
    );
    expect(longestGap(active, d("2026-11-01", 0), d("2026-11-10", 23))).toBe(4);
    const mondays = [
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
      "2026-11-04",
    ].map(k => d(k));
    expect(busiestWeekday(mondays)?.day).toBe("Monday");
  });

  it("ranks one insight per module first", () => {
    const mk = (module: Insight["module"], weight: number): Insight => ({
      id: `${module}-${weight}`,
      module,
      kind: "win",
      title: "x",
      weight,
    });
    const ranked = rankInsights(
      [mk("food", 3), mk("food", 2.5), mk("todos", 1)],
      "win",
      2
    );
    expect(ranked.map(i => i.id)).toEqual(["food-3", "todos-1"]);
  });
});
