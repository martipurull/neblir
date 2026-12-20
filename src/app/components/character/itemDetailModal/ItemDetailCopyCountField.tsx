"use client";

import { FieldLabel } from "@/app/components/shared/FieldLabel";
import { NumberField } from "@/app/components/shared/NumberField";
import { MAX_ITEM_HOLDING_COUNT } from "@/app/lib/constants/inventory";

type ItemDetailCopyCountFieldProps = {
  id: string;
  stackSize: number;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
};

/** How many copies of the opened copy's Stack an action takes. Hidden for a single copy. */
export function ItemDetailCopyCountField({
  id,
  stackSize,
  value,
  onChange,
  disabled,
}: ItemDetailCopyCountFieldProps) {
  if (stackSize <= 1) return null;
  return (
    <div>
      <FieldLabel id={id} label="How many" showRequirement={false} />
      <NumberField
        id={id}
        variant="dark"
        min={1}
        max={Math.min(stackSize, MAX_ITEM_HOLDING_COUNT)}
        value={value}
        onChange={onChange}
        disabled={disabled}
        stepperLabel="How many"
      />
      <p className="mt-1 text-xs text-white/50">{stackSize} in this Stack.</p>
    </div>
  );
}
