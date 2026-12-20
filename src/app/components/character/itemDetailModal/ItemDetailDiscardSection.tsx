"use client";

import { Button } from "@/app/components/shared/Button";
import { useId } from "react";
import { ItemDetailCopyCountField } from "./ItemDetailCopyCountField";

type ItemDetailDiscardSectionProps = {
  /** Copies in the opened copy's Stack, counting it. */
  stackSize: number;
  countDraft: string;
  onCountDraftChange: (value: string) => void;
  onDiscard: () => void;
  isDiscarding: boolean;
};

export function ItemDetailDiscardSection({
  stackSize,
  countDraft,
  onCountDraftChange,
  onDiscard,
  isDiscarding,
}: ItemDetailDiscardSectionProps) {
  const countFieldId = useId();
  return (
    <div className="space-y-2">
      <ItemDetailCopyCountField
        id={countFieldId}
        stackSize={stackSize}
        value={countDraft}
        onChange={onCountDraftChange}
        disabled={isDiscarding}
      />
      <Button
        type="button"
        variant="semanticDangerOutline"
        onClick={onDiscard}
        disabled={isDiscarding}
        className="w-full"
      >
        Discard
      </Button>
    </div>
  );
}
