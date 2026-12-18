/**
 * Local current-HP draft for a bot holding or a vehicle holding.
 * Rolls, attacks, passengers, and the rest of the sheet keep `savedHp`.
 * The number and the readiness badge use `displayedHp`.
 */
export type HoldingCurrentHpDraft = {
  displayedHp: number;
  savedHp: number;
  effectiveMaxHp: number | null;
  /** Absolute current HP Save would write, or null when the draft matches the saved HP. */
  hpSaveWouldSend: number | null;
};

export function createHoldingCurrentHpDraft(
  savedHp: number,
  effectiveMaxHp: number | null
): HoldingCurrentHpDraft {
  return draftOf(savedHp, savedHp, effectiveMaxHp);
}

export function stepHoldingCurrentHp(
  draft: HoldingCurrentHpDraft,
  direction: "down" | "up"
): HoldingCurrentHpDraft {
  if (direction === "down") {
    if (draft.displayedHp <= 0) return draft;
    return draftOf(draft.displayedHp - 1, draft.savedHp, draft.effectiveMaxHp);
  }
  if (
    draft.effectiveMaxHp != null &&
    draft.displayedHp >= draft.effectiveMaxHp
  ) {
    return draft;
  }
  return draftOf(draft.displayedHp + 1, draft.savedHp, draft.effectiveMaxHp);
}

export function cancelHoldingCurrentHpDraft(
  draft: HoldingCurrentHpDraft
): HoldingCurrentHpDraft {
  if (draft.displayedHp === draft.savedHp) return draft;
  return draftOf(draft.savedHp, draft.savedHp, draft.effectiveMaxHp);
}

/** A successful save stores the written value and clears the dirty state. */
export function noteHoldingCurrentHpSaved(
  draft: HoldingCurrentHpDraft,
  writtenHp: number
): HoldingCurrentHpDraft {
  return draftOf(writtenHp, writtenHp, draft.effectiveMaxHp);
}

/**
 * A max HP bonus save can lower the ceiling under the displayed HP.
 * The saved HP is whatever the holding returned. A bot returns that HP
 * already clamped; a vehicle can still be above the new max.
 */
export function noteHoldingCurrentHpMax(
  draft: HoldingCurrentHpDraft,
  savedHp: number,
  effectiveMaxHp: number | null
): HoldingCurrentHpDraft {
  const ceilingDroppedUnderDraft =
    effectiveMaxHp != null &&
    draft.displayedHp > effectiveMaxHp &&
    (draft.effectiveMaxHp == null || effectiveMaxHp < draft.effectiveMaxHp);
  const displayedHp = ceilingDroppedUnderDraft
    ? Math.max(0, effectiveMaxHp)
    : draft.displayedHp;
  return draftOf(displayedHp, savedHp, effectiveMaxHp);
}

function draftOf(
  displayedHp: number,
  savedHp: number,
  effectiveMaxHp: number | null
): HoldingCurrentHpDraft {
  return {
    displayedHp,
    savedHp,
    effectiveMaxHp,
    hpSaveWouldSend: displayedHp === savedHp ? null : displayedHp,
  };
}
