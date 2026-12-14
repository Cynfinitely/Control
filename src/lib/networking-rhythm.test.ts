import { describe, expect, it } from "vitest";
import {
  birthdayLabel,
  contactStatus,
  daysUntilDue,
  nextBirthday,
  rhythmDays,
  rhythmLabel,
  rhythmProgress,
  statusDetail,
} from "./networking-rhythm";

const now = new Date("2026-08-25T12:00:00");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

describe("rhythmDays / rhythmLabel", () => {
  it("defaults null to 30 days and treats 0 as no rhythm", () => {
    expect(rhythmDays(null)).toBe(30);
    expect(rhythmDays(0)).toBe(0);
    expect(rhythmDays(14)).toBe(14);
    expect(rhythmLabel(null)).toBe("Monthly");
    expect(rhythmLabel(0)).toBe("No rhythm");
    expect(rhythmLabel(10)).toBe("Every 10 days");
  });
});

describe("contactStatus", () => {
  it("covers every status", () => {
    expect(contactStatus({ lastTouch: null, touchCadenceDays: 7 }, now)).toBe(
      "never"
    );
    expect(
      contactStatus({ lastTouch: daysAgo(10), touchCadenceDays: 7 }, now)
    ).toBe("drifting");
    expect(
      contactStatus({ lastTouch: daysAgo(6), touchCadenceDays: 7 }, now)
    ).toBe("due-soon");
    expect(
      contactStatus({ lastTouch: daysAgo(2), touchCadenceDays: 7 }, now)
    ).toBe("on-track");
    expect(
      contactStatus({ lastTouch: daysAgo(100), touchCadenceDays: 0 }, now)
    ).toBe("untracked");
  });

  it("puts snoozed people aside until the snooze ends", () => {
    const c = {
      lastTouch: daysAgo(40),
      touchCadenceDays: null,
      snoozedUntil: new Date("2026-09-01T00:00:00"),
    };
    expect(contactStatus(c, now)).toBe("snoozed");
    expect(contactStatus(c, new Date("2026-09-02T09:00:00"))).toBe("drifting");
  });

  it("is exactly on time on the due day", () => {
    expect(
      contactStatus({ lastTouch: daysAgo(7), touchCadenceDays: 7 }, now)
    ).toBe("due-soon");
  });
});

describe("due dates and progress", () => {
  it("reports days until due and overdue", () => {
    expect(
      daysUntilDue({ lastTouch: daysAgo(3), touchCadenceDays: 7 }, now)
    ).toBe(4);
    expect(
      daysUntilDue({ lastTouch: daysAgo(10), touchCadenceDays: 7 }, now)
    ).toBe(-3);
    expect(daysUntilDue({ lastTouch: null, touchCadenceDays: 7 }, now)).toBe(
      null
    );
  });

  it("clamps progress for meters", () => {
    expect(
      rhythmProgress({ lastTouch: daysAgo(15), touchCadenceDays: 30 }, now)
    ).toBe(0.5);
    expect(
      rhythmProgress({ lastTouch: daysAgo(300), touchCadenceDays: 30 }, now)
    ).toBe(1.5);
    expect(
      rhythmProgress({ lastTouch: daysAgo(3), touchCadenceDays: 0 }, now)
    ).toBeNull();
  });

  it("describes the status in words", () => {
    expect(
      statusDetail({ lastTouch: daysAgo(10), touchCadenceDays: 7 }, now)
    ).toBe("3 days overdue");
    expect(
      statusDetail({ lastTouch: daysAgo(6), touchCadenceDays: 7 }, now)
    ).toBe("Due in 1 day");
    expect(
      statusDetail({ lastTouch: daysAgo(7), touchCadenceDays: 7 }, now)
    ).toBe("Due today");
    expect(statusDetail({ lastTouch: null, touchCadenceDays: 7 }, now)).toBe(
      "No logs yet"
    );
  });
});

describe("nextBirthday", () => {
  it("counts days to this year's or next year's birthday", () => {
    const b = nextBirthday(new Date("1990-08-27"), now);
    expect(b).toEqual({ dateKey: "2026-08-27", daysUntil: 2, turning: 36 });
    const past = nextBirthday(new Date("1990-03-01"), now);
    expect(past?.dateKey).toBe("2027-03-01");
  });

  it("treats today as day 0", () => {
    expect(nextBirthday(new Date("2000-08-25"), now)?.daysUntil).toBe(0);
  });

  it("moves Feb 29 to Feb 28 in non-leap years", () => {
    const b = nextBirthday(
      new Date("2000-02-29"),
      new Date("2027-02-01T10:00:00")
    );
    expect(b?.dateKey).toBe("2027-02-28");
    const leap = nextBirthday(
      new Date("2000-02-29"),
      new Date("2028-02-01T10:00:00")
    );
    expect(leap?.dateKey).toBe("2028-02-29");
  });

  it("uses the given time zone for today", () => {
    // 23:30 UTC on Aug 26 is already Aug 27 in Istanbul.
    const late = new Date("2026-08-26T23:30:00Z");
    expect(
      nextBirthday(new Date("1990-08-27"), late, "Europe/Istanbul")?.daysUntil
    ).toBe(0);
    expect(nextBirthday(new Date("1990-08-27"), late, "UTC")?.daysUntil).toBe(
      1
    );
  });

  it("labels upcoming birthdays", () => {
    expect(birthdayLabel({ dateKey: "x", daysUntil: 0, turning: 30 })).toBe(
      "Today · turns 30"
    );
    expect(birthdayLabel({ dateKey: "x", daysUntil: 1, turning: null })).toBe(
      "Tomorrow"
    );
    expect(birthdayLabel({ dateKey: "x", daysUntil: 5, turning: null })).toBe(
      "In 5 days"
    );
  });
});
