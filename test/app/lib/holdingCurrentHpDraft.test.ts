import { describe, expect, it } from "vitest";
import {
  cancelHoldingCurrentHpDraft,
  createHoldingCurrentHpDraft,
  noteHoldingCurrentHpMax,
  noteHoldingCurrentHpSaved,
  stepHoldingCurrentHp,
} from "@/app/lib/holdingCurrentHpDraft";

describe("holding current HP draft", () => {
  it("starts clean at the saved current HP", () => {
    const draft = createHoldingCurrentHpDraft(10, 20);

    expect(draft.displayedHp).toBe(10);
    expect(draft.savedHp).toBe(10);
    expect(draft.hpSaveWouldSend).toBeNull();
  });

  it("steps the displayed HP down and up while the saved HP stays put", () => {
    let draft = createHoldingCurrentHpDraft(10, 20);
    draft = stepHoldingCurrentHp(draft, "down");
    draft = stepHoldingCurrentHp(draft, "down");
    draft = stepHoldingCurrentHp(draft, "up");

    expect(draft.displayedHp).toBe(9);
    expect(draft.savedHp).toBe(10);
    expect(draft.hpSaveWouldSend).toBe(9);
  });

  it("stops at 0", () => {
    let draft = createHoldingCurrentHpDraft(1, 10);
    draft = stepHoldingCurrentHp(draft, "down");
    draft = stepHoldingCurrentHp(draft, "down");

    expect(draft.displayedHp).toBe(0);
    expect(draft.savedHp).toBe(1);
    expect(draft.hpSaveWouldSend).toBe(0);
  });

  it("stops at a known effective max", () => {
    let draft = createHoldingCurrentHpDraft(9, 10);
    draft = stepHoldingCurrentHp(draft, "up");
    draft = stepHoldingCurrentHp(draft, "up");

    expect(draft.displayedHp).toBe(10);
    expect(draft.savedHp).toBe(9);
    expect(draft.hpSaveWouldSend).toBe(10);
  });

  it("does not climb above an effective max of 0", () => {
    const draft = stepHoldingCurrentHp(createHoldingCurrentHpDraft(0, 0), "up");

    expect(draft.displayedHp).toBe(0);
    expect(draft.savedHp).toBe(0);
    expect(draft.hpSaveWouldSend).toBeNull();
  });

  it("has no upper cap when effective max HP is unknown", () => {
    let draft = createHoldingCurrentHpDraft(3, null);
    draft = stepHoldingCurrentHp(draft, "up");
    draft = stepHoldingCurrentHp(draft, "up");
    draft = stepHoldingCurrentHp(draft, "up");

    expect(draft.displayedHp).toBe(6);
    expect(draft.savedHp).toBe(3);
    expect(draft.hpSaveWouldSend).toBe(6);
  });

  it("is clean again after stepping back to the saved current HP", () => {
    let draft = createHoldingCurrentHpDraft(10, 20);
    draft = stepHoldingCurrentHp(draft, "down");
    draft = stepHoldingCurrentHp(draft, "down");
    draft = stepHoldingCurrentHp(draft, "up");
    draft = stepHoldingCurrentHp(draft, "up");

    expect(draft.displayedHp).toBe(10);
    expect(draft.savedHp).toBe(10);
    expect(draft.hpSaveWouldSend).toBeNull();
  });

  it("restores the saved current HP on cancel", () => {
    let draft = createHoldingCurrentHpDraft(10, 20);
    draft = stepHoldingCurrentHp(draft, "down");
    draft = stepHoldingCurrentHp(draft, "down");
    draft = cancelHoldingCurrentHpDraft(draft);

    expect(draft.displayedHp).toBe(10);
    expect(draft.savedHp).toBe(10);
    expect(draft.hpSaveWouldSend).toBeNull();
  });

  it("stores the written HP and clears the draft after a successful save", () => {
    let draft = createHoldingCurrentHpDraft(10, 20);
    draft = stepHoldingCurrentHp(draft, "down");
    draft = stepHoldingCurrentHp(draft, "down");

    expect(draft.hpSaveWouldSend).toBe(8);

    draft = noteHoldingCurrentHpSaved(draft, 8);

    expect(draft.displayedHp).toBe(8);
    expect(draft.savedHp).toBe(8);
    expect(draft.hpSaveWouldSend).toBeNull();
  });

  it("pulls the displayed HP down to a lowered effective max and keeps the saved HP", () => {
    let draft = createHoldingCurrentHpDraft(10, 20);
    draft = stepHoldingCurrentHp(draft, "up");
    draft = stepHoldingCurrentHp(draft, "up");
    draft = noteHoldingCurrentHpMax(draft, 10, 8);

    expect(draft.displayedHp).toBe(8);
    expect(draft.savedHp).toBe(10);
    expect(draft.hpSaveWouldSend).toBe(8);
  });

  it("is clean when a lowered max arrives with the saved HP already at that max", () => {
    const draft = noteHoldingCurrentHpMax(
      createHoldingCurrentHpDraft(14, 20),
      10,
      10
    );

    expect(draft.displayedHp).toBe(10);
    expect(draft.savedHp).toBe(10);
    expect(draft.hpSaveWouldSend).toBeNull();
  });
});
