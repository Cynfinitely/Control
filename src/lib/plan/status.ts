import type { Prisma } from "@prisma/client";
export async function syncLinkedStatus(
  tx: Prisma.TransactionClient,
  userId: string,
  block: { linkType: string | null; linkId: string | null },
  status: string
) {
  const { linkType, linkId: id } = block;
  if (!id || status === "skipped") return;
  const done = status === "done",
    completedAt = done ? new Date() : null;
  if (linkType === "todo")
    await tx.todo.updateMany({
      where: { id, userId, deletedAt: null, status: done ? "open" : "done" },
      data: { status: done ? "done" : "open", completedAt },
    });
  if (linkType === "followup")
    await tx.followUp.updateMany({
      where: { id, userId, done: !done },
      data: { done, completedAt },
    });
}
