import { describe, expect, it } from "vitest";
import {
  parseContactForm,
  parseFollowUpForm,
  parseLogForm,
  parseSnoozeDays,
} from "./networking-forms";

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

describe("parseContactForm", () => {
  it("normalises optional fields and the rhythm", () => {
    const r = parseContactForm(
      form({
        name: "  Ada  ",
        relationship: "nonsense",
        email: "",
        tags: "math, Math, poetry",
        touchCadenceDays: "0",
        birthday: "1990-08-27",
      })
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data).toMatchObject({
      name: "Ada",
      relationship: "other",
      email: null,
      org: null,
      tags: "math, poetry",
      touchCadenceDays: 0,
    });
    expect(r.data.birthday?.toISOString()).toBe("1990-08-27T00:00:00.000Z");
    const blank = parseContactForm(form({ name: "A", touchCadenceDays: "" }));
    expect(blank.ok && blank.data.touchCadenceDays).toBeNull();
  });

  it("rejects a missing name, bad email or rhythm", () => {
    expect(parseContactForm(form({ name: " " }))).toEqual({
      ok: false,
      error: "Name is required",
    });
    expect(parseContactForm(form({ name: "A", email: "nope" }))).toEqual({
      ok: false,
      error: "Enter a valid email",
    });
    expect(
      parseContactForm(form({ name: "A", touchCadenceDays: "-3" })).ok
    ).toBe(false);
  });
});

describe("parseLogForm", () => {
  it("defaults the type and serialises topics", () => {
    const r = parseLogForm(
      form({ contactId: "c1", type: "fax", topics: "kids, kids, work" })
    );
    expect(r.ok && r.data).toMatchObject({
      contactId: "c1",
      type: "call",
      topics: "kids, work",
      followUpNote: null,
      followUpDate: null,
    });
  });
});

describe("parseFollowUpForm", () => {
  it("needs a note", () => {
    expect(parseFollowUpForm(form({ contactId: "c1", note: "" })).ok).toBe(
      false
    );
    expect(
      parseFollowUpForm(form({ contactId: "c1", note: "Intro", dueDate: "" }))
    ).toEqual({
      ok: true,
      data: { contactId: "c1", note: "Intro", dueDate: null },
    });
  });
});

describe("parseSnoozeDays", () => {
  it("accepts whole days up to a year", () => {
    expect(parseSnoozeDays("7")).toBe(7);
    expect(parseSnoozeDays("0")).toBe(0);
    expect(parseSnoozeDays("400")).toBe(0);
    expect(parseSnoozeDays("abc")).toBe(0);
    expect(parseSnoozeDays(null)).toBe(0);
  });
});
