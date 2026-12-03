import { describe, expect, it } from "vitest";
import { formatAxisValue, niceTicks } from "./format";

describe("niceTicks", () => {
  it("covers the maximum with round steps", () => {
    expect(niceTicks(0, 2600)).toEqual([0, 1000, 2000, 3000]);
    expect(niceTicks(0, 4, 4, true)).toEqual([0, 1, 2, 3, 4]);
    expect(niceTicks(78.4, 82.1)).toEqual([78, 79, 80, 81, 82, 83]);
  });

  it("never returns a single tick", () => {
    expect(niceTicks(0, 0, 4, true)).toEqual([0, 1, 2, 3, 4]);
    expect(niceTicks(5, 5).length).toBeGreaterThanOrEqual(2);
  });

  it("formats compact axis labels", () => {
    expect(formatAxisValue(150000, "euro")).toBe("€1.5k");
    expect(formatAxisValue(90, "minutes")).toBe("1.5h");
  });
});
