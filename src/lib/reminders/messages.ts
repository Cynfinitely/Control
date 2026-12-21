import type { EffectiveBlock, EffectivePlan } from "@/lib/plan/effective";
import { formatMinutesToTime } from "@/lib/plan/time";

/**
 * Plan-aware reminder messages (#16), in Turkish. Pure: the caller loads the
 * live effective plan right before sending and passes it in, so a block moved
 * or cancelled after the morning message is reflected in the next one.
 *
 * Nothing is assumed: no fixed weekday events, no holiday cutoffs, no invented
 * completions. Done, skipped, optional (Recovery) and superseded blocks are
 * never prompted. By default only times and counts leave the app; titles are
 * included only when the user opts in.
 */

export const REMINDER_SLOTS = [
  "morning",
  "afternoon",
  "night",
  "sundayReview",
] as const;
export type ReminderSlot = (typeof REMINDER_SLOTS)[number];

export function isReminderSlot(value: unknown): value is ReminderSlot {
  return (
    typeof value === "string" &&
    (REMINDER_SLOTS as readonly string[]).includes(value)
  );
}

export const SLOT_LABELS: Record<ReminderSlot, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  night: "Night",
  sundayReview: "Sunday review",
};

export type ReminderPrivacy = "private" | "titles";

export type MessageContext = {
  slot: ReminderSlot;
  plan: EffectivePlan;
  /** Local minutes since midnight at send time. */
  nowMinutes: number;
  /** A workout was already logged today: no workout prompt. */
  workoutLogged: boolean;
  /** Block ids whose linked todo / follow-up is done or gone. */
  supersededIds: ReadonlySet<string>;
  /** Habits with no answer yet today (night only). */
  unloggedHabits: number;
  reviewCompleted: boolean;
  privacy: ReminderPrivacy;
  quietWhenEmpty: boolean;
  /** Absolute link to the day's plan and to the review. */
  dayUrl: string;
  reviewUrl: string;
};

export type BuiltMessage =
  { kind: "send"; text: string } | { kind: "quiet"; reason: string };

function time(m: number): string {
  return formatMinutesToTime(m % 1440);
}

function describe(b: EffectiveBlock, privacy: ReminderPrivacy): string {
  const span = `${time(b.startMinutes)}–${time(b.endMinutes)}`;
  return privacy === "titles" ? `${span} ${b.title}` : span;
}

/** Blocks still worth a reminder: open and not superseded. */
function liveBlocks(ctx: MessageContext): EffectiveBlock[] {
  return ctx.plan.blocks.filter(
    b =>
      b.open &&
      !ctx.supersededIds.has(b.id) &&
      !(b.kind === "workout" && ctx.workoutLogged)
  );
}

function modeLine(ctx: MessageContext): string | null {
  if (ctx.plan.mode === "recovery")
    return "Toparlanma günü: antrenman ve içerik üretimi isteğe bağlı.";
  if (ctx.plan.mode === "busy") return "Yoğun gün: esnek bloklar kısaltıldı.";
  return null;
}

function finish(
  ctx: MessageContext,
  lines: (string | null)[],
  emptyText: string,
  hasContent: boolean
): BuiltMessage {
  if (!hasContent) {
    if (ctx.quietWhenEmpty)
      return { kind: "quiet", reason: "nothing-remaining" };
    lines = [lines[0], emptyText];
  }
  return {
    kind: "send",
    text: [...lines.filter(Boolean), `Günün planı: ${ctx.dayUrl}`].join("\n"),
  };
}

export function buildReminderMessage(ctx: MessageContext): BuiltMessage {
  const live = liveBlocks(ctx);

  if (ctx.slot === "sundayReview") {
    if (ctx.reviewCompleted)
      return { kind: "quiet", reason: "review-completed" };
    return {
      kind: "send",
      text: `Haftalık değerlendirme zamanı. Birkaç dakikanı ayır ve gelecek hafta için tek bir değişiklik seç.\n${ctx.reviewUrl}`,
    };
  }

  if (ctx.slot === "morning") {
    const upcoming = live.filter(b => b.endMinutes > ctx.nowMinutes);
    const priority = upcoming.find(b => b.kind !== "workout");
    const workout = upcoming.find(b => b.kind === "workout");
    return finish(
      ctx,
      [
        "Günaydın!",
        modeLine(ctx),
        priority
          ? `Sıradaki öncelik: ${describe(priority, ctx.privacy)}`
          : null,
        workout ? `Antrenman: ${describe(workout, ctx.privacy)}` : null,
        upcoming.length > 0 ? `Bugün ${upcoming.length} açık blok var.` : null,
      ],
      "Bugün için planlanmış açık blok yok.",
      upcoming.length > 0
    );
  }

  if (ctx.slot === "afternoon") {
    const evening = live.filter(b => b.startMinutes >= ctx.nowMinutes);
    return finish(
      ctx,
      [
        "Akşam için kalanlar:",
        modeLine(ctx),
        ...evening.slice(0, 6).map(b => `• ${describe(b, ctx.privacy)}`),
        evening.length > 6 ? `…ve ${evening.length - 6} blok daha.` : null,
      ],
      "Akşam için kalan bir şey yok.",
      evening.length > 0
    );
  }

  // Night: only what is still unlogged.
  const unmarked = live.filter(b => b.endMinutes <= ctx.nowMinutes);
  const habits = ctx.unloggedHabits;
  return finish(
    ctx,
    [
      "Gün bitmeden:",
      unmarked.length > 0 ? `İşaretlenmemiş ${unmarked.length} blok:` : null,
      ...unmarked.slice(0, 6).map(b => `• ${describe(b, ctx.privacy)}`),
      habits > 0 ? `Kaydedilmemiş ${habits} alışkanlık.` : null,
    ],
    "Her şey işaretlenmiş. İyi geceler!",
    unmarked.length > 0 || habits > 0
  );
}
