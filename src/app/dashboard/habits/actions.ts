"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { getUserId, str } from "@/lib/actions";
import { revalidateUserCache } from "@/lib/cache";
import { success, failure, type ActionResult } from "@/lib/action-result";
import { isDateKey } from "@/lib/local-date";
import { EXAMPLE_HABITS, isHabitSource, isHabitValue } from "@/lib/habits";
import { writeHabitEntry } from "@/lib/queries/habits";
import { getUserTodayKey } from "@/lib/user-zone";

function invalidate(userId: string) {
  revalidateUserCache(userId, "dashboard", "habits");
}

async function nextSortOrder(userId: string): Promise<number> {
  const max = await prisma.habit.aggregate({
    where: { userId },
    _max: { sortOrder: true },
  });
  return (max._max.sortOrder ?? -1) + 1;
}

const nameSchema = z.string().trim().min(1, "Name the habit.").max(60);

export async function createHabit(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const parsed = nameSchema.safeParse(str(formData.get("name")));
  if (!parsed.success) return failure(parsed.error.issues[0].message);
  const sourceRaw = str(formData.get("source"));
  await prisma.habit.create({
    data: {
      userId,
      name: parsed.data,
      source: isHabitSource(sourceRaw) ? sourceRaw : null,
      sortOrder: await nextSortOrder(userId),
    },
  });
  invalidate(userId);
  return success("Habit added");
}

/** Adds the picked example habits, skipping names the user already has. */
export async function addExampleHabits(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const picked = new Set(formData.getAll("example").map(String));
  const examples = EXAMPLE_HABITS.filter(e => picked.has(e.name));
  if (examples.length === 0) return failure("Pick at least one example.");
  const existing = new Set(
    (
      await prisma.habit.findMany({
        where: { userId },
        select: { name: true },
      })
    ).map(h => h.name.toLowerCase())
  );
  let order = await nextSortOrder(userId);
  const fresh = examples.filter(e => !existing.has(e.name.toLowerCase()));
  await prisma.habit.createMany({
    data: fresh.map(e => ({
      userId,
      name: e.name,
      source: e.source ?? null,
      sortOrder: order++,
    })),
  });
  invalidate(userId);
  return success(
    fresh.length
      ? `${fresh.length} habit${fresh.length === 1 ? "" : "s"} added`
      : "Already added"
  );
}

export async function renameHabit(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const parsed = nameSchema.safeParse(str(formData.get("name")));
  if (!parsed.success) return failure(parsed.error.issues[0].message);
  const res = await prisma.habit.updateMany({
    where: { id: str(formData.get("id")), userId },
    data: { name: parsed.data },
  });
  if (res.count === 0) return failure("Habit not found.");
  invalidate(userId);
  return success("Habit renamed");
}

/** Moves a habit one place up or down among the active ones. */
export async function moveHabit(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const direction = str(formData.get("direction")) === "up" ? -1 : 1;
  const habits = await prisma.habit.findMany({
    where: { userId, archivedAt: null },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  const index = habits.findIndex(h => h.id === id);
  const target = index + direction;
  if (index === -1 || target < 0 || target >= habits.length) return success();
  const order = habits.map(h => h.id);
  [order[index], order[target]] = [order[target], order[index]];
  await prisma.$transaction(
    order.map((habitId, i) =>
      prisma.habit.updateMany({
        where: { id: habitId, userId },
        data: { sortOrder: i },
      })
    )
  );
  invalidate(userId);
  return success();
}

/** Archive hides a habit from Today and the week; its history is kept. */
export async function setHabitArchived(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const archive = str(formData.get("archive")) === "true";
  const res = await prisma.habit.updateMany({
    where: { id: str(formData.get("id")), userId },
    data: { archivedAt: archive ? new Date() : null },
  });
  if (res.count === 0) return failure("Habit not found.");
  invalidate(userId);
  return success(archive ? "Habit archived · history kept" : "Habit restored");
}

/** Yes, No or Clear for one habit on one local date (past dates allowed). */
export async function setHabitEntry(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const habitId = str(formData.get("habitId"));
  const dateKey = str(formData.get("dateKey"));
  const raw = str(formData.get("value"));
  if (!isDateKey(dateKey)) return failure("Invalid date.");
  if (dateKey > (await getUserTodayKey(userId)))
    return failure("You can't answer for a future day.");
  if (raw !== "clear" && !isHabitValue(raw)) return failure("Invalid answer.");

  const res = await writeHabitEntry(
    userId,
    habitId,
    dateKey,
    raw === "clear" ? null : raw
  );
  if (res === "not-found") return failure("Habit not found.");
  if (res === "derived")
    return failure("This habit is filled in from its module.");
  invalidate(userId);
  return success();
}
