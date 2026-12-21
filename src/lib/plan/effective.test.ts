import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  createTestDatabase,
  sqliteClientAvailable,
} from "@/lib/isolation/test-db";

describe.skipIf(!sqliteClientAvailable())("loadEffectivePlan", () => {
  let prisma: PrismaClient;
  let mod: typeof import("./effective");
  let local: typeof import("@/lib/local-date");
  let cleanup = () => {};
  let a = "";
  let b = "";

  beforeAll(async () => {
    ({ cleanup } = createTestDatabase("effective"));
    ({ prisma } = await import("@/lib/db"));
    mod = await import("./effective");
    local = await import("@/lib/local-date");
    a = (
      await prisma.user.create({ data: { email: "a@t", passwordHash: "x" } })
    ).id;
    b = (
      await prisma.user.create({ data: { email: "b@t", passwordHash: "x" } })
    ).id;
    const planDate = local.planDateFromKey("2026-12-22");
    await prisma.planBlock.createMany({
      data: [
        {
          userId: a,
          planDate,
          title: "Gym",
          kind: "workout",
          startTime: "07:00",
          endTime: "08:00",
          optional: true,
        },
        {
          userId: a,
          planDate,
          title: "Work",
          startTime: "09:00",
          endTime: "17:00",
        },
        {
          userId: a,
          planDate,
          title: "Gone",
          startTime: "12:00",
          endTime: "13:00",
          deletedAt: new Date(),
        },
        {
          userId: b,
          planDate,
          title: "B private",
          startTime: "09:00",
          endTime: "10:00",
        },
      ],
    });
    await prisma.planDayState.create({
      data: { userId: a, dateKey: "2026-12-22", mode: "recovery" },
    });
  }, 120_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    cleanup();
  });

  it("returns the account's live blocks and mode", async () => {
    const plan = await mod.loadEffectivePlan(a, "2026-12-22");
    expect(plan.mode).toBe("recovery");
    expect(plan.blocks.map(x => x.title)).toEqual(["Gym", "Work"]);
    expect(plan.blocks.map(x => x.open)).toEqual([false, true]);
  });

  it("never mixes in another account's blocks or mode", async () => {
    const plan = await mod.loadEffectivePlan(b, "2026-12-22");
    expect(plan.mode).toBe("normal");
    expect(plan.blocks.map(x => x.title)).toEqual(["B private"]);
  });

  it("a mode belongs to one local date; the next day starts Normal", async () => {
    expect(await mod.getDayMode(a, "2026-12-23")).toBe("normal");
  });
});
