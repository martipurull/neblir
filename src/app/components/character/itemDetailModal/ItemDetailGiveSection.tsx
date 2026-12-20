"use client";

import { Button } from "@/app/components/shared/Button";
import type { SelectDropdownOption } from "@/app/components/shared/SelectDropdown";
import { SelectDropdown } from "@/app/components/shared/SelectDropdown";
import { useId } from "react";
import { ItemDetailCopyCountField } from "./ItemDetailCopyCountField";
import { innerActionPanelClass } from "./utils";

type ItemDetailGiveSectionProps = {
  giveOpen: boolean;
  onGiveOpen: () => void;
  onGiveCancel: () => void;
  stackSize: number;
  countDraft: string;
  onCountDraftChange: (value: string) => void;
  recipientId: string;
  onRecipientIdChange: (id: string) => void;
  recipientOptions: SelectDropdownOption[];
  recipientsLoading: boolean;
  recipientsError: string | null;
  giveError: string | null;
  giveSubmitting: boolean;
  onGiveConfirm: () => void;
};

export function ItemDetailGiveSection({
  giveOpen,
  onGiveOpen,
  onGiveCancel,
  stackSize,
  countDraft,
  onCountDraftChange,
  recipientId,
  onRecipientIdChange,
  recipientOptions,
  recipientsLoading,
  recipientsError,
  giveError,
  giveSubmitting,
  onGiveConfirm,
}: ItemDetailGiveSectionProps) {
  const countFieldId = useId();
  if (!giveOpen) {
    return (
      <Button
        type="button"
        variant="semanticWarningOutline"
        onClick={onGiveOpen}
        className="w-full"
      >
        Give item
      </Button>
    );
  }
  return (
    <div className={innerActionPanelClass}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-white/70">
          Give to another character
        </span>
        <Button
          type="button"
          variant="modalInlineLink"
          fullWidth={false}
          onClick={onGiveCancel}
          className="text-xs text-white/80"
        >
          Cancel
        </Button>
      </div>
      <ItemDetailCopyCountField
        id={countFieldId}
        stackSize={stackSize}
        value={countDraft}
        onChange={onCountDraftChange}
        disabled={giveSubmitting}
      />
      <div className="rounded-md bg-paleBlue p-3">
        {recipientsLoading ? (
          <p className="text-sm text-black/70">Loading characters…</p>
        ) : recipientsError ? (
          <p className="text-sm text-neblirDanger-600">{recipientsError}</p>
        ) : (
          <SelectDropdown
            id="give-item-recipient"
            label="Recipient"
            placeholder="Choose a character…"
            value={recipientId}
            options={recipientOptions}
            disabled={recipientOptions.length === 0}
            onChange={onRecipientIdChange}
          />
        )}
        {recipientOptions.length === 0 &&
          !recipientsLoading &&
          !recipientsError && (
            <p className="mt-2 text-xs text-black/60">
              No eligible characters (link to a game or adjust filters).
            </p>
          )}
      </div>
      <Button
        type="button"
        variant="semanticWarningOutline"
        onClick={onGiveConfirm}
        disabled={
          giveSubmitting ||
          recipientsLoading ||
          !recipientId ||
          recipientOptions.length === 0
        }
        className="w-full"
      >
        {giveSubmitting ? "Giving…" : "Confirm give"}
      </Button>
      {giveError && (
        <p className="text-sm text-neblirDanger-400">{giveError}</p>
      )}
    </div>
  );
}
