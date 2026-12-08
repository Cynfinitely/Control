import { describe, expect, it } from "vitest";
import { parseReportRange } from "../range";
import { windowFor } from "../series";
import { buildOverview } from "../index";
import type { ModuleReport } from "../types";
import { summarizeTodos } from "./todos";
import { summarizeFood } from "./food";
import { summarizeExercise } from "./exercise";
import { summarizeReligious } from "./religious";
import { summarizeBudget } from "./budget";
import { summarizeJournal } from "./journal";
import { summarizeMigraine } from "./migraine";
import { summarizeWork } from "./work";
import { summarizePlan, summarizeReview } from "./routines";

// Wednesday 3 Dec 2026; "last 7 days" = 27 Nov – 3 Dec, previous = 20–26 Nov.
const NOW = new Date(2026, 11, 3, 15, 0);
const w = windowFor(parseReportRange({ range: "7d" }, NOW), NOW);
const at = (key: string, h = 12) =>
  new Date(`${key}T${String(h).padStart(2, "0")}:00:00`);
const metric = (r: ModuleReport, id: string) =>
  [...r.headline, ...r.details].find(m => m.id === id)!;

function noBadNumbers(r: ModuleReport) {
  const json = JSON.stringify(r, (_k, v) =>
    typeof v === "number" && !Number.isFinite(v) ? "BAD" : v
  );
  expect(json).not.toContain("BAD");
}

