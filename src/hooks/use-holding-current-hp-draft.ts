"use client";

import {
  cancelHoldingCurrentHpDraft,
  createHoldingCurrentHpDraft,
  noteHoldingCurrentHpMax,
  noteHoldingCurrentHpSaved,
  stepHoldingCurrentHp,
} from "@/app/lib/holdingCurrentHpDraft";
import { useState } from "react";

/**
 * Holds one current-HP draft. When the saved HP or the effective max comes
 * back from the holding, the draft keeps its displayed value unless the new
 * max sits under it.
 */
export function useHoldingCurrentHpDraft(
  savedHp: number,
  effectiveMaxHp: number | null
) {
  const [draft, setDraft] = useState(() =>
    createHoldingCurrentHpDraft(savedHp, effectiveMaxHp)
  );
  const [seen, setSeen] = useState({ savedHp, effectiveMaxHp });

  if (seen.savedHp !== savedHp || seen.effectiveMaxHp !== effectiveMaxHp) {
    setSeen({ savedHp, effectiveMaxHp });
    setDraft((current) =>
      noteHoldingCurrentHpMax(current, savedHp, effectiveMaxHp)
    );
  }

  return {
    draft,
    adjust(delta: number) {
      if (delta < 0) {
        setDraft((current) => stepHoldingCurrentHp(current, "down"));
      } else if (delta > 0) {
        setDraft((current) => stepHoldingCurrentHp(current, "up"));
      }
    },
    cancel() {
      setDraft((current) => cancelHoldingCurrentHpDraft(current));
    },
    noteSaved(writtenHp: number) {
      setDraft((current) => noteHoldingCurrentHpSaved(current, writtenHp));
    },
  };
}
