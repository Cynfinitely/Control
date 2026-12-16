import { describe, expect, it } from "vitest";
import { isNavActive, mobileTabs } from "@/lib/nav";

describe("isNavActive", () => {
  it("matches Home only on the exact path", () => {
    expect(isNavActive("/dashboard", "/dashboard")).toBe(true);
    expect(isNavActive("/dashboard/todos", "/dashboard")).toBe(false);
  });

  it("matches a module and its sub-pages", () => {
    expect(isNavActive("/dashboard/food", "/dashboard/food")).toBe(true);
    expect(isNavActive("/dashboard/food/week", "/dashboard/food")).toBe(true);
  });

  it("does not match a sibling that shares a prefix", () => {
    expect(isNavActive("/dashboard/workout", "/dashboard/work")).toBe(false);
  });
});

describe("mobileTabs", () => {
  it("defaults to Home, Todos and Calendar", () => {
    expect(mobileTabs([]).map(t => t.label)).toEqual([
      "Home",
      "Todos",
      "Calendar",
    ]);
  });

  it("skips switched-off modules", () => {
    expect(mobileTabs(["todos", "calendar"]).map(t => t.label)).toEqual([
      "Home",
      "Plan",
      "Journal",
    ]);
  });
});
