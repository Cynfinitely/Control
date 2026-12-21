import {
  blockDurationMinutes,
  formatMinutesToTime,
  parseTimeToMinutes,
} from "./time";

/**
 * Day modes (#13). A mode adapts one local date without touching the saved
 * template: Busy shortens flexible blocks, Recovery makes workouts and content
 * production optional. Nothing is ever moved to another day.
 *
 * Switching is always "restore the previous mode's changes, then apply the new
 * one", so repeated switches never stack and returning to Normal can't
 * duplicate anything (modes only update existing blocks).
 */

export const DAY_MODES = ["normal", "busy", "recovery"] as const;
export type DayMode = (typeof DAY_MODES)[number];

export function isDayMode(value: unknown): value is DayMode {
  return (
    typeof value === "string" &&
    (DAY_MODES as readonly string[]).includes(value)
  );
}

export const DAY_MODE_LABELS: Record<DayMode, string> = {
  normal: "Normal",
  busy: "Busy",
  recovery: "Recovery",
};

export const BLOCK_FLEX = ["auto", "fixed", "flexible"] as const;
export type BlockFlex = (typeof BLOCK_FLEX)[number];

export function isBlockFlex(value: unknown): value is BlockFlex {
  return (
    typeof value === "string" &&
    (BLOCK_FLEX as readonly string[]).includes(value)
  );
}

/** Kinds that are flexible unless marked fixed. Prayers, meals and follow-ups are anchored. */
const FLEXIBLE_KINDS = new Set(["custom", "todo", "workout", "content"]);
/** Kinds Recovery mode makes optional. */
const RECOVERY_OPTIONAL_KINDS = new Set(["workout", "content"]);

const BUSY_FACTOR = 0.5;
const MIN_BUSY_MINUTES = 15;

export type ModeBlock = {
  id: string;
  title: string;
  kind: string;
  status: string;
  startTime: string;
  endTime: string;
  flex: string;
  optional: boolean;
  originalStartTime: string | null;
  originalEndTime: string | null;
};

export type ModeChange = {
  id: string;
  title: string;
  action: "shorten" | "make-optional" | "restore";
  before: { startTime: string; endTime: string; optional: boolean };
  after: {
    startTime: string;
    endTime: string;
    optional: boolean;
    originalStartTime: string | null;
    originalEndTime: string | null;
  };
};

export function isFlexible(block: Pick<ModeBlock, "flex" | "kind">): boolean {
  if (block.flex === "fixed") return false;
  if (block.flex === "flexible") return true;
  return FLEXIBLE_KINDS.has(block.kind);
}

/** Only planned blocks are ever adjusted; done and skipped ones are history. */
function adjustable(block: ModeBlock): boolean {
  return block.status === "planned";
}

/** Undo every mode adjustment still in place (blocks edited by hand lost their originals). */
function restore(blocks: readonly ModeBlock[]): {
  blocks: ModeBlock[];
  changes: ModeChange[];
} {
  const changes: ModeChange[] = [];
  const out = blocks.map(b => {
    const shortened =
      b.originalStartTime !== null && b.originalEndTime !== null;
    if (!adjustable(b) || (!shortened && !b.optional)) return b;
    const next: ModeBlock = {
      ...b,
      startTime: shortened ? b.originalStartTime! : b.startTime,
      endTime: shortened ? b.originalEndTime! : b.endTime,
      optional: false,
      originalStartTime: null,
      originalEndTime: null,
    };
    changes.push({
      id: b.id,
      title: b.title,
      action: "restore",
      before: {
        startTime: b.startTime,
        endTime: b.endTime,
        optional: b.optional,
      },
      after: {
        startTime: next.startTime,
        endTime: next.endTime,
        optional: false,
        originalStartTime: null,
        originalEndTime: null,
      },
    });
    return next;
  });
  return { blocks: out, changes };
}

