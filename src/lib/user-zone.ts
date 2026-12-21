import { prisma } from "@/lib/db";
import { localDateKey, safeZone } from "@/lib/local-date";

/** The account's IANA timezone (validated; UTC when the stored value is unusable). */
export async function getUserZone(userId: string): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  return safeZone(user?.timezone);
}

/** Today's local date key for the account. */
export async function getUserTodayKey(
  userId: string,
  now = new Date()
): Promise<string> {
  return localDateKey(now, await getUserZone(userId));
}
