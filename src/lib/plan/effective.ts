import { prisma } from "@/lib/db";
import { storedDayRange } from "@/lib/local-date";
import { isDayMode, type DayMode } from "./modes";
import { parseTimeToMinutes } from "./time";

/**
 * The effective plan of one local date: the blocks as they stand now (after
 * template, mode and manual edits) plus the day's mode. Today, Plan and the
 * reminder messages all read the day through `buildEffectivePlan`, so they
 * agree on what is still open.
 */

export type EffectiveBlockInput = {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  kind: string;
  status: string;
  optional: boolean;
  flex: string;
  linkType: string | null;
  linkId: string | null;
};

export type EffectiveBlock = EffectiveBlockInput & {
  startMinutes: number;
  endMinutes: number;
  /** Planned, not optional: something the user still intends to do. */
  open: boolean;
};

export type EffectivePlan = {
  dateKey: string;
  mode: DayMode;
  blocks: EffectiveBlock[];
};

export function buildEffectivePlan(
  dateKey: string,
  mode: string | null | undefined,
  blocks: readonly EffectiveBlockInput[]
): EffectivePlan {
  const out: EffectiveBlock[] = [];
  for (const b of blocks) {
    const start = parseTimeToMinutes(b.startTime);
    const end = parseTimeToMinutes(b.endTime);
    if (start === null || end === null) continue;
    out.push({
      ...b,
      startMinutes: start,
      endMinutes: end <= start ? end + 1440 : end,
      open: b.status === "planned" && !b.optional,
    });
  }
  out.sort(
    (a, b) => a.startMinutes - b.startMinutes || a.id.localeCompare(b.id)
  );
  return { dateKey, mode: isDayMode(mode) ? mode : "normal", blocks: out };
}

export async function getDayMode(
  userId: string,
  dateKey: string
): Promise<DayMode> {
  const state = await prisma.planDayState.findUnique({
    where: { userId_dateKey: { userId, dateKey } },
    select: { mode: true },
  });
  return isDayMode(state?.mode) ? state.mode : "normal";
}

/** Uncached read for the cron path: always the latest blocks. */
export async function loadEffectivePlan(
  userId: string,
  dateKey: string
): Promise<EffectivePlan> {
  const [mode, blocks] = await Promise.all([
    getDayMode(userId, dateKey),
    prisma.planBlock.findMany({
      where: { userId, deletedAt: null, planDate: storedDayRange(dateKey) },
      select: {
        id: true,
        title: true,
        startTime: true,
        endTime: true,
        kind: true,
        status: true,
        optional: true,
        flex: true,
        linkType: true,
        linkId: true,
      },
    }),
  ]);
  return buildEffectivePlan(dateKey, mode, blocks);
}
