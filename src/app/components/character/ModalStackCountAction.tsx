"use client";

import { ItemDetailCopyCountField } from "@/app/components/character/itemDetailModal/ItemDetailCopyCountField";
import { Button } from "@/app/components/shared/Button";
import { copyCountForStack } from "@/app/lib/itemHolding";
import { useState } from "react";

type ModalStackCountActionProps = {
  oldestId: string;
  stackSize: number;
  fieldId: string;
  actionLabel: string;
  busy: boolean;
  onAction: (itemCharacterId: string, count: number) => void;
};

/**
 * How many + action button for an open Stack inside a dark modal (vehicle cargo
 * Retrieve, bot cargo/carried Return). Mount only while the Stack is open so
 * closing resets the count to 1.
 */
export function ModalStackCountAction({
  oldestId,
  stackSize,
  fieldId,
  actionLabel,
  busy,
  onAction,
}: ModalStackCountActionProps) {
  const [countDraft, setCountDraft] = useState("1");
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <ItemDetailCopyCountField
        id={fieldId}
        stackSize={stackSize}
        value={countDraft}
        onChange={setCountDraft}
        disabled={busy}
      />
      <Button
        type="button"
        variant="modalPaleOutline"
        fullWidth={false}
        disabled={busy}
        onClick={() =>
          onAction(oldestId, copyCountForStack(countDraft, stackSize))
        }
      >
        {actionLabel}
      </Button>
    </div>
  );
}
