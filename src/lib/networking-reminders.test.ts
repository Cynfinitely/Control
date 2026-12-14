import { describe, expect, it } from "vitest";
import { computeNetworkingNotifications } from "./networking-reminders";

const now = new Date("2026-08-25T08:00:00Z");

describe("computeNetworkingNotifications", () => {
  it("notifies for follow-ups due by the end of today, not later ones", () => {
    const out = computeNetworkingNotifications({
      contacts: [],
      followUps: [
        {
          id: "late",
          contactId: "c1",
          contactName: "Sam",
          note: "Send the deck",
          dueDate: new Date("2026-08-23T00:00:00Z"),
        },
        {
          id: "today",
          contactId: "c1",
          contactName: "Sam",
          note: "Call back",
          dueDate: new Date("2026-08-25T20:00:00Z"),
        },
        {
          id: "tomorrow",
          contactId: "c1",
          contactName: "Sam",
          note: "Later",
          dueDate: new Date("2026-08-26T09:00:00Z"),
        },
        {
          id: "undated",
          contactId: "c1",
          contactName: "Sam",
          note: "Whenever",
          dueDate: null,
        },
      ],
      now,
      zone: "UTC",
    });
    expect(out.map(n => n.sourceId)).toEqual(["late", "today"]);
    expect(out[0]).toMatchObject({
      title: "Follow up with Sam",
      body: "Send the deck",
      dedupeKey: "followup:late",
      href: "/dashboard/networking/c1",
      sourceType: "followup",
    });
    // Never scheduled in the future relative to now.
    expect(out[1].dueAt).toEqual(now);
  });

  it("notifies the day before and on the birthday with separate keys", () => {
    const contacts = [
      { id: "b", name: "Ada", birthday: new Date("1990-08-26") },
      { id: "x", name: "Far", birthday: new Date("1990-10-01") },
      { id: "n", name: "None", birthday: null },
    ];
    const before = computeNetworkingNotifications({
      contacts,
      followUps: [],
      now,
      zone: "UTC",
    });
    expect(before).toHaveLength(1);
    expect(before[0].title).toBe("Ada's birthday is tomorrow");
    expect(before[0].body).toContain("They turn 36");

    const onDay = computeNetworkingNotifications({
      contacts,
      followUps: [],
      now: new Date("2026-08-26T08:00:00Z"),
      zone: "UTC",
    });
    expect(onDay[0].title).toBe("Ada's birthday is today");
    expect(onDay[0].dedupeKey).not.toBe(before[0].dedupeKey);
  });
});