describe("module summaries", () => {
  it("todos: completion, on-time rate and overdue", () => {
    const r = summarizeTodos(
      [
        {
          createdAt: at("2026-11-28"),
          completedAt: at("2026-11-29"),
          dueDate: at("2026-11-30", 0),
        },
        {
          createdAt: at("2026-11-28"),
          completedAt: at("2026-12-02"),
          dueDate: at("2026-11-30", 0),
        },
        { createdAt: at("2026-11-29"), completedAt: null, dueDate: null },
        {
          createdAt: at("2026-11-21"),
          completedAt: at("2026-11-22"),
          dueDate: null,
        },
      ],
      { overdue: 2, backlog: 5 },
      w
    );
    expect(metric(r, "completed")).toMatchObject({ value: 2, previous: 1 });
    expect(metric(r, "completion-rate").value).toBe(67);
    expect(metric(r, "on-time").value).toBe(50);
    expect(r.score).toBe(60); // 0.6 * 0.667 + 0.4 * 0.5
    expect(r.insights.some(i => i.id === "todos:overdue")).toBe(true);
    expect(r.charts[0].kind).toBe("bars");
    noBadNumbers(r);
  });

  it("food: days logged, averages, target adherence and macro split", () => {
    const entry = (key: string, calories: number, protein: number) => ({
      name: "Meal",
      meal: "lunch",
      items: null,
      date: at(key),
      eatenAt: null,
      defaultMealId: null,
      calories,
      protein,
      carbs: 50,
      fat: 20,
    });
    const r = summarizeFood(
      [entry("2026-11-28", 2000, 100), entry("2026-11-29", 1500, 60)],
      [{ date: at("2026-11-28"), glasses: 7 }],
      { calories: 2000, protein: 120 },
      w,
      "Europe/Istanbul"
    );
    expect(metric(r, "days-logged").value).toBe(29);
    expect(metric(r, "kcal").value).toBe(1750);
    expect(metric(r, "on-target").value).toBe(1);
    expect(metric(r, "days-logged").previous).toBeNull();
    expect(r.insights.some(i => i.id === "food:protein-low")).toBe(true);
    expect(r.charts.map(c => c.kind)).toEqual(["trend", "split"]);
    noBadNumbers(r);
  });

  it("exercise: active days against the weekly aim and weight change", () => {
    const r = summarizeExercise(
      ["2026-11-27", "2026-11-28", "2026-11-30", "2026-12-01"].map(k => ({
        date: at(k),
        activityType: k === "2026-11-28" ? "walk" : "gym",
        durationMin: 45,
        distanceM: k === "2026-11-28" ? 4000 : null,
        sets: 12,
        volumeKg: k === "2026-11-28" ? 0 : 1000,
      })),
      [
        { date: at("2026-11-27"), weightKg: 80 },
        { date: at("2026-12-03"), weightKg: 79.2 },
      ],
      w,
      [at("2026-11-30"), at("2026-11-21")]
    );
    expect(metric(r, "volume").value).toBe(3000);
    expect(metric(r, "prs").value).toBe(1);
    expect(metric(r, "prs").previous).toBe(1);
    expect(r.insights.some(i => i.id === "exercise:prs")).toBe(true);
    expect(metric(r, "active-days").value).toBe(4);
    expect(r.score).toBe(100);
    expect(metric(r, "sets").value).toBe(36);
    expect(metric(r, "weight").value).toBeCloseTo(-0.8);
    expect(r.insights.some(i => i.id === "exercise:aim")).toBe(true);
    noBadNumbers(r);
  });

  it("religious: on-time share, full-day streak and most-missed prayer", () => {
    const prayers = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
    const rows = ["2026-11-27", "2026-11-28", "2026-11-29"].flatMap(k =>
      prayers.map(p => ({ date: at(k, 0), prayer: p, status: "ontime" }))
    );
    rows.push(
      { date: at("2026-11-30", 0), prayer: "fajr", status: "missed" },
      { date: at("2026-12-01", 0), prayer: "fajr", status: "missed" }
    );
    const r = summarizeReligious(
      {
        prayers: rows,
        qazaFulfilled: [at("2026-11-30")],
        dhikr: [],
        quran: [{ date: at("2026-11-28"), pagesRead: 10 }],
        fasts: [],
        qazaPending: 40,
        quranPage: 302,
        khatms: 1,
      },
      w
    );
    expect(metric(r, "on-time").value).toBe(43); // 15 of 35
    expect(metric(r, "streak").value).toBe(3);
    expect(r.insights.find(i => i.id === "religious:missed")?.title).toBe(
      "Fajr is missed most often"
    );
    noBadNumbers(r);
  });

  it("budget: totals, savings score and the category that grew", () => {
    const tx = (
      key: string,
      type: string,
      cents: number,
      cat: string | null
    ) => ({
      type,
      amountCents: cents,
      date: at(key),
      categoryId: cat,
      deletedAt: null,
    });
    const r = summarizeBudget(
      [
        tx("2026-11-28", "income", 300000, null),
        tx("2026-11-29", "expense", 60000, "food"),
        tx("2026-11-30", "expense", 30000, null),
        tx("2026-11-22", "expense", 20000, "food"),
      ],
      [{ id: "food", name: "Groceries" }],
      w
    );
    expect(metric(r, "net").value).toBe(210000);
    expect(metric(r, "savings-rate").value).toBe(70);
    expect(r.score).toBe(100);
    expect(r.insights.find(i => i.id === "budget:category")?.title).toBe(
      "Groceries spending up 200%"
    );
    const ranked = r.charts.find(c => c.kind === "ranked");
    expect(ranked && ranked.kind === "ranked" && ranked.items[0].label).toBe(
      "Groceries"
    );
    noBadNumbers(r);
  });

  it("journal, migraine and work summaries", () => {
    const j = summarizeJournal(
      [
        { date: at("2026-11-28", 0), mood: 4, wins: "Shipped", blockers: null },
        { date: at("2026-11-29", 0), mood: 2, wins: "", blockers: "Tired" },
        { date: at("2026-11-21", 0), mood: 2, wins: null, blockers: null },
      ],
      w
    );
    expect(metric(j, "mood")).toMatchObject({ value: 3, previous: 2 });
    expect(metric(j, "wins").value).toBe(1);

    const m = summarizeMigraine(
      [{ date: at("2026-11-28", 0), pain: 8, durationMin: 120 }],
      w
    );
    expect(metric(m, "severe").value).toBe(1);
    expect(m.score).toBe(86); // 6 of 7 days migraine-free
    expect(m.activeDays).toEqual([]);

    const wk = summarizeWork(
      [at("2026-11-28", 0)],
      [
        { day: at("2026-11-28", 0), status: "done" },
        { day: at("2026-11-28", 0), status: "open" },
        { day: at("2026-11-28", 0), status: "skipped" },
      ],
      w
    );
    expect(metric(wk, "rate").value).toBe(50);
    noBadNumbers(j);
    noBadNumbers(m);
    noBadNumbers(wk);
  });

  it("plan and review", () => {
    const p = summarizePlan(
      [
        { day: at("2026-11-28", 0), status: "done" },
        { day: at("2026-11-28", 0), status: "planned" },
      ],
      w
    );
    expect(metric(p, "done-rate").value).toBe(50);
    const rv = summarizeReview([at("2026-11-30")], w);
    expect(rv.score).toBe(100);
  });

  it("handles a span with no data without NaN or Infinity", () => {
    const empty = [
      summarizeTodos([], { overdue: 0, backlog: 0 }, w),
      summarizeFood([], [], null, w, "UTC"),
      summarizeExercise([], [], w),
      summarizeBudget([], [], w),
      summarizeJournal([], w),
      summarizeWork([], [], w),
    ];
    for (const r of empty) {
      expect(r.hasData).toBe(false);
      noBadNumbers(r);
    }
  });
});

describe("buildOverview", () => {
  it("averages module scores and counts activity per day", () => {
    const a = summarizeExercise(
      [
        {
          date: at("2026-11-30"),
          activityType: "gym",
          durationMin: 30,
          distanceM: null,
          sets: 3,
        },
      ],
      [],
      w
    );
    const b = summarizeJournal(
      [{ date: at("2026-11-30", 0), mood: 3, wins: null, blockers: null }],
      w
    );
    const o = buildOverview([a, b], w.from, w.end);
    expect(o.activity).toHaveLength(7);
    expect(o.activity.find(d => d.date === "2026-11-30")?.count).toBe(2);
    expect(o.score).toBe(Math.round((a.score! + b.score!) / 2));
  });
});
