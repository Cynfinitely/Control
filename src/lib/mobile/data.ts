import { blocksOverlap } from "@/lib/plan/overlap";
import { syncLinkedStatus } from "@/lib/plan/status";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { parseDisabledModules } from "@/lib/modules";
import {
  storedDayRange,
  localDateKey,
  safeZone,
  planDateFromKey,
} from "@/lib/local-date";
import { PRAYERS } from "@/lib/prayer-debt";
import { incrementLinkedGoals } from "@/lib/goal-links";
import {
  blank,
  kinds,
  type Item,
  type Operation,
  type Snapshot,
} from "./model";
type DB = Prisma.TransactionClient;
const hash = (value: object) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export async function snapshot(
  tx: DB,
  userId: string,
  key?: string
): Promise<Snapshot> {
  const u = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: { timezone: true, disabledModules: true },
  });
  const zone = safeZone(u.timezone),
    day = key ?? localDateKey(new Date(), zone);
  const disabled = parseDisabledModules(u.disabledModules);
  const enabled = kinds.filter(
    k => !disabled.includes(k === "shopping" ? "food" : k)
  );
  const date = storedDayRange(day),
    where = { date, deletedAt: null };
  const [todos, food, workouts, prayers, habits, blocks, meals, journal] =
    await Promise.all([
      enabled.includes("todos")
        ? tx.todo.findMany({
            where: { userId, dayDate: date, deletedAt: null, inBacklog: false },
            orderBy: { position: "asc" },
          })
        : [],
      enabled.includes("food")
        ? tx.foodLogEntry.findMany({ where: { ...where, userId } })
        : [],
      enabled.includes("exercise")
        ? tx.workout.findMany({ where: { ...where, userId } })
        : [],
      enabled.includes("religious")
        ? tx.prayerLog.findMany({ where: { userId, date } })
        : [],
      enabled.includes("habits")
        ? tx.habit.findMany({
            where: { userId, source: null, archivedAt: null },
            include: { entries: { where: { userId, dateKey: day } } },
          })
        : [],
      enabled.includes("plan")
        ? tx.planBlock.findMany({
            where: { userId, planDate: date, deletedAt: null },
            orderBy: { startTime: "asc" },
          })
        : [],
      enabled.includes("shopping")
        ? tx.mealPlanItem.findMany({
            where: { ...where, userId },
            include: { ingredients: true },
          })
        : [],
      enabled.includes("journal")
        ? tx.journalEntry.findFirst({ where: { userId, date } })
        : null,
    ]);
  const rows: Item[] = [];
  function add(r: Item, stamp?: Date) {
    rows.push({ ...r, version: hash([r, stamp]) });
  }
  for (const t of todos)
    add({ ...blank("todos", t.id, t.title), state: t.status }, t.updatedAt);
  for (const f of food)
    add({ ...blank("food", f.id, f.name), amount: f.calories });
  for (const w of workouts)
    add({
      ...blank("exercise", w.id, w.name),
      amount: w.durationMin ?? 0,
      state: w.activityType,
    });
  for (const h of habits)
    add(
      {
        ...blank("habits", h.id, h.name),
        state: h.entries[0]?.value ?? "unlogged",
      },
      h.entries[0]?.updatedAt
    );
  if (enabled.includes("religious"))
    for (const id of PRAYERS) {
      const p = prayers.find(v => v.prayer === id);
      add(
        { ...blank("religious", id, id), state: p?.status ?? "unlogged" },
        p?.updatedAt
      );
    }
  for (const b of blocks)
    add(
      {
        ...blank("plan", b.id, b.title),
        start: b.startTime,
        end: b.endTime,
        state: b.status,
      },
      b.updatedAt
    );
  for (const m of meals)
    for (const i of m.ingredients)
      add({
        ...blank("shopping", i.id, i.name),
        state: i.checked ? "checked" : "needed",
        meal: m.id,
      });
  if (enabled.includes("journal"))
    add(blank("journal", day, journal?.note ?? ""), journal?.updatedAt);
  return {
    owner: userId,
    day,
    enabled,
    zone,
    rows,
    meals: meals.map(({ id, name }) => ({ id, name })),
    reports: !disabled.includes("reports"),
    saved: Date.now(),
  };
}
export class Conflict extends Error {}
export async function applyOperation(op: Operation) {
  const { owner: userId, key, day, row: r } = op;
  const digest = hash(op),
    receipt = { operation: key };
  try {
    await prisma.$transaction(
      async tx => {
        await tx.mobileWrite.create({ data: { ...receipt, userId, digest } });
        const s = await snapshot(tx, userId, day);
        const prev = s.rows.find(t => t.id === r.id && t.kind === r.kind);
        if (
          !s.enabled.includes(r.kind) ||
          (prev ? prev.version !== r.version : r.version || r.id !== key)
        )
          throw new Conflict();
        const id = r.id,
          date = planDateFromKey(day),
          base = { id, date };
        const data = { name: r.text };
        switch (r.kind) {
          case "todos": {
            const status = r.state,
              completedAt = status === "done" ? new Date() : null;
            if (prev)
              await tx.todo.update({
                where: { id, userId },
                data: {
                  title: r.text,
                  status,
                  ...(prev.state !== status ? { completedAt } : {}),
                },
              });
            else
              await tx.todo.create({
                data: {
                  id,
                  userId,
                  title: r.text,
                  dayDate: date,
                  status,
                  completedAt,
                },
              });
            break;
          }
          case "food": {
            const fields = { ...data, calories: r.amount };
            if (prev)
              await tx.foodLogEntry.update({
                where: { id, userId },
                data: fields,
              });
            else
              await tx.foodLogEntry.create({
                data: { ...base, userId, ...fields },
              });
            break;
          }
          case "exercise": {
            const fields = {
              ...data,
              durationMin: r.amount || null,
              activityType: r.state,
            };
            if (prev)
              await tx.workout.update({ where: { id, userId }, data: fields });
            else {
              await tx.workout.create({
                data: { ...base, userId, ...fields, finishedAt: new Date() },
              });
              await incrementLinkedGoals(userId, "workout", date, 1, tx);
            }
            break;
          }
          case "plan": {
            const fields = {
              title: r.text,
              status: r.state,
              startTime: r.start,
              endTime: r.end,
            };
            if (
              (!prev || prev.start !== r.start || prev.end !== r.end) &&
              s.rows.some(
                b =>
                  b.kind === "plan" &&
                  b.id !== id &&
                  blocksOverlap(fields, { startTime: b.start, endTime: b.end })
              )
            )
              throw new Conflict();
            if (prev) {
              const block = await tx.planBlock.update({
                where: { id, userId },
                data: fields,
              });
              if (r.state !== prev.state)
                await syncLinkedStatus(tx, userId, block, r.state);
            } else
              await tx.planBlock.create({
                data: { id, userId, planDate: date, ...fields },
              });
            break;
          }
          case "shopping": {
            if (
              !s.meals.some(m => m.id === r.meal) ||
              (prev && prev.meal !== r.meal)
            )
              throw new Conflict();
            const fields = { ...data, checked: r.state === "checked" };
            if (prev)
              await tx.shoppingItem.update({
                where: { id, mealPlanItemId: r.meal, mealPlanItem: { userId } },
                data: fields,
              });
            else
              await tx.shoppingItem.create({
                data: { id, mealPlanItemId: r.meal, ...fields },
              });
            break;
          }
          case "journal": {
            if (!prev) throw new Conflict();
            await tx.journalEntry.upsert({
              where: { userId_date: { userId, date } },
              create: { userId, date, note: r.text },
              update: { note: r.text },
            });
            break;
          }
          case "habits": {
            if (!prev || day > localDateKey(new Date(), s.zone))
              throw new Conflict();
            const k = { habitId: id, dateKey: day };
            if (r.state === "unlogged")
              await tx.habitEntry.deleteMany({ where: { ...k, userId } });
            else
              await tx.habitEntry.upsert({
                where: { habitId_dateKey: k },
                create: { ...k, userId, value: r.state },
                update: { value: r.state },
              });
            break;
          }
          case "religious": {
            if (!prev || day > localDateKey(new Date(), s.zone))
              throw new Conflict();
            const k = { date, prayer: id },
              debt = { sourceDate: date, prayer: id };
            if (r.state === "unlogged")
              await tx.prayerLog.deleteMany({ where: { ...k, userId } });
            else
              await tx.prayerLog.upsert({
                where: { userId_date_prayer: { ...k, userId } },
                create: { ...k, userId, status: r.state },
                update: { status: r.state },
              });
            if (r.state === "missed") {
              if (
                !(await tx.qazaPrayer.findFirst({ where: { ...debt, userId } }))
              )
                await tx.qazaPrayer.create({ data: { ...debt, userId } });
            } else if (prev.state === "missed")
              await tx.qazaPrayer.deleteMany({
                where: { ...debt, userId, fulfilledAt: null },
              });
            break;
          }
        }
      },
      { isolationLevel: "Serializable", timeout: 15000 }
    );
  } catch (e) {
    if (
      !(e instanceof Prisma.PrismaClientKnownRequestError) ||
      e.code !== "P2002"
    )
      throw e;
    const accepted = await prisma.mobileWrite.findUnique({
      where: { userId_operation: { userId, operation: key } },
    });
    if (accepted?.digest !== digest) throw new Conflict();
  }
}
