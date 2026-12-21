import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  createTestDatabase,
  sqliteClientAvailable,
} from "@/lib/isolation/test-db";

let currentUserId = "";

vi.mock("@/lib/auth", () => ({
  auth: async () => ({ user: { id: currentUserId, role: "user" } }),
}));
vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => unknown) => fn,
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

describe.skipIf(!sqliteClientAvailable())("weekly review summary", () => {
  let prisma: PrismaClient;
  let mod: typeof import("./review-summary");
  let local: typeof import("./local-date");
  let cleanup = () => {};
  let me = "";
  let other = "";

  beforeAll(async () => {
    ({ cleanup } = createTestDatabase("review-summary"));
    ({ prisma } = await import("@/lib/db"));
    mod = await import("./review-summary");
    local = await import("./local-date");
    me = (
      await prisma.user.create({
        data: {
          email: "me@t",
          passwordHash: "x",
          reviewPromptTime: "20:30",
          timezone: "Europe/Helsinki",
        },
      })
    ).id;
    other = (
      await prisma.user.create({ data: { email: "o@t", passwordHash: "x" } })
    ).id;
    const d = local.planDateFromKey;
    // Week of 28 Dec 2026 – 3 Jan 2027 (crosses the year).
    await prisma.workout.createMany({
      data: [
        { userId: me, name: "Gym", activityType: "gym", date: d("2026-12-28") },
        { userId: me, name: "Gym", activityType: "gym", date: d("2027-01-02") },
        {
          userId: me,
          name: "Walk",
          activityType: "walk",
          durationMin: 40,
          date: d("2026-12-30"),
        },
        {
          userId: me,
          name: "Walk",
          activityType: "walk",
          durationMin: 25,
          date: d("2027-01-03"),
        },
        { userId: me, name: "Old", activityType: "gym", date: d("2026-12-27") },
        {
          userId: other,
          name: "Theirs",
          activityType: "gym",
          date: d("2026-12-29"),
        },
      ],
    });
    await prisma.bodyWeightLog.createMany({
      data: [
        { userId: me, weightKg: 82, date: d("2026-12-22") },
        { userId: me, weightKg: 81, date: d("2026-12-29") },
        {
          userId: me,
          weightKg: 80,
          date: new Date(d("2026-12-29").getTime() + 3600_000),
        },
        { userId: other, weightKg: 120, date: d("2026-12-29") },
      ],
    });
    const habit = await prisma.habit.create({
      data: { userId: me, name: "No sugar" },
    });
    await prisma.habitEntry.create({
      data: {
        userId: me,
        habitId: habit.id,
        dateKey: "2026-12-28",
        value: "yes",
      },
    });
  }, 120_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    cleanup();
  });

  it("summarizes a week across New Year with only the account's data", async () => {
    const s = await mod.loadWeekSummary(me, "2026-12-28", "2027-01-03", []);
    expect(s.exercise).toEqual({ strengthSessions: 2, walkingMinutes: 65 });
    expect(s.weight).toEqual({
      current: { average: 80, samples: 1 },
      previous: { average: 82, samples: 1 },
    });
    expect(s.habits?.habits[0].counts).toEqual({ yes: 1, no: 0, unlogged: 6 });
    expect(s.youtube).toEqual({
      productionMinutes: 0,
      releases: 0,
      subscriberChange: null,
    });
  });

  it("counts a partial week only up to today", async () => {
    const s = await mod.loadWeekSummary(me, "2026-12-28", "2026-12-29", []);
    expect(s.habits?.habits[0].counts).toEqual({ yes: 1, no: 0, unlogged: 1 });
  });

  it("leaves out switched-off modules", async () => {
    const s = await mod.loadWeekSummary(me, "2026-12-28", "2027-01-03", [
      "exercise",
      "habits",
      "youtube",
    ]);
    expect(s).toMatchObject({
      exercise: null,
      weight: null,
      habits: null,
      youtube: null,
    });
  });

  it("repeated saves keep notes, steps and the other user's review apart", async () => {
    const actions = await import("@/app/dashboard/review/actions");
    currentUserId = me;
    const weekKey = "2026-W53";
    await actions.saveReviewNotes(form({ weekKey, notes: "Good week" }));
    await actions.toggleReviewStep(form({ weekKey, step: "goals", done: "1" }));
    for (let i = 0; i < 3; i++) {
      const res = await actions.saveReflection(
        form({
          weekKey,
          worship: `Try ${i}`,
          nextAdjustment: "Walk after lunch",
        })
      );
      expect(res.ok).toBe(true);
    }
    const row = await prisma.weeklyReview.findUniqueOrThrow({
      where: { userId_weekKey: { userId: me, weekKey } },
    });
    expect(row.notes).toBe("Good week");
    expect(row.completedSteps).toBe("goals");
    expect(mod.parseReflection(row.reflection)).toEqual({ worship: "Try 2" });
    expect(row.nextAdjustment).toBe("Walk after lunch");
    expect(await prisma.weeklyReview.count({ where: { userId: other } })).toBe(
      0
    );
  });

  it("prompts once on Sunday evening and skips a completed review", async () => {
    const { processReviewPrompts } = await import("./reminders/review-prompt");
    const sunday = new Date("2027-01-03T18:45:00Z"); // 20:45 Helsinki
    expect(await processReviewPrompts(sunday)).toEqual({ created: 1 });
    expect(await processReviewPrompts(sunday)).toEqual({ created: 0 });
    const n = await prisma.notification.findMany({ where: { userId: me } });
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({
      href: "/dashboard/review",
      sourceType: "review",
    });

    await prisma.weeklyReview.create({
      data: { userId: me, weekKey: "2027-W01", completedAt: new Date() },
    });
    const nextSunday = new Date("2027-01-10T18:45:00Z");
    expect(await processReviewPrompts(nextSunday)).toEqual({ created: 0 });
  });
});
