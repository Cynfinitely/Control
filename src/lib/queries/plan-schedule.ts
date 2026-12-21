import { prisma } from "@/lib/db";
import { cacheTag, cachedQuery } from "@/lib/cache";
import {
  resolveRange,
  type OverrideRow,
  type ResolvedDay,
  type ScheduleRow,
  type TemplateRef,
} from "@/lib/plan/resolve-template";

export type PlanScheduleData = {
  autoApply: boolean;
  schedule: ScheduleRow[];
  overrides: (OverrideRow & { label: string | null })[];
  templates: TemplateRef[];
};

export async function getPlanSchedule(
  userId: string
): Promise<PlanScheduleData> {
  return cachedQuery(
    ["plan-schedule", userId],
    [cacheTag("plan", userId)],
    async () => {
      const [user, schedule, overrides, templates] = await Promise.all([
        prisma.user.findUnique({
          where: { id: userId },
          select: { planAutoApply: true },
        }),
        prisma.planTemplateSchedule.findMany({
          where: { userId },
          select: { weekday: true, templateId: true },
          orderBy: { weekday: "asc" },
        }),
        prisma.planDateOverride.findMany({
          where: { userId },
          orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            startDate: true,
            endDate: true,
            templateId: true,
            dayOff: true,
            label: true,
            createdAt: true,
          },
        }),
        prisma.planTemplate.findMany({
          where: { userId },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        }),
      ]);
      return {
        autoApply: user?.planAutoApply ?? false,
        schedule,
        overrides,
        templates,
      };
    }
  );
}

/** Resolved template for each of the next `days` local dates. */
export function previewSchedule(
  data: PlanScheduleData,
  fromKey: string,
  days = 14
): ResolvedDay[] {
  return resolveRange(
    fromKey,
    days,
    data.schedule,
    data.overrides,
    data.templates
  );
}
