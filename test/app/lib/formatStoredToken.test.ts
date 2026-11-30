import { describe, expect, it } from "vitest";
import { formatStoredToken } from "@/app/lib/formatStoredToken";

describe("formatStoredToken", () => {
  it("shows GENERAL_ITEM as GENERAL ITEM with the same letters", () => {
    expect(formatStoredToken("GENERAL_ITEM")).toBe("GENERAL ITEM");
  });

  it("shows TECHNO_CRAFTER as TECHNO CRAFTER with the same letters", () => {
    expect(formatStoredToken("TECHNO_CRAFTER")).toBe("TECHNO CRAFTER");
  });
});
