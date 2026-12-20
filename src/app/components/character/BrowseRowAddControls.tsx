"use client";

import { bumpNumericFieldValue } from "@/app/components/shared/bumpNumericFieldValue";
import { Button } from "@/app/components/shared/Button";
import { NumberField } from "@/app/components/shared/NumberField";
import { MAX_ITEM_HOLDING_COUNT } from "@/app/lib/constants/inventory";
import { parseItemHoldingCountInput } from "@/app/lib/itemHolding";
import { useState } from "react";

type BrowseRowAddControlsProps = {
  itemName: string;
  disabled?: boolean;
  isAdding?: boolean;
  onAdd: (quantity: number) => void | Promise<void>;
};

export function BrowseRowAddControls({
  itemName,
  disabled = false,
  isAdding = false,
  onAdd,
}: BrowseRowAddControlsProps) {
  const [expanded, setExpanded] = useState(false);
  const [qty, setQty] = useState("1");

  const quantity = parseItemHoldingCountInput(qty);
  const busy = disabled || isAdding;

  const handlePlus = () => {
    if (!expanded) {
      setExpanded(true);
      return;
    }
    setQty(bumpNumericFieldValue(qty, 1, 1, MAX_ITEM_HOLDING_COUNT, 1));
  };

  const handleMinus = () => {
    const next = bumpNumericFieldValue(qty, -1, 1, MAX_ITEM_HOLDING_COUNT, 1);
    if (parseItemHoldingCountInput(next) <= 1) {
      setExpanded(false);
      setQty("1");
    } else {
      setQty(next);
    }
  };

  return (
    <div className="ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-1">
      <Button
        type="button"
        variant="semanticSafeOutline"
        fullWidth={false}
        disabled={busy}
        onClick={() => void onAdd(quantity)}
        className="!px-2 !py-1 !text-xs"
      >
        {isAdding ? "Adding…" : quantity > 1 ? `Add ×${quantity}` : "Add"}
      </Button>
      {expanded ? (
        <>
          <Button
            type="button"
            variant="modalIconStepperCompact"
            fullWidth={false}
            disabled={busy}
            aria-label={`Decrease quantity of ${itemName}`}
            onClick={handleMinus}
          >
            −
          </Button>
          <NumberField
            variant="dark"
            density="compact"
            min={1}
            max={MAX_ITEM_HOLDING_COUNT}
            step={1}
            value={qty}
            disabled={busy}
            aria-label={`Quantity of ${itemName} to add`}
            onChange={setQty}
            onBlur={() => {
              setQty(String(parseItemHoldingCountInput(qty)));
            }}
          />
          <Button
            type="button"
            variant="modalIconStepperCompact"
            fullWidth={false}
            disabled={busy}
            aria-label={`Increase quantity of ${itemName}`}
            onClick={handlePlus}
          >
            +
          </Button>
        </>
      ) : (
        <Button
          type="button"
          variant="modalIconStepperCompact"
          fullWidth={false}
          disabled={busy}
          aria-label={`Choose quantity of ${itemName} to add`}
          aria-expanded={false}
          onClick={handlePlus}
        >
          +
        </Button>
      )}
    </div>
  );
}
