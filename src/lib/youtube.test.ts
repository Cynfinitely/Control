import { describe, expect, it } from "vitest";
import {
  actualMinutes,
  goalProgress,
  latestWatchHours,
  plannedMinutes,
  publishedByFormat,
  subscriberChange,
  type SnapshotLite,
} from "./youtube";

const week1 = { start: "2026-12-14", end: "2026-12-20" };
const week2 = { start: "2026-12-21", end: "2026-12-27" };

describe("youtube weekly stats", () => {
  it("counts a video spanning two weeks in the week of each log", () => {
    const logs = [
      { kind: "recording", minutes: 90, dateKey: "2026-12-19" },
      { kind: "editing", minutes: 120, dateKey: "2026-12-22" },
      { kind: "community", minutes: 15, dateKey: "2026-12-22" },
    ];
    expect(actualMinutes(logs, week1)).toMatchObject({
      recording: 90,
      total: 90,
    });
    expect(actualMinutes(logs, week2)).toMatchObject({
      editing: 120,
      community: 15,
      total: 135,
    });
  });

  it("counts published videos once, by format, in the week they went live", () => {
    const videos = [
      {
        id: "a",
        format: "long",
        stage: "published",
        publishedDate: "2026-12-23",
      },
      {
        id: "b",
        format: "short",
        stage: "published",
        publishedDate: "2026-12-24",
      },
      { id: "c", format: "short", stage: "editing", publishedDate: null },
    ];
    expect(publishedByFormat(videos, week1).total).toBe(0);
    expect(publishedByFormat(videos, week2)).toMatchObject({
      long: 1,
      short: 1,
      total: 2,
    });
    // Editing a published video (new title, same date) changes nothing;
    // moving its date moves it to that week.
    const edited = videos.map(v =>
      v.id === "a" ? { ...v, publishedDate: "2026-12-18" } : v
    );
    expect(publishedByFormat(edited, week1).total).toBe(1);
    expect(publishedByFormat(edited, week2).total).toBe(1);
  });

  it("separates planned from actual time and ignores skipped blocks", () => {
    const blocks = [
      {
        dateKey: "2026-12-22",
        startTime: "20:00",
        endTime: "21:30",
        status: "done",
      },
      {
        dateKey: "2026-12-23",
        startTime: "20:00",
        endTime: "21:00",
        status: "skipped",
      },
      {
        dateKey: "2026-12-28",
        startTime: "20:00",
        endTime: "21:00",
        status: "planned",
      },
    ];
    expect(plannedMinutes(blocks, week2)).toBe(90);
  });

  const snaps: SnapshotLite[] = [
    {
      dateKey: "2026-12-13",
      subscribers: 1000,
      watchHours: 1200,
      windowDays: 365,
    },
    {
      dateKey: "2026-12-20",
      subscribers: 1040,
      watchHours: 95,
      windowDays: 28,
    },
    {
      dateKey: "2026-12-27",
      subscribers: 1100,
      watchHours: 1300,
      windowDays: 365,
    },
  ];

  it("measures subscriber change from the last snapshot before the week", () => {
    expect(subscriberChange(snaps, week1)).toMatchObject({ change: 40 });
    expect(subscriberChange(snaps, week2)).toMatchObject({ change: 60 });
  });

  it("returns no change when snapshots are missing", () => {
    expect(subscriberChange([], week1)).toBeNull();
    expect(subscriberChange([snaps[1]], week1)).toBeNull();
    // A later week with nothing measured inside it has no change either.
    expect(
      subscriberChange(snaps, { start: "2027-01-04", end: "2027-01-10" })
    ).toBeNull();
  });

  it("never sums overlapping rolling watch-hour snapshots", () => {
    expect(latestWatchHours(snaps)).toEqual([
      { windowDays: 28, watchHours: 95, dateKey: "2026-12-20" },
      { windowDays: 365, watchHours: 1300, dateKey: "2026-12-27" },
    ]);
  });

  it("shows progress toward a configurable goal", () => {
    expect(goalProgress(1100, 2000)).toEqual({ pct: 55, remaining: 900 });
    expect(goalProgress(2500, 2000)).toEqual({ pct: 100, remaining: 0 });
    expect(goalProgress(null, 2000)).toBeNull();
    expect(goalProgress(100, null)).toBeNull();
  });
});
