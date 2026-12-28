"use server";
import { requireModule, requireUser } from "@/lib/session";
import { prisma } from "@/lib/db";
import { revalidateUserCache } from "@/lib/cache";
import { parseAmountToCents } from "@/lib/budget";
import { success, failure } from "@/lib/action-result";
import { localDateKey, safeZone, planDateFromKey } from "@/lib/local-date";
import { revalidatePath } from "next/cache";
import { z } from "zod";
export async function saveOrder(order: string[]) {
  const { id } = await requireUser();
  if (
    !z
      .array(z.enum(["habits", "tasks", "plan"]))
      .length(3)
      .safeParse(order).success ||
    new Set(order).size !== 3
  )
    return;
  await prisma.user.update({
    where: { id },
    data: { dashboardOrder: order.join(",") },
  });
  revalidateUserCache(id, "dashboard");
  revalidatePath("/dashboard");
}
export async function expense(fd: FormData) {
  const { id: userId } = await requireModule("budget");
  const amountCents = parseAmountToCents(fd.get("amount"));
  const note = String(fd.get("description") ?? "")
    .trim()
    .slice(0, 200);
  const key = z.string().uuid().safeParse(fd.get("operation"));
  if (
    !key.success ||
    !note ||
    !amountCents ||
    !Number.isSafeInteger(amountCents) ||
    amountCents > 2147483647
  )
    return failure("Enter a description and a valid amount.");
  const { timezone } = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { timezone: true },
  });
  const date = planDateFromKey(localDateKey(new Date(), safeZone(timezone)));
  const importFingerprint = "manual:" + key.data;
  await prisma.budgetTransaction.upsert({
    where: { userId_importFingerprint: { userId, importFingerprint } },
    create: {
      userId,
      amountCents,
      note,
      date,
      importFingerprint,
      type: "expense",
    },
    update: {},
  });
  revalidateUserCache(userId, "budget", "dashboard");
  return success("Expense saved");
}
