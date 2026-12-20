"use client";

import { ModalNumberField } from "@/app/components/games/shared/ModalNumberField";
import { Button } from "@/app/components/shared/Button";
import type { SelectDropdownOption } from "@/app/components/shared/SelectDropdown";
import { SelectDropdown } from "@/app/components/shared/SelectDropdown";
import type { InventoryEntry } from "./types";
import { innerActionPanelClass } from "./utils";

type ItemDetailGiveSectionProps = {
  entry: InventoryEntry;
  giveOpen: boolean;
  onGiveOpen: () => void;
  onGiveCancel: () => void;
  giveQuantity: number;
  onGiveQuantityChange: (n: number) => void;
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
  entry,
  giveOpen,
  onGiveOpen,
  onGiveCancel,
  giveQuantity,
  onGiveQuantityChange,
  recipientId,
  onRecipientIdChange,
  recipientOptions,
  recipientsLoading,
  recipientsError,
  giveError,
  giveSubmitting,
  onGiveConfirm,
}: ItemDetailGiveSectionProps) {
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
      <div>
        <ModalNumberField
          id="give-quantity"
          label="How many"
          value={String(giveQuantity)}
          onChange={(v) => {
            const n = Number.parseInt(v, 10);
            if (Number.isNaN(n)) return;
            onGiveQuantityChange(
              Math.min(Math.max(1, n), Math.max(1, entry.quantity))
            );
          }}
          disabled={giveSubmitting}
          min={1}
          max={entry.quantity}
        />
        <p className="mt-1 text-xs text-white/50">
          You have {entry.quantity} in this stack.
        </p>
      </div>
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
