import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  createTestDatabase,
  sqliteClientAvailable,
} from "@/lib/isolation/test-db";

describe.skipIf(!sqliteClientAvailable())("reminder context", () => {
  let prisma: PrismaClient;
  let ctxMod: typeof import("./context");
  let msg: typeof import("./messages");
  let local: typeof import("@/lib/local-date");
  let cleanup = () => {};
  let me = "";
  let other = "";
  const HEL = "Europe/Helsinki";
  // Tue 22 Dec 2026, 06:00 in Helsinki.
  const morning = new Date("2026-12-22T04:00:00Z");
  const afternoon = new Date("2026-12-22T14:30:00Z");

  beforeAll(async () => {
    process.env.NEXTAUTH_URL = "https://control.test/";
    ({ cleanup } = createTestDatabase("reminder-context"));
    ({ prisma } = await import("@/lib/db"));
    ctxMod = await import("./context");
    msg = await import("./messages");
    local = await import("@/lib/local-date");
    me = (
      await prisma.user.create({
        data: { email: "me@t", passwordHash: "x", timezone: HEL },
      })
    ).id;
    other = (
      await prisma.user.create({
        data: { email: "o@t", passwordHash: "x", timezone: HEL },
      })
    ).id;
    const planDate = local.planDateFromKey("2026-12-22");
    const todo = await prisma.todo.create({
      data: { userId: me, title: "Report", status: "done", dayDate: planDate },
    });
    await prisma.planBlock.createMany({
      data: [
        {
          userId: me,
          planDate,
          title: "Deep work",
          startTime: "09:00",
          endTime: "11:00",
        },
        {
          userId: me,
          planDate,
          title: "Report",
          startTime: "11:00",
          endTime: "12:00",
          linkType: "todo",
          linkId: todo.id,
        },
        {
          userId: me,
          planDate,
          title: "Gym",
          kind: "workout",
          startTime: "07:00",
          endTime: "07:45",
        },
        {
          userId: other,
          planDate,
          title: "OTHER-SECRET",
          startTime: "08:00",
          endTime: "09:00",
        },
      ],
    });
    await prisma.workout.create({
      data: { userId: me, name: "Gym", date: planDate },
    });
  }, 120_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    cleanup();
  });

  const build = async (
    userId: string,
    slot: "morning" | "afternoon",
    now: Date
  ) =>
    msg.buildReminderMessage(
      await ctxMod.loadReminderContext(userId, slot, now, {
        ...ctxMod.DEFAULT_REMINDER_SETTINGS,
        privacy: "titles",
      })
    );

  it("uses the live plan in the user's timezone, minus superseded and logged items", async () => {
    const m = await build(me, "morning", morning);
    expect(m.kind).toBe("send");
    const text = m.kind === "send" ? m.text : "";
    expect(text).toContain("Sıradaki öncelik: 09:00–11:00 Deep work");
    expect(text).not.toContain("Report"); // linked todo already done
    expect(text).not.toContain("Antrenman"); // workout already logged
    expect(text).toContain(
      "https://control.test/dashboard/plan?day=2026-12-22"
    );
    expect(text).not.toContain("OTHER-SECRET");
  });

  it("picks up a block moved after the morning message", async () => {
    await prisma.planBlock.updateMany({
      where: { userId: me, title: "Deep work" },
      data: { startTime: "17:00", endTime: "18:00" },
    });
    const m = await build(me, "afternoon", afternoon);
    expect(m.kind === "send" && m.text).toContain("17:00–18:00 Deep work");
  });

  it("never reads another account's records", async () => {
    const m = await build(other, "afternoon", afternoon);
    expect(m).toEqual({ kind: "quiet", reason: "nothing-remaining" });
    const mine = await ctxMod.loadReminderContext(
      me,
      "morning",
      morning,
      ctxMod.DEFAULT_REMINDER_SETTINGS
    );
    expect(mine.plan.blocks.map(b => b.title)).not.toContain("OTHER-SECRET");
  });
});
