import { describe, expect, it } from "vitest";
import {
  buildEffectivePlan,
  type EffectiveBlockInput,
} from "@/lib/plan/effective";
import { buildReminderMessage, type MessageContext } from "./messages";

function block(
  p: Partial<EffectiveBlockInput> & { id: string }
): EffectiveBlockInput {
  return {
    title: p.id,
    startTime: "09:00",
    endTime: "10:00",
    kind: "custom",
    status: "planned",
    optional: false,
    flex: "auto",
    linkType: null,
    linkId: null,
    ...p,
  };
}

function ctx(
  blocks: EffectiveBlockInput[],
  over: Partial<MessageContext> = {},
  mode = "normal"
): MessageContext {
  return {
    slot: "morning",
    plan: buildEffectivePlan("2026-12-22", mode, blocks),
    nowMinutes: 6 * 60,
    workoutLogged: false,
    supersededIds: new Set(),
    unloggedHabits: 0,
    reviewCompleted: false,
    privacy: "private",
    quietWhenEmpty: true,
    dayUrl: "https://control.test/dashboard/plan?day=2026-12-22",
    reviewUrl: "https://control.test/dashboard/review",
    ...over,
  };
}

const text = (m: ReturnType<typeof buildReminderMessage>) =>
  m.kind === "send" ? m.text : `QUIET:${m.reason}`;

const day = [
  block({
    id: "gym",
    title: "Full body A",
    kind: "workout",
    startTime: "07:00",
    endTime: "07:40",
  }),
  block({
    id: "deep",
    title: "Deep work",
    startTime: "09:00",
    endTime: "11:00",
  }),
  block({
    id: "event",
    title: "Tuesday event",
    startTime: "18:00",
    endTime: "20:00",
  }),
];

describe("reminder messages", () => {
  it("morning: next priority, planned workout and a day link, private by default", () => {
    const t = text(buildReminderMessage(ctx(day)));
    expect(t).toContain("Sıradaki öncelik: 09:00–11:00");
    expect(t).toContain("Antrenman: 07:00–07:40");
    expect(t).not.toContain("Deep work");
    expect(t).toContain(
      "Günün planı: https://control.test/dashboard/plan?day=2026-12-22"
    );
  });

  it("includes titles only when the user opts in", () => {
    const t = text(buildReminderMessage(ctx(day, { privacy: "titles" })));
    expect(t).toContain("09:00–11:00 Deep work");
  });

  it("afternoon reflects a block moved after the morning message", () => {
    const moved = day.map(b =>
      b.id === "deep" ? { ...b, startTime: "17:00", endTime: "18:00" } : b
    );
    const t = text(
      buildReminderMessage(
        ctx(moved, { slot: "afternoon", nowMinutes: 16 * 60 + 30 })
      )
    );
    expect(t).toContain("• 17:00–18:00");
    expect(t).toContain("• 18:00–20:00");
  });

  it("never mentions a cancelled Tuesday event", () => {
    const cancelled = day.map(b =>
      b.id === "event" ? { ...b, status: "skipped" } : b
    );
    const m = buildReminderMessage(
      ctx(cancelled, { slot: "afternoon", nowMinutes: 16 * 60 + 30 })
    );
    expect(m).toEqual({ kind: "quiet", reason: "nothing-remaining" });
  });

  it("Recovery mode silences the optional workout", () => {
    const recovery = day.map(b =>
      b.id === "gym" ? { ...b, optional: true } : b
    );
    const t = text(buildReminderMessage(ctx(recovery, {}, "recovery")));
    expect(t).not.toContain("Antrenman:");
    expect(t).toContain("Toparlanma günü");
  });

  it("a logged workout suppresses the duplicate prompt", () => {
    const t = text(buildReminderMessage(ctx(day, { workoutLogged: true })));
    expect(t).not.toContain("Antrenman:");
  });

  it("empty plan: quiet by default, safe fallback otherwise", () => {
    expect(buildReminderMessage(ctx([]))).toEqual({
      kind: "quiet",
      reason: "nothing-remaining",
    });
    const t = text(buildReminderMessage(ctx([], { quietWhenEmpty: false })));
    expect(t).toContain("Bugün için planlanmış açık blok yok.");
    expect(t).toContain("Günün planı:");
  });

  it("night prompts only for unlogged items, and stays quiet when all is done", () => {
    const evening = day.map(b =>
      b.id === "deep" ? { ...b, status: "done" } : b
    );
    const t = text(
      buildReminderMessage(
        ctx(evening, {
          slot: "night",
          nowMinutes: 22 * 60 + 30,
          unloggedHabits: 2,
        })
      )
    );
    expect(t).toContain("İşaretlenmemiş 2 blok");
    expect(t).not.toContain("09:00–11:00");
    expect(t).toContain("Kaydedilmemiş 2 alışkanlık.");

    const allDone = day.map(b => ({ ...b, status: "done" }));
    expect(
      buildReminderMessage(
        ctx(allDone, { slot: "night", nowMinutes: 22 * 60 + 30 })
      )
    ).toEqual({ kind: "quiet", reason: "nothing-remaining" });
  });

  it("skips superseded blocks", () => {
    const t = text(
      buildReminderMessage(ctx(day, { supersededIds: new Set(["deep"]) }))
    );
    expect(t).toContain("Sıradaki öncelik: 18:00–20:00");
  });

  it("Sunday review links to the review and skips a completed one", () => {
    expect(
      text(buildReminderMessage(ctx([], { slot: "sundayReview" })))
    ).toContain("https://control.test/dashboard/review");
    expect(
      buildReminderMessage(
        ctx([], { slot: "sundayReview", reviewCompleted: true })
      )
    ).toEqual({ kind: "quiet", reason: "review-completed" });
  });
});
