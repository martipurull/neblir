"use client";

import { getUserSafeErrorMessage } from "@/lib/userSafeError";
import { useState } from "react";

/**
 * Writes the drafted current HP once. The caller supplies the holding's
 * setHp request, because a bot and a vehicle use different routes.
 */
export function useHoldingCurrentHpSave({
  hpSaveWouldSend,
  noteSaved,
  write,
  mutate,
  setError,
}: {
  hpSaveWouldSend: number | null;
  noteSaved: (writtenHp: number) => void;
  write: (currentHp: number) => Promise<unknown>;
  mutate: () => Promise<unknown>;
  setError: (message: string | null) => void;
}) {
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (hpSaveWouldSend == null || saving) return;
    const next = hpSaveWouldSend;
    setSaving(true);
    setError(null);
    try {
      await write(next);
      await mutate();
      noteSaved(next);
    } catch (saveError) {
      setError(getUserSafeErrorMessage(saveError, "Failed to update HP"));
    } finally {
      setSaving(false);
    }
  };

  return { saving, save };
}
