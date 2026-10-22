import { describe, expect, it } from "vitest";
import { getPageWindow } from "../src/shared/pagination";

describe("gallery pagination", () => {
  it.each([30, 50, 100, 150, 200, 500])("uses a page size of %i", (pageSize) => {
    const result = getPageWindow(pageSize + 1, pageSize, 1);
    expect(result).toMatchObject({ page: 1, pageCount: 2, start: 0, end: pageSize });
  });

  it("clamps the requested page and returns the final partial range", () => {
    expect(getPageWindow(67, 30, 99)).toEqual({
      page: 3, pageCount: 3, start: 60, end: 67
    });
  });

  it("shows all items as one page or an empty first page", () => {
    expect(getPageWindow(72, "all", 4)).toEqual({
      page: 1, pageCount: 1, start: 0, end: 72
    });
    expect(getPageWindow(0, 30, 1)).toEqual({
      page: 1, pageCount: 1, start: 0, end: 0
    });
  });
});
