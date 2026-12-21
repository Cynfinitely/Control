import { describe, expect, it } from "vitest";
import { previewModeChange, isFlexible, type ModeBlock } from "./modes";
import { buildEffectivePlan } from "./effective";

function block(partial: Partial<ModeBlock> & { id: string }): ModeBlock {
  return {
    title: partial.id,
    kind: "custom",
    status: "planned",
    startTime: "09:00",
    endTime: "10:00",
    flex: "auto",
    optional: false,
    originalStartTime: null,
    originalEndTime: null,
    ...partial,
  };
}

/** Applies a preview the way applyDayMode does. */
function apply(blocks: ModeBlock[], mode: "normal" | "busy" | "recovery") {
  const preview = previewModeChange(blocks, mode);
  const byId = new Map(preview.changes.map(c => [c.id, c]));
  return blocks.map(b => {
    const c = byId.get(b.id);
    return c && b.status === "planned" ? { ...b, ...c.after } : b;
  });
}

const tuesday = [
  block({ id: "deep", startTime: "09:00", endTime: "11:00" }),
  block({
    id: "event",
    title: "Tuesday event",
    startTime: "18:00",
    endTime: "20:00",
    flex: "fixed",
  }),
  block({ id: "gym", kind: "workout", startTime: "07:00", endTime: "08:00" }),
  block({ id: "pray", kind: "prayer", startTime: "13:00", endTime: "13:15" }),
];

describe("day modes", () => {
  it("Busy shortens flexible blocks and never touches a fixed Tuesday event", () => {
    const busy = apply(tuesday, "busy");
    const get = (id: string) => busy.find(b => b.id === id)!;
    expect(get("deep")).toMatchObject({
      startTime: "09:00",
      endTime: "10:00",
      originalEndTime: "11:00",
    });
    expect(get("event")).toMatchObject({
      startTime: "18:00",
      endTime: "20:00",
    });
    expect(get("pray").endTime).toBe("13:15");
  });

  it("Recovery makes workouts optional without shortening", () => {
    const rec = apply(tuesday, "recovery");
    expect(rec.find(b => b.id === "gym")).toMatchObject({
      optional: true,
      endTime: "08:00",
    });
    expect(rec.find(b => b.id === "deep")?.optional).toBe(false);
    const plan = buildEffectivePlan(
      "2026-12-22",
      "recovery",
      rec.map(b => ({ ...b, linkType: null, linkId: null }))
    );
    expect(plan.blocks.find(b => b.id === "gym")?.open).toBe(false);
  });

  it("repeated switches never stack and Normal restores exactly", () => {
    let day = tuesday;
    for (const mode of [
      "busy",
      "busy",
      "recovery",
      "busy",
      "normal",
    ] as const) {
      day = apply(day, mode);
    }
    expect(day).toEqual(tuesday);
    // Busy applied twice equals once.
    expect(apply(apply(tuesday, "busy"), "busy")).toEqual(
      apply(tuesday, "busy")
    );
    expect(
      previewModeChange(apply(tuesday, "busy"), "busy").changes
    ).toHaveLength(0);
  });

  it("keeps manual edits and completed or skipped blocks", () => {
    const busy = apply(tuesday, "busy");
    // The user edits "deep" by hand (updatePlanBlock clears the originals).
    const edited = busy.map(b =>
      b.id === "deep"
        ? {
            ...b,
            endTime: "10:30",
            originalStartTime: null,
            originalEndTime: null,
          }
        : b
    );
    const done = edited.map(b =>
      b.id === "gym" ? { ...b, status: "done" } : b
    );
    const normal = apply(done, "normal");
    expect(normal.find(b => b.id === "deep")?.endTime).toBe("10:30");
    expect(normal.find(b => b.id === "gym")?.status).toBe("done");
    // Skipped blocks are never adjusted.
    const skipped = tuesday.map(b =>
      b.id === "deep" ? { ...b, status: "skipped" } : b
    );
    expect(previewModeChange(skipped, "busy").changes.map(c => c.id)).toEqual([
      "gym",
    ]);
  });

  it("only shortens the selected flexible blocks", () => {
    const preview = previewModeChange(tuesday, "busy", new Set(["gym"]));
    expect(preview.changes.map(c => c.id)).toEqual(["gym"]);
  });

  it("handles blocks that cross midnight", () => {
    const late = [block({ id: "late", startTime: "23:00", endTime: "01:00" })];
    const busy = apply(late, "busy");
    expect(busy[0]).toMatchObject({ startTime: "23:00", endTime: "00:00" });
    expect(apply(busy, "normal")[0]).toMatchObject({ endTime: "01:00" });
  });

  it("reports overlaps with fixed commitments", () => {
    const clash = [
      ...tuesday,
      block({ id: "call", startTime: "19:00", endTime: "19:30" }),
    ];
    expect(previewModeChange(clash, "busy").conflicts[0]).toMatch(
      /Tuesday event/
    );
  });

  it("derives flexibility from the kind unless set", () => {
    expect(isFlexible({ kind: "prayer", flex: "auto" })).toBe(false);
    expect(isFlexible({ kind: "prayer", flex: "flexible" })).toBe(true);
    expect(isFlexible({ kind: "custom", flex: "fixed" })).toBe(false);
  });
});
