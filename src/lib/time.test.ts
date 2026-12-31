import { describe, expect, it } from "vitest";
import { isDateKey } from "./time";

describe("isDateKey", () => {
  it("accepts real calendar dates only", () => {
    expect(isDateKey("2027-01-01")).toBe(true);
    expect(isDateKey("2028-02-29")).toBe(true);
    expect(isDateKey("2027-02-29")).toBe(false);
    expect(isDateKey("2027-13-01")).toBe(false);
    expect(isDateKey("01-01-2027")).toBe(false);
    expect(isDateKey(null)).toBe(false);
  });
});
