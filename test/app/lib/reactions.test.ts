import { describe, expect, it } from "vitest";
import { refundOneReaction } from "@/app/lib/reactions";

describe("refundOneReaction", () => {
  it("gives back one spent Reaction", () => {
    expect(refundOneReaction(0, 1)).toBe(1);
    expect(refundOneReaction(2, 3)).toBe(3);
  });

  it("does not raise a full cap", () => {
    expect(refundOneReaction(3, 3)).toBe(3);
  });

  it("stays at zero when the cap is zero", () => {
    expect(refundOneReaction(0, 0)).toBe(0);
  });
});
