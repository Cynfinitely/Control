import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  createTestDatabase,
  sqliteClientAvailable,
} from "@/lib/isolation/test-db";

describe.skipIf(!sqliteClientAvailable())("youtube account boundaries", () => {
  let prisma: PrismaClient;
  let mod: typeof import("./youtube");
  let local: typeof import("@/lib/local-date");
  let cleanup = () => {};
  let a = "";
  let b = "";

  beforeAll(async () => {
    ({ cleanup } = createTestDatabase("youtube"));
    ({ prisma } = await import("@/lib/db"));
    mod = await import("./youtube");
    local = await import("@/lib/local-date");
    a = (
      await prisma.user.create({
        data: { email: "a@t", passwordHash: "x", subscriberGoal: 5000 },
      })
    ).id;
    b = (
      await prisma.user.create({ data: { email: "b@t", passwordHash: "x" } })
    ).id;
    const video = await prisma.video.create({
      data: {
        userId: a,
        title: "A's video",
        stage: "published",
        publishedDate: "2026-12-22",
      },
    });
    await prisma.productionLog.create({
      data: {
        userId: a,
        videoId: video.id,
        kind: "editing",
        minutes: 60,
        dateKey: "2026-12-22",
      },
    });
    await prisma.channelSnapshot.create({
      data: { userId: a, dateKey: "2026-12-22", subscribers: 1234 },
    });
    await prisma.planBlock.create({
      data: {
        userId: a,
        planDate: local.planDateFromKey("2026-12-23"),
        title: "Record",
        startTime: "20:00",
        endTime: "21:00",
        kind: "content",
        linkType: "video",
        linkId: video.id,
      },
    });
  }, 120_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    cleanup();
  });

  it("returns the account's own videos, logs, snapshots and blocks", async () => {
    const data = await mod.getYoutubeData(a, "2026-12-21", "2026-12-27");
    expect(data.goal).toBe(5000);
    expect(data.videos).toHaveLength(1);
    expect(data.logs).toHaveLength(1);
    expect(data.snapshots).toHaveLength(1);
    expect(data.blocks.map(x => x.dateKey)).toEqual(["2026-12-23"]);
  });

  it("shows another account nothing", async () => {
    const data = await mod.getYoutubeData(b, "2026-12-21", "2026-12-27");
    expect(data).toEqual({
      goal: null,
      videos: [],
      logs: [],
      snapshots: [],
      blocks: [],
    });
  });

  it("deleting a video keeps its logged time", async () => {
    await prisma.video.deleteMany({ where: { userId: a } });
    const logs = await prisma.productionLog.findMany({ where: { userId: a } });
    expect(logs).toHaveLength(1);
    expect(logs[0].videoId).toBeNull();
  });
});
