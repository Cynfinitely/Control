import { describe, expect, it } from "vitest";
import {
  buildTodayQueue,
  followUpDueLabel,
  reachOutReason,
  type QueueContact,
} from "./networking-queue";

const now = new Date("2026-08-25T12:00:00");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);
const inDays = (n: number) => new Date(now.getTime() + n * 86_400_000);

function person(id: string, over: Partial<QueueContact> = {}): QueueContact {
  return {
    id,
    name: id,
    relationship: "friend",
    org: null,
    role: null,
    phone: null,
    email: null,
    pinned: false,
    birthday: null,
    touchCadenceDays: 7,
    snoozedUntil: null,
    lastTouch: daysAgo(1),
    lastTouchType: "call",
    lastNote: null,
    ...over,
  };
}

describe("buildTodayQueue", () => {
  it("ranks drifting people by how far past their rhythm they are", () => {
    const q = buildTodayQueue({
      contacts: [
        person("slight", { lastTouch: daysAgo(9) }),
        person("far", { lastTouch: daysAgo(30) }),
        person("never", { lastTouch: null }),
        person("fine"),
      ],
      followUps: [],
      now,
    });
    expect(q.reachOut.map(r => r.contact.id)).toEqual([
      "far",
      "slight",
      "never",
    ]);
    expect(q.reachOut[0].daysOverdue).toBe(23);
    expect(q.counts.drifting).toBe(3);
  });

  it("boosts pinned people and skips snoozed or untracked people", () => {
    const q = buildTodayQueue({
      contacts: [
        person("a", { lastTouch: daysAgo(12) }),
        person("pinned", { lastTouch: daysAgo(9), pinned: true }),
        person("snoozed", { lastTouch: daysAgo(40), snoozedUntil: inDays(3) }),
        person("off", { lastTouch: daysAgo(400), touchCadenceDays: 0 }),
      ],
      followUps: [],
      now,
    });
    expect(q.reachOut.map(r => r.contact.id)).toEqual(["pinned", "a"]);
  });

  it("lists due follow-ups first and keeps those people out of reach-out", () => {
    const q = buildTodayQueue({
      contacts: [person("sam", { lastTouch: daysAgo(30) }), person("kim")],
      followUps: [
        { id: "f1", contactId: "sam", note: "send CV", dueDate: daysAgo(2) },
        { id: "f2", contactId: "kim", note: "whenever", dueDate: null },
        { id: "f3", contactId: "kim", note: "later", dueDate: inDays(3) },
        { id: "f4", contactId: "ghost", note: "deleted", dueDate: daysAgo(1) },
      ],
      now,
    });
    expect(q.followUpsDue.map(f => f.id)).toEqual(["f1", "f2"]);
    expect(q.followUpsDue[0].daysUntil).toBe(-2);
    expect(q.reachOut).toHaveLength(0);
    expect(q.comingUp).toEqual([expect.objectContaining({ kind: "followup" })]);
  });

  it("gathers birthdays and due-soon people under coming up, soonest first", () => {
    const q = buildTodayQueue({
      contacts: [
        person("bday", { birthday: new Date("1990-08-27") }),
        person("soon", { lastTouch: daysAgo(6) }),
        person("far-bday", { birthday: new Date("1990-12-01") }),
      ],
      followUps: [],
      now,
    });
    expect(
      q.comingUp.map(c => (c.kind === "followup" ? c.kind : c.contact.id))
    ).toEqual(["soon", "bday"]);
    expect(q.counts.birthdaysThisWeek).toBe(1);
  });
});

describe("labels", () => {
  it("describes follow-up timing", () => {
    expect(followUpDueLabel(null)).toBe("No date");
    expect(followUpDueLabel(0)).toBe("Due today");
    expect(followUpDueLabel(-1)).toBe("1 day late");
    expect(followUpDueLabel(-4)).toBe("4 days late");
    expect(followUpDueLabel(1)).toBe("Tomorrow");
    expect(followUpDueLabel(5)).toBe("In 5 days");
  });

  it("explains why someone needs a nudge", () => {
    const q = buildTodayQueue({
      contacts: [
        person("a", { lastTouch: daysAgo(44), touchCadenceDays: 30 }),
        person("b", { lastTouch: null }),
      ],
      followUps: [],
      now,
    });
    expect(reachOutReason(q.reachOut[0])).toBe(
      "6 weeks since you were in touch · 2 weeks past your rhythm"
    );
    expect(reachOutReason(q.reachOut[1])).toBe(
      "You haven't logged anything with them yet"
    );
  });
});
