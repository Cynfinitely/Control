import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
// The same submitted action may arrive again after a transport retry.
export async function once(
  userId: string,
  action: string,
  fd: FormData,
  write: (tx: Prisma.TransactionClient) => Promise<void>
) {
  const token = fd.get("requestId");
  if (!token) return prisma.$transaction(write);
  if (typeof token !== "string" || token.length !== 36)
    throw Error("Invalid operation");
  const operation = action + ":" + token;
  const digest = createHash("sha256")
    .update(JSON.stringify([...fd.entries()]))
    .digest("hex");
  try {
    await prisma.$transaction(async tx => {
      await tx.mobileWrite.create({ data: { userId, operation, digest } });
      await write(tx);
    });
  } catch (e) {
    if (
      !(e instanceof Prisma.PrismaClientKnownRequestError) ||
      e.code !== "P2002"
    )
      throw e;
    const previous = await prisma.mobileWrite.findUnique({
      where: { userId_operation: { userId, operation } },
    });
    if (previous?.digest !== digest) throw e;
  }
}
