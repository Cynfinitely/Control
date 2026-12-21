import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  createTestDatabase,
  sqliteClientAvailable,
} from "@/lib/isolation/test-db";

vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => unknown) => fn,
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const FAKE_ID = "2".repeat(18);
const FAKE_TOKEN = ["fake", "token", "y".repeat(40)].join("-");
const WEBHOOK = `https://discord.com/api/webhooks/${FAKE_ID}/${FAKE_TOKEN}`;
const HEL = "Europe/Helsinki";

type Reply = Response | Error;

/** A fetch mock that answers from a queue (default 200) and records bodies. */
function fakeDiscord(queue: Reply[] = []) {
  const bodies: string[] = [];
  const fn = vi.fn(async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)).content);
    const next = queue.shift() ?? new Response("{}", { status: 200 });
    if (next instanceof Error) throw next;
    return next;
  });
  return { fetchImpl: fn as unknown as typeof fetch, bodies, fn };
}

describe.skipIf(!sqliteClientAvailable())("Discord dispatcher", () => {
  let prisma: PrismaClient;
  let dispatch: typeof import("./dispatch");
  let sealSecret: typeof import("./secret-box").sealSecret;
  let local: typeof import("@/lib/local-date");
  let cleanup = () => {};
  let user = "";

  beforeAll(async () => {
    process.env.NEXTAUTH_SECRET = "t".repeat(40);
    process.env.NEXTAUTH_URL = "https://control.test";
    ({ cleanup } = createTestDatabase("dispatch"));
    ({ prisma } = await import("@/lib/db"));
    dispatch = await import("./dispatch");
    ({ sealSecret } = await import("./secret-box"));
    local = await import("@/lib/local-date");
    user = (
      await prisma.user.create({
        data: { email: "u@t", passwordHash: "x", timezone: HEL },
      })
    ).id;
    await prisma.reminderConfig.create({
      data: {
        userId: user,
        quietWhenEmpty: false,
        discordEnabled: true,
        discordWebhookEnc: sealSecret(WEBHOOK),
        discordWebhookHint: "…2222",
      },
    });
  }, 120_000);

  beforeEach(async () => {
    await prisma.reminderDelivery.deleteMany({ where: { userId: user } });
    await prisma.reminderConfig.update({
      where: { userId: user },
      data: { discordEnabled: true, discordPausedAt: null },
    });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    cleanup();
  });

  const deliveries = () =>
    prisma.reminderDelivery.findMany({ where: { userId: user } });

  // Tue 22 Dec 2026, 06:05 in Helsinki (UTC+2).
  const morning = new Date("2026-12-22T04:05:00Z");

  it("sends a due slot once, even when runs overlap", async () => {
    const d = fakeDiscord();
    const runs = await Promise.all([
      dispatch.dispatchDue({ now: morning, fetchImpl: d.fetchImpl }),
      dispatch.dispatchDue({ now: morning, fetchImpl: d.fetchImpl }),
      dispatch.dispatchDue({ now: morning, fetchImpl: d.fetchImpl }),
    ]);
    expect(runs.reduce((n, r) => n + r.sent, 0)).toBe(1);
    expect(d.fn).toHaveBeenCalledTimes(1);
    expect(d.bodies[0]).toContain("Günaydın!");
    // A later run the same morning sends nothing new.
    await dispatch.dispatchDue({
      now: new Date(morning.getTime() + 15 * 60_000),
      fetchImpl: d.fetchImpl,
    });
    expect(d.fn).toHaveBeenCalledTimes(1);
    expect((await deliveries()).map(r => r.status)).toEqual(["sent"]);
  });

  it("follows Helsinki DST: 06:00 local is 04:00 UTC in winter, 03:00 in summer", async () => {
    const d = fakeDiscord();
    // 29 Mar 2026: DST started at 03:00 local. 06:00 EEST = 03:00 UTC.
    expect(
      dispatch.dueSlots(new Date("2026-03-29T03:00:00Z"), HEL, {
        ...(await import("./context")).DEFAULT_REMINDER_SETTINGS,
      })
    ).toEqual(["morning"]);
    expect(
      dispatch.dueSlots(new Date("2026-03-29T02:30:00Z"), HEL, {
        ...(await import("./context")).DEFAULT_REMINDER_SETTINGS,
      })
    ).toEqual([]);
    await dispatch.dispatchDue({
      now: new Date("2026-03-30T03:10:00Z"),
      fetchImpl: d.fetchImpl,
    });
    const [row] = await deliveries();
    expect(row).toMatchObject({
      dateKey: "2026-03-30",
      slot: "morning",
      status: "sent",
    });
  });

  it("sends nothing while paused or switched off", async () => {
    const d = fakeDiscord();
    await prisma.reminderConfig.update({
      where: { userId: user },
      data: { discordPausedAt: new Date() },
    });
    await dispatch.dispatchDue({ now: morning, fetchImpl: d.fetchImpl });
    await prisma.reminderConfig.update({
      where: { userId: user },
      data: { discordPausedAt: null, discordEnabled: false },
    });
    await dispatch.dispatchDue({ now: morning, fetchImpl: d.fetchImpl });
    expect(d.fn).not.toHaveBeenCalled();
    expect(await deliveries()).toEqual([]);
  });

  it("backs off on 429 and retries on a later run", async () => {
    const limited = () =>
      new Response(JSON.stringify({ retry_after: 60 }), { status: 429 });
    const d = fakeDiscord([limited()]);
    const first = await dispatch.dispatchDue({
      now: morning,
      fetchImpl: d.fetchImpl,
    });
    expect(first.retry).toBe(1);
    const [row] = await deliveries();
    expect(row).toMatchObject({ status: "retry", lastError: "HTTP 429" });
    // Too early: still waiting.
    await dispatch.dispatchDue({
      now: new Date(morning.getTime() + 30_000),
      fetchImpl: d.fetchImpl,
    });
    expect(d.fn).toHaveBeenCalledTimes(1);
    // After retry_after the next run sends it.
    await dispatch.dispatchDue({
      now: new Date(morning.getTime() + 15 * 60_000),
      fetchImpl: d.fetchImpl,
    });
    expect(d.fn).toHaveBeenCalledTimes(2);
    expect((await deliveries())[0]).toMatchObject({
      status: "sent",
      attempts: 2,
    });
  });

  it("waits in-run for a short 429", async () => {
    const sleep = vi.fn(async () => {});
    const d = fakeDiscord([
      new Response(JSON.stringify({ retry_after: 0.5 }), { status: 429 }),
    ]);
    const res = await dispatch.dispatchDue({
      now: morning,
      fetchImpl: d.fetchImpl,
      sleep,
    });
    expect(sleep).toHaveBeenCalledWith(500);
    expect(res.sent).toBe(1);
  });

  it("marks permanent errors failed without retrying", async () => {
    const d = fakeDiscord([new Response("{}", { status: 404 })]);
    await dispatch.dispatchDue({ now: morning, fetchImpl: d.fetchImpl });
    await dispatch.dispatchDue({
      now: new Date(morning.getTime() + 30 * 60_000),
      fetchImpl: d.fetchImpl,
    });
    expect(d.fn).toHaveBeenCalledTimes(1);
    expect((await deliveries())[0]).toMatchObject({
      status: "failed",
      lastError: "HTTP 404",
    });
  });

  it("never blindly re-sends after an ambiguous timeout, and logs no secrets", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const timeout = Object.assign(new Error(`timeout calling ${WEBHOOK}`), {
      name: "TimeoutError",
    });
    const d = fakeDiscord([timeout]);
    const res = await dispatch.dispatchDue({
      now: morning,
      fetchImpl: d.fetchImpl,
    });
    expect(res.ambiguous).toBe(1);
    await dispatch.dispatchDue({
      now: new Date(morning.getTime() + 15 * 60_000),
      fetchImpl: d.fetchImpl,
    });
    expect(d.fn).toHaveBeenCalledTimes(1);
    const [row] = await deliveries();
    expect(row).toMatchObject({ status: "ambiguous", lastError: "timeout" });
    expect(JSON.stringify(row)).not.toContain(FAKE_TOKEN);
    for (const call of errors.mock.calls)
      expect(call.join(" ")).not.toContain(FAKE_TOKEN);
    errors.mockRestore();
  });

  it("turns a stale claim into ambiguous instead of re-sending", async () => {
    await prisma.reminderDelivery.create({
      data: {
        userId: user,
        dateKey: "2026-12-22",
        slot: "morning",
        status: "claimed",
        attempts: 1,
        claimedAt: new Date(morning.getTime() - 20 * 60_000),
      },
    });
    const d = fakeDiscord();
    await dispatch.dispatchDue({ now: morning, fetchImpl: d.fetchImpl });
    expect(d.fn).not.toHaveBeenCalled();
    expect((await deliveries())[0].status).toBe("ambiguous");
  });

  it("fills an auto-scheduled day before the first reminder reads it", async () => {
    await prisma.user.update({
      where: { id: user },
      data: { planAutoApply: true },
    });
    const template = await prisma.planTemplate.create({
      data: {
        userId: user,
        name: "Workday",
        blocks: {
          create: [
            { title: "Deep work", startTime: "09:00", endTime: "11:00" },
          ],
        },
      },
    });
    await prisma.planTemplateSchedule.create({
      data: { userId: user, weekday: 4, templateId: template.id }, // Thursday
    });
    await prisma.reminderConfig.update({
      where: { userId: user },
      data: { privacy: "titles" },
    });
    const onMaterialized = vi.fn();
    const d = fakeDiscord();
    // Thu 24 Dec 2026, 06:05 Helsinki; nobody opened the dashboard.
    const res = await dispatch.dispatchDue({
      now: new Date("2026-12-24T04:05:00Z"),
      fetchImpl: d.fetchImpl,
      onMaterialized,
    });
    expect(res.materialized).toBe(1);
    expect(onMaterialized).toHaveBeenCalledWith(user);
    expect(d.bodies[0]).toContain("Deep work");
    expect(
      await prisma.planBlock.count({
        where: { userId: user, planDate: local.storedDayRange("2026-12-24") },
      })
    ).toBe(1);
  });
});

describe.skipIf(!sqliteClientAvailable())("/api/cron/discord", () => {
  it("rejects calls without the right secret", async () => {
    process.env.CRON_SECRET = "cron-secret-for-tests";
    const { GET } = await import("@/app/api/cron/discord/route");
    const { NextRequest } = await import("next/server");
    const call = (auth?: string) =>
      GET(
        new NextRequest("http://localhost/api/cron/discord", {
          headers: auth ? { authorization: auth } : {},
        })
      );
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect((await call("Bearer cron-secret-for-tests-and-more")).status).toBe(
      401
    );
  });
});
