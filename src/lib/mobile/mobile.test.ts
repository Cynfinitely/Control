import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  createTestDatabase,
  sqliteClientAvailable,
} from "@/lib/isolation/test-db";
import { planDateFromKey } from "@/lib/local-date";
import { blank, operation, project, type Item, type Kind } from "./model";
import { quiet, defaults } from "./prefs";
import { sealSecret } from "@/lib/reminders/secret-box";
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
  unstable_cache: (f: () => Promise<string>) => f,
}));
vi.mock("@/lib/auth", () => ({
  auth: async () => ({ user: { id: "alpha" } }),
}));
const day = "2026-03-29",
  date = planDateFromKey(day),
  owner = "alpha";
function make(row: Item) {
  const key = crypto.randomUUID();
  return operation.parse({
    owner,
    key,
    day,
    row: { ...row, id: row.id || key },
  });
}
it("checks dates, time ranges, status and quiet hours through midnight", () => {
  expect(() => make({ ...blank("plan", "", "bad"), end: "09:00" })).toThrow();
  expect(() =>
    make({ ...blank("habits", "a", "water"), state: "maybe" })
  ).toThrow();
  expect(quiet(defaults, "23:00")).toBe(true);
  expect(quiet(defaults, "05:59")).toBe(true);
  expect(quiet(defaults, "06:00")).toBe(false);
});
describe.skipIf(!sqliteClientAvailable())("mobile sync", () => {
  let db: PrismaClient, cleanup: () => void;
  let api: typeof import("./data");
  beforeAll(async () => {
    ({ cleanup } = createTestDatabase("mobile"));
    db = (await import("@/lib/db")).prisma;
    api = await import("./data");
    for (const id of [owner, "beta"])
      await db.user.create({
        data: {
          id,
          timezone: "Europe/Helsinki",
          email: id + "@example.com",
          passwordHash: "test",
        },
      });
    await db.habit.create({ data: { userId: owner, name: "Read" } });
    await db.mealPlanItem.create({
      data: { id: "dinner", userId: owner, name: "Dinner", date },
    });
  }, 30000);
  afterAll(async () => {
    await db.$disconnect();
    cleanup();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  const view = () => api.snapshot(db, owner, day);
  async function first(kind: Kind) {
    return (await view()).rows.find(r => r.kind === kind)!;
  }
  it("round trips every module, merges local totals and deduplicates lost responses", async () => {
    for (const kind of [
      "todos",
      "plan",
      "exercise",
      "food",
      "shopping",
    ] as const) {
      const r = blank(kind, "", kind);
      if (kind === "shopping") r.meal = "dinner";
      if (kind === "food") r.amount = 123;
      const op = make(r);
      const s = await view();
      expect(project(s, [op, op]).filter(t => t.id === op.key)).toHaveLength(1);
      expect(project(s, [{ ...op, owner: "beta" }])).toEqual(s.rows);
      await api.applyOperation(op);
      await api.applyOperation(op);
      expect((await first(kind)).id).toBe(op.key);
      await expect(
        api.applyOperation({ ...op, row: { ...op.row, text: "tampered" } })
      ).rejects.toThrow(api.Conflict);
    }
    expect(await db.foodLogEntry.count()).toBe(1);
    await api.applyOperation(
      make({ ...(await first("shopping")), state: "checked" })
    );
    expect((await first("shopping")).state).toBe("checked");
    for (const state of ["yes", "no", "unlogged"]) {
      await api.applyOperation(make({ ...(await first("habits")), state }));
      expect((await first("habits")).state).toBe(state);
    }
    for (const state of ["missed", "ontime"]) {
      await api.applyOperation(make({ ...(await first("religious")), state }));
      expect(await db.qazaPrayer.count()).toBe(state === "missed" ? 1 : 0);
    }
    const original = await first("journal");
    await api.applyOperation(make({ ...original, text: "First note" }));
    await expect(
      api.applyOperation(make({ ...original, text: "Second note" }))
    ).rejects.toThrow(api.Conflict);
    expect((await first("journal")).text).toBe("First note");
  });
  it("scopes writes to signed-in owner and rejects a deleted record", async () => {
    const row = await first("food");
    const op = make({ ...row, text: "Update" });
    await expect(api.applyOperation({ ...op, owner: "beta" })).rejects.toThrow(
      api.Conflict
    );
    const { POST } = await import("@/app/api/mobile/route");
    const send = (origin: string, id: string) =>
      POST(
        new Request("https://control.example/api/mobile", {
          method: "POST",
          headers: { origin },
          body: JSON.stringify({ ...op, owner: id }),
        })
      );
    expect((await send("https://control.example", "beta")).status).toBe(403);
    expect((await send("https://other.example", owner)).status).toBe(403);
    await db.foodLogEntry.update({
      where: { id: row.id },
      data: { deletedAt: new Date() },
    });
    await expect(api.applyOperation(op)).rejects.toThrow(api.Conflict);
    expect(await db.mobileWrite.count({ where: { operation: op.key } })).toBe(
      0
    );
  });
  it("keeps task completion stable when two sessions submit the same intent", async () => {
    const { toggleTodo } = await import("@/app/dashboard/todos/actions");
    const task = await db.todo.findFirstOrThrow();
    const fd = new FormData();
    fd.set("id", task.id);
    fd.set("target", "done");
    fd.set("version", task.updatedAt.toISOString());
    const results = await Promise.all([toggleTodo(fd), toggleTodo(fd)]);
    expect(results.every(r => r.ok)).toBe(true);
    const done = await db.todo.findFirstOrThrow();
    expect(done.status).toBe("done");
    await toggleTodo(fd);
    expect((await db.todo.findFirstOrThrow()).completedAt).toEqual(
      done.completedAt
    );
    fd.set("version", done.updatedAt.toISOString());
    fd.set("target", "open");
    expect((await toggleTodo(fd)).ok).toBe(true);
  });
  it("deduplicates replayed form submissions and linked goal check-ins", async () => {
    const { incrementGoal } = await import("@/app/dashboard/goals/actions");
    const { createTodo } = await import("@/app/dashboard/todos/actions");
    const goal = await db.goal.create({
      data: { title: "Steps", userId: owner, type: "numeric", targetValue: 10 },
    });
    const fd = new FormData();
    fd.set("requestId", crypto.randomUUID());
    fd.set("id", goal.id);
    await incrementGoal(fd);
    await incrementGoal(fd);
    expect(
      (await db.goal.findUniqueOrThrow({ where: { id: goal.id } })).currentValue
    ).toBe(1);
    expect(await db.goalCheckIn.count({ where: { goalId: goal.id } })).toBe(1);
    fd.set("title", "One task");
    await createTodo(fd);
    await createTodo(fd);
    expect(
      await db.todo.count({ where: { userId: owner, title: "One task" } })
    ).toBe(1);
  });
  it("rejects overlapping plan changes and shopping entries for a different account", async () => {
    const other = await db.mealPlanItem.create({
      data: { userId: "beta", date, name: "Private" },
    });
    await expect(
      api.applyOperation(
        make({ ...blank("shopping", "", "Test"), meal: other.id })
      )
    ).rejects.toThrow(api.Conflict);
    await expect(
      api.applyOperation(make(blank("plan", "", "Overlap")))
    ).rejects.toThrow(api.Conflict);
    expect(
      await db.shoppingItem.count({ where: { mealPlanItemId: other.id } })
    ).toBe(0);
  });
  it("sends one empty push per device, respects preferences and rejects unrelated destinations", async () => {
    vi.stubEnv("NEXTAUTH_SECRET", crypto.randomUUID());
    vi.stubEnv("NEXTAUTH_URL", "https://control.example");
    const { pushDue } = await import("./dispatch");
    const { validEndpoint, publicKey } = await import("./push");
    expect(validEndpoint("https://web.push.apple.com.example.org/test")).toBe(
      false
    );
    expect(Buffer.from(publicKey(), "base64url")).toHaveLength(65);
    const fetcher = vi.fn(async () => new Response(null, { status: 201 }));
    vi.stubGlobal("fetch", fetcher);
    await db.mobileDevice.create({
      data: {
        userId: owner,
        preferences: JSON.stringify({ ...defaults, topics: ["todos"] }),
        fingerprint: "test",
        endpointEnc: sealSecret("https://web.push.apple.com/test"),
      },
    });
    const now = new Date("2026-03-29T13:35:00Z");
    expect(await pushDue(now)).toEqual({ sent: 1, failed: 0 });
    expect(await pushDue(now)).toEqual({ sent: 0, failed: 0 });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
