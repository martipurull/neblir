"use client";

import { ItemDetailCopyCountField } from "@/app/components/character/itemDetailModal/ItemDetailCopyCountField";
import { SelectDropdown } from "@/app/components/shared/SelectDropdown";
import {
  copyCountForStack,
  projectStackPickerChoices,
  stackSizeForCopy,
  type ItemHoldingLayoutMember,
} from "@/app/lib/itemHolding";
import { useMemo, useState, type ReactNode } from "react";

/**
 * Dark-modal Stack dropdown plus How many. Callers render the move buttons.
 */
export function ModalStackCountPicker<T extends ItemHoldingLayoutMember>({
  id,
  countId,
  label,
  emptyPlaceholder,
  readyPlaceholder,
  holdings,
  busy,
  children,
}: {
  id: string;
  countId: string;
  label: string;
  emptyPlaceholder: string;
  readyPlaceholder: string;
  holdings: readonly T[];
  busy: boolean;
  children: (picker: {
    selected: T | undefined;
    count: number;
    reset: () => void;
  }) => ReactNode;
}) {
  const [itemCharacterId, setItemCharacterId] = useState("");
  const [countDraft, setCountDraft] = useState("1");
  const options = useMemo(
    () =>
      projectStackPickerChoices(holdings).map((choice) => ({
        value: choice.holding.id,
        label: choice.label,
      })),
    [holdings]
  );
  const selected = holdings.find((holding) => holding.id === itemCharacterId);
  const stackSize = selected ? stackSizeForCopy(selected.id, holdings) : 0;
  const reset = () => {
    setItemCharacterId("");
    setCountDraft("1");
  };

  return (
    <>
      <SelectDropdown
        id={id}
        label={label}
        surface="modal"
        placeholder={options.length === 0 ? emptyPlaceholder : readyPlaceholder}
        value={selected ? itemCharacterId : ""}
        options={options}
        disabled={busy || options.length === 0}
        onChange={(nextId) => {
          setItemCharacterId(nextId);
          setCountDraft("1");
        }}
      />
      <ItemDetailCopyCountField
        id={countId}
        stackSize={stackSize}
        value={countDraft}
        onChange={setCountDraft}
        disabled={busy}
      />
      {children({
        selected,
        count: copyCountForStack(countDraft, stackSize),
        reset,
      })}
    </>
  );
}
