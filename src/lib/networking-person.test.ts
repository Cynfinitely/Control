import { describe, expect, it } from "vitest";
import {
  avatarSlot,
  conversationStarter,
  initials,
  personStats,
} from "./networking-person";

describe("personStats", () => {
  it("summarises touches, first contact, average gap and topics", () => {
    const stats = personStats([
      { date: new Date("2026-08-21T10:00:00"), topics: "kids, work" },
      { date: new Date("2026-08-01T10:00:00"), topics: "work" },
      { date: new Date("2026-08-11T10:00:00"), topics: null },
    ]);
    expect(stats.touches).toBe(3);
    expect(stats.firstTouch).toEqual(new Date("2026-08-01T10:00:00"));
    expect(stats.averageGapDays).toBe(10);
    expect(stats.topTopics).toEqual([
      { topic: "work", count: 2 },
      { topic: "kids", count: 1 },
    ]);
  });

  it("has no average gap with fewer than two logs", () => {
    expect(personStats([]).averageGapDays).toBeNull();
    expect(personStats([]).firstTouch).toBeNull();
  });
});

describe("conversationStarter", () => {
  it("prefers the note, then topics", () => {
    expect(conversationStarter("  New job\n at Acme ", "work")).toBe(
      "New job at Acme"
    );
    expect(conversationStarter(null, "kids, travel")).toBe("kids, travel");
    expect(conversationStarter("", null)).toBeNull();
    expect(conversationStarter("a".repeat(200), null, 10)).toBe("aaaaaaaaa…");
  });
});

describe("initials / avatarSlot", () => {
  it("takes first and last initials", () => {
    expect(initials("Ada King Lovelace")).toBe("AL");
    expect(initials("sam")).toBe("S");
    expect(initials("  ")).toBe("?");
  });

  it("gives a stable slot within range", () => {
    expect(avatarSlot("abc", 6)).toBe(avatarSlot("abc", 6));
    expect(avatarSlot("abc", 6)).toBeGreaterThanOrEqual(0);
    expect(avatarSlot("abc", 6)).toBeLessThan(6);
  });
});
