"use client";

import { FieldLabel } from "@/app/components/shared/FieldLabel";
import { TextField } from "@/app/components/shared/TextField";
import { updateCharacterInventoryEntry } from "@/lib/api/items";
import { getUserSafeErrorMessage } from "@/lib/userSafeError";
import { useState } from "react";

type ItemDetailHoldingEditorProps = {
  characterId: string;
  itemCharacterId: string;
  nickname: string;
  mutate: () => Promise<unknown>;
};

export function ItemDetailHoldingEditor({
  characterId,
  itemCharacterId,
  nickname,
  mutate,
}: ItemDetailHoldingEditorProps) {
  const [nicknameDraft, setNicknameDraft] = useState(nickname);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const saveNickname = async () => {
    const next = nicknameDraft.trim();
    const current = nickname.trim();
    if (next === current) return;
    setBusy(true);
    setError(null);
    try {
      await updateCharacterInventoryEntry(characterId, itemCharacterId, {
        action: "setCustomName",
        customName: next.length > 0 ? next : null,
      });
      await mutate();
    } catch (e) {
      setError(getUserSafeErrorMessage(e, "Failed to update nickname"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div>
        <FieldLabel id={`item-nickname-${itemCharacterId}`} label="Nickname" />
        <TextField
          id={`item-nickname-${itemCharacterId}`}
          variant="dark"
          value={nicknameDraft}
          disabled={busy}
          onChange={(e) => setNicknameDraft(e.target.value)}
          onBlur={() => void saveNickname()}
        />
      </div>
      {error ? <p className="text-xs text-neblirDanger-300">{error}</p> : null}
    </div>
  );
}
