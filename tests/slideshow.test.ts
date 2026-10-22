import { describe, expect, it } from "vitest";
import { getNextSlideIndex } from "../src/shared/slideshow";

describe("slideshow navigation", () => {
  it("advances and reverses through previewable items while skipping unsupported entries", () => {
    expect(getNextSlideIndex([0, 2, 4], 0, 1, true)).toBe(2);
    expect(getNextSlideIndex([0, 2, 4], 4, -1, true)).toBe(2);
  });

  it("wraps at either end only when looping is enabled", () => {
    expect(getNextSlideIndex([1, 3], 3, 1, true)).toBe(1);
    expect(getNextSlideIndex([1, 3], 1, -1, true)).toBe(3);
    expect(getNextSlideIndex([1, 3], 3, 1, false)).toBeNull();
    expect(getNextSlideIndex([1, 3], 1, -1, false)).toBeNull();
  });

  it("handles an empty gallery", () => {
    expect(getNextSlideIndex([], -1, 1, true)).toBeNull();
  });
});