function shortenedEnd(block: ModeBlock): string | null {
  const duration = blockDurationMinutes(block.startTime, block.endTime);
  const start = parseTimeToMinutes(block.startTime);
  if (duration === null || start === null) return null;
  const target = Math.max(
    MIN_BUSY_MINUTES,
    Math.round((duration * BUSY_FACTOR) / 5) * 5
  );
  if (target >= duration) return null;
  return formatMinutesToTime((start + target) % (24 * 60));
}

export type ModePreview = {
  mode: DayMode;
  changes: ModeChange[];
  /** Final state of every block after the switch. */
  blocks: ModeBlock[];
  conflicts: string[];
};

/**
 * What switching the day to `mode` would do. `selected` limits which flexible
 * blocks Busy shortens (default: all of them).
 */
export function previewModeChange(
  current: readonly ModeBlock[],
  mode: DayMode,
  selected?: ReadonlySet<string>
): ModePreview {
  const { blocks: restored, changes: restoreChanges } = restore(current);
  const byId = new Map(restoreChanges.map(c => [c.id, c]));
  const blocks = restored.map(b => ({ ...b }));

  for (const b of blocks) {
    if (!adjustable(b)) continue;
    const before = current.find(c => c.id === b.id)!;

    if (mode === "busy" && isFlexible(b) && (!selected || selected.has(b.id))) {
      const end = shortenedEnd(b);
      if (!end) continue;
      const originalStartTime = b.startTime;
      const originalEndTime = b.endTime;
      b.endTime = end;
      b.originalStartTime = originalStartTime;
      b.originalEndTime = originalEndTime;
      byId.set(b.id, {
        id: b.id,
        title: b.title,
        action: "shorten",
        before: {
          startTime: before.startTime,
          endTime: before.endTime,
          optional: before.optional,
        },
        after: {
          startTime: b.startTime,
          endTime: b.endTime,
          optional: b.optional,
          originalStartTime,
          originalEndTime,
        },
      });
    }

    if (
      mode === "recovery" &&
      RECOVERY_OPTIONAL_KINDS.has(b.kind) &&
      b.flex !== "fixed"
    ) {
      b.optional = true;
      byId.set(b.id, {
        id: b.id,
        title: b.title,
        action: "make-optional",
        before: {
          startTime: before.startTime,
          endTime: before.endTime,
          optional: before.optional,
        },
        after: {
          startTime: b.startTime,
          endTime: b.endTime,
          optional: true,
          originalStartTime: b.originalStartTime,
          originalEndTime: b.originalEndTime,
        },
      });
    }
  }

  // Drop no-op entries (e.g. restore immediately re-applied identically).
  const changes = [...byId.values()].filter(
    c =>
      c.before.startTime !== c.after.startTime ||
      c.before.endTime !== c.after.endTime ||
      c.before.optional !== c.after.optional ||
      current.find(b => b.id === c.id)?.originalStartTime !==
        c.after.originalStartTime
  );

  return { mode, changes, blocks, conflicts: findConflicts(blocks) };
}

/** Overlaps that involve a fixed commitment, which a mode cannot resolve. */
export function findConflicts(blocks: readonly ModeBlock[]): string[] {
  const live = blocks.filter(b => b.status !== "skipped");
  const out: string[] = [];
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      if (!isFlexible(a) && !isFlexible(b)) continue;
      if (isFlexible(a) && isFlexible(b)) continue;
      if (overlaps(a, b)) {
        const fixed = isFlexible(a) ? b : a;
        const other = fixed === a ? b : a;
        out.push(
          `“${other.title}” overlaps the fixed “${fixed.title}” (${fixed.startTime}–${fixed.endTime}).`
        );
      }
    }
  }
  return out;
}

function overlaps(a: ModeBlock, b: ModeBlock): boolean {
  const as = parseTimeToMinutes(a.startTime);
  const ae = parseTimeToMinutes(a.endTime);
  const bs = parseTimeToMinutes(b.startTime);
  const be = parseTimeToMinutes(b.endTime);
  if (as === null || ae === null || bs === null || be === null) return false;
  const aEnd = ae <= as ? ae + 1440 : ae;
  const bEnd = be <= bs ? be + 1440 : be;
  return as < bEnd && bs < aEnd;
}
