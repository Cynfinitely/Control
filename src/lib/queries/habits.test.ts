import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  createTestDatabase,
  sqliteClientAvailable,
} from "@/lib/isolation/test-db";

describe.skipIf(!sqliteClientAvailable())("habit storage", () => {
  let prisma: PrismaClient;
  let mod: typeof import("./habits");
  let local: typeof import("@/lib/local-date");
  let cleanup = () => {};
  let me = "";
  let you = "";
  let bread = "";
  let gym = "";

  beforeAll(async () => {
    ({ cleanup } = createTestDatabase("habits"));
    ({ prisma } = await import("@/lib/db"));
    mod = await import("./habits");
    local = await import("@/lib/local-date");
    me = (
      await prisma.user.create({ data: { email: "me@t", passwordHash: "x" } })
    ).id;
    you = (
      await prisma.user.create({ data: { email: "you@t", passwordHash: "x" } })
    ).id;
    bread = (
      await prisma.habit.create({ data: { userId: me, name: "Bread-free" } })
    ).id;
    gym = (
      await prisma.habit.create({
        data: {
          userId: me,
          name: "Exercised",
          source: "exercise",
          sortOrder: 1,
        },
      })
    ).id;
    await prisma.workout.create({
      data: {
        userId: me,
        name: "Gym",
        date: local.planDateFromKey("2026-12-15"),
      },
    });
  }, 120_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    cleanup();
  });

  it("simultaneous edits keep one row with the last value", async () => {
    await Promise.all([
      mod.writeHabitEntry(me, bread, "2026-12-14", "yes"),
      mod.writeHabitEntry(me, bread, "2026-12-14", "no"),
      mod.writeHabitEntry(me, bread, "2026-12-14", "yes"),
    ]);
    const rows = await prisma.habitEntry.findMany({
      where: { userId: me, habitId: bread, dateKey: "2026-12-14" },
    });
    expect(rows).toHaveLength(1);
  });

  it("corrects and clears past dates", async () => {
    await mod.writeHabitEntry(me, bread, "2026-12-15", "no");
    await mod.writeHabitEntry(me, bread, "2026-12-15", "yes");
    await mod.writeHabitEntry(me, bread, "2026-12-16", "no");
    await mod.writeHabitEntry(me, bread, "2026-12-16", null);
    const [row] = await mod.getHabitGrid(me, "2026-12-15", "2026-12-16");
    expect(row.days).toEqual({ "2026-12-15": "yes", "2026-12-16": "unlogged" });
  });

  it("reuses exercise data instead of asking twice", async () => {
    expect(await mod.writeHabitEntry(me, gym, "2026-12-15", "no")).toBe(
      "derived"
    );
    const grid = await mod.getHabitGrid(me, "2026-12-14", "2026-12-20");
    const ex = grid.find(h => h.id === gym)!;
    expect(ex.days["2026-12-15"]).toBe("yes");
    expect(ex.counts).toEqual({ yes: 1, no: 0, unlogged: 6 });
  });

  it("keeps history after archiving", async () => {
    await prisma.habit.update({
      where: { id: bread },
      data: { archivedAt: new Date() },
    });
    expect(
      (await mod.getHabitGrid(me, "2026-12-14", "2026-12-20")).map(h => h.id)
    ).toEqual([gym]);
    const all = await mod.getHabitGrid(me, "2026-12-14", "2026-12-20", {
      includeArchived: true,
    });
    // 14 Dec (concurrent writes, last one wins) and 15 Dec are answered.
    expect(all.find(h => h.id === bread)?.counts.unlogged).toBe(5);
    await prisma.habit.update({
      where: { id: bread },
      data: { archivedAt: null },
    });
  });

  it("never reads or writes another account's habits", async () => {
    expect(await mod.writeHabitEntry(you, bread, "2026-12-17", "yes")).toBe(
      "not-found"
    );
    expect(await mod.getHabitGrid(you, "2026-12-14", "2026-12-20")).toEqual([]);
    const yours = await prisma.habit.create({
      data: { userId: you, name: "Mine" },
    });
    await mod.writeHabitEntry(you, yours.id, "2026-12-14", "no");
    const mine = await mod.getHabitGrid(me, "2026-12-14", "2026-12-14");
    expect(mine.map(h => h.name)).not.toContain("Mine");
  });
});
