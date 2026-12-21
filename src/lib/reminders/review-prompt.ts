import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  hhmmToMinutes,
  isoWeekKey,
  localDateKey,
  localMinutes,
  localWeekday,
} from "@/lib/local-date";
import { parseDisabledModules } from "@/lib/modules";

/**
 * Optional Sunday weekly-review prompt (#18): an in-app notification linking
 * to the review, sent once per ISO week at or after the user's local prompt
 * time on Sunday, and skipped when that week's review is already complete.
 * The notification carries no personal data, only a link.
 */

/** True when `now` is Sunday at or after `time` in `zone`. */
export function reviewPromptDue(
  now: Date,
  zone: string,
  time: string
): boolean {
  const target = hhmmToMinutes(time);
  if (target === null) return false;
  return localWeekday(now, zone) === 0 && localMinutes(now, zone) >= target;
}

export async function processReviewPrompts(now = new Date()) {
  const users = await prisma.user.findMany({
    where: { reviewPromptTime: { not: null } },
    select: {
      id: true,
      timezone: true,
      reviewPromptTime: true,
      disabledModules: true,
    },
  });

  let created = 0;
  for (const user of users) {
    if (parseDisabledModules(user.disabledModules).includes("review")) continue;
    if (!reviewPromptDue(now, user.timezone, user.reviewPromptTime!)) continue;
    const weekKey = isoWeekKey(localDateKey(now, user.timezone));
    const review = await prisma.weeklyReview.findUnique({
      where: { userId_weekKey: { userId: user.id, weekKey } },
      select: { completedAt: true },
    });
    if (review?.completedAt) continue;
    try {
      await prisma.notification.create({
        data: {
          userId: user.id,
          title: "Time for your weekly review",
          body: "A few minutes to look back and pick one change for next week.",
          dueAt: now,
          sourceType: "review",
          sourceId: weekKey,
          dedupeKey: `review-prompt:${weekKey}`,
          href: "/dashboard/review",
        },
      });
      created++;
    } catch (err) {
      // Already prompted this week.
      if (
        !(err instanceof Prisma.PrismaClientKnownRequestError) ||
        err.code !== "P2002"
      )
        throw err;
    }
  }
  return { created };
}
