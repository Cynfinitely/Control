import { prisma } from "@/lib/db";
import {
  keyFromPlanDate,
  planDateFromKey,
  addDaysToKey,
} from "@/lib/local-date";

/** Everything the YouTube page needs for one account and one week. */
export async function getYoutubeData(
  userId: string,
  weekStart: string,
  weekEnd: string
) {
  const [user, videos, logs, snapshots, blocks] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { subscriberGoal: true },
    }),
    prisma.video.findMany({
      where: { userId },
      orderBy: [{ updatedAt: "desc" }],
      select: {
        id: true,
        title: true,
        series: true,
        format: true,
        stage: true,
        url: true,
        publishedDate: true,
      },
    }),
    prisma.productionLog.findMany({
      where: { userId },
      orderBy: [{ dateKey: "desc" }, { createdAt: "desc" }],
      take: 200,
      select: {
        id: true,
        kind: true,
        minutes: true,
        dateKey: true,
        note: true,
        videoId: true,
        planBlockId: true,
      },
    }),
    prisma.channelSnapshot.findMany({
      where: { userId },
      orderBy: { dateKey: "asc" },
      select: {
        id: true,
        dateKey: true,
        subscribers: true,
        watchHours: true,
        windowDays: true,
      },
    }),
    prisma.planBlock.findMany({
      where: {
        userId,
        deletedAt: null,
        kind: "content",
        planDate: {
          gte: planDateFromKey(weekStart),
          lt: planDateFromKey(addDaysToKey(weekEnd, 1)),
        },
      },
      orderBy: [{ planDate: "asc" }, { startTime: "asc" }],
      select: {
        id: true,
        title: true,
        planDate: true,
        startTime: true,
        endTime: true,
        status: true,
        linkType: true,
        linkId: true,
      },
    }),
  ]);

  return {
    goal: user?.subscriberGoal ?? null,
    videos,
    logs,
    snapshots,
    blocks: blocks.map(b => ({ ...b, dateKey: keyFromPlanDate(b.planDate) })),
  };
}
