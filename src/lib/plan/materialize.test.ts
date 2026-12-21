import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  createTestDatabase,
  sqliteClientAvailable,
} from "@/lib/isolation/test-db";

describe.skipIf(!sqliteClientAvailable())("ensureDayMaterialized", () => {
  let prisma: PrismaClient;
  let mod: typeof import("./materialize");
  let local: typeof import("@/lib/local-date");
  let cleanup = () => {};
  let alice = "";
  let bob = "";
  let workday = "";
  let tuesday = "";

  beforeAll(async () => {
    ({ cleanup } = createTestDatabase("materialize"));
    ({ prisma } = await import("@/lib/db"));
    mod = await import("./materialize");
    local = await import("@/lib/local-date");

    alice = (
      await prisma.user.create({
        data: {
          email: "alice@test.local",
          passwordHash: "x",
          timezone: "Europe/Helsinki",
          planAutoApply: true,
        },
      })
    ).id;
    bob = (
      await prisma.user.create({
        data: {
          email: "bob@test.local",
          passwordHash: "x",
          planAutoApply: true,
        },
      })
    ).id;

    const mk = async (name: string, titles: string[]) =>
      (
        await prisma.planTemplate.create({
          data: {
            userId: alice,
            name,
            blocks: {
              create: titles.map((title, i) => ({
                title,
                startTime: `0${8 + i}:00`,
                endTime: `0${8 + i}:30`,
              })),
            },
          },
        })
      ).id;
    workday = await mk("Workday", ["Deep work", "Email"]);
    tuesday = await mk("Tuesday", ["Team event"]);
    for (const weekday of [1, 3, 4, 5])
      await prisma.planTemplateSchedule.create({
        data: { userId: alice, weekday, templateId: workday },
      });
    await prisma.planTemplateSchedule.create({
      data: { userId: alice, weekday: 2, templateId: tuesday },
    });
  }, 120_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    cleanup();
  });

  const blocksOn = (userId: string, key: string) =>
    prisma.planBlock.findMany({
      where: { userId, deletedAt: null, planDate: local.storedDayRange(key) },
    });

  it("fills an empty scheduled day once", async () => {
    const res = await mod.ensureDayMaterialized(alice, "2027-01-05"); // Tue
    expect(res).toMatchObject({ status: "created", templateId: tuesday });
    expect(await blocksOn(alice, "2027-01-05")).toHaveLength(1);

    const again = await mod.ensureDayMaterialized(alice, "2027-01-05");
    expect(again).toEqual({
      status: "skipped",
      reason: "already-materialized",
    });
    expect(await blocksOn(alice, "2027-01-05")).toHaveLength(1);
  });

  it("never duplicates under concurrent requests", async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        mod.ensureDayMaterialized(alice, "2027-01-04")
      )
    );
    expect(results.filter(r => r.status === "created")).toHaveLength(1);
    expect(await blocksOn(alice, "2027-01-04")).toHaveLength(2);
  });

  it("does not refill a day that was cleared on purpose", async () => {
    await mod.ensureDayMaterialized(alice, "2027-01-06");
    await prisma.planBlock.updateMany({
      where: { userId: alice, planDate: local.storedDayRange("2027-01-06") },
      data: { deletedAt: new Date() },
    });
    await mod.markDayCleared(alice, "2027-01-06");
    const res = await mod.ensureDayMaterialized(alice, "2027-01-06");
    expect(res).toEqual({ status: "skipped", reason: "cleared" });
    expect(await blocksOn(alice, "2027-01-06")).toHaveLength(0);
  });

  it("leaves hand-planned and edited days alone", async () => {
    await prisma.planBlock.create({
      data: {
        userId: alice,
        planDate: local.planDateFromKey("2027-01-07"),
        title: "My own plan",
        startTime: "10:00",
        endTime: "11:00",
        status: "done",
      },
    });
    const res = await mod.ensureDayMaterialized(alice, "2027-01-07");
    expect(res).toEqual({ status: "skipped", reason: "has-blocks" });
  });

  it("respects a day-off override and a deleted template", async () => {
    await prisma.planDateOverride.create({
      data: {
        userId: alice,
        startDate: "2027-01-11",
        endDate: "2027-01-12",
        dayOff: true,
      },
    });
    expect(await mod.ensureDayMaterialized(alice, "2027-01-12")).toEqual({
      status: "skipped",
      reason: "day-off",
    });
    // Return to work after the leave.
    expect((await mod.ensureDayMaterialized(alice, "2027-01-13")).status).toBe(
      "created"
    );

    const temp = await prisma.planTemplate.create({
      data: { userId: alice, name: "Temp" },
    });
    await prisma.planTemplateSchedule.upsert({
      where: { userId_weekday: { userId: alice, weekday: 6 } },
      create: { userId: alice, weekday: 6, templateId: temp.id },
      update: { templateId: temp.id },
    });
    await prisma.planTemplate.delete({ where: { id: temp.id } });
    expect(await mod.ensureDayMaterialized(alice, "2027-01-16")).toEqual({
      status: "skipped",
      reason: "no-template",
    });
  });

  it("does nothing when automation is off", async () => {
    await prisma.user.update({
      where: { id: alice },
      data: { planAutoApply: false },
    });
    expect(await mod.ensureDayMaterialized(alice, "2027-01-18")).toEqual({
      status: "skipped",
      reason: "disabled",
    });
    await prisma.user.update({
      where: { id: alice },
      data: { planAutoApply: true },
    });
  });

  it("keeps accounts apart", async () => {
    // Bob has automation on but no schedule; Alice's templates never reach him.
    expect(await mod.ensureDayMaterialized(bob, "2027-01-05")).toEqual({
      status: "skipped",
      reason: "no-template",
    });
    expect(await blocksOn(bob, "2027-01-05")).toHaveLength(0);
    await prisma.planTemplateSchedule.create({
      data: { userId: bob, weekday: 3, templateId: workday },
    });
    // A schedule row pointing at someone else's template is ignored.
    expect((await mod.ensureDayMaterialized(bob, "2027-01-20")).status).toBe(
      "skipped"
    );
    expect(await blocksOn(bob, "2027-01-20")).toHaveLength(0);
  });

  it("materializes the Helsinki local date around a DST change", async () => {
    // 01:30 Helsinki on Mon 30 Mar 2026 is still Sunday in UTC.
    const now = new Date("2026-03-29T22:30:00Z");
    const key = local.localDateKey(now, "Europe/Helsinki");
    expect(key).toBe("2026-03-30");
    expect((await mod.ensureDayMaterialized(alice, key)).status).toBe(
      "created"
    );
    expect(await blocksOn(alice, "2026-03-30")).toHaveLength(2);
  });
});
