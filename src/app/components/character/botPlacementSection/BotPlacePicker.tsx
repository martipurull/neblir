"use client";

import { ItemDetailCopyCountField } from "@/app/components/character/itemDetailModal/ItemDetailCopyCountField";
import { Button } from "@/app/components/shared/Button";
import { SelectDropdown } from "@/app/components/shared/SelectDropdown";
import { isItemCarried } from "@/app/lib/constants/inventory";
import {
  copyCountForStack,
  projectStackPickerChoices,
  stackSizeForCopy,
} from "@/app/lib/itemHolding";
import type { BotPlace } from "@/app/lib/types/bot";
import type { ItemCharacter } from "@/app/lib/types/character";
import { useMemo, useState } from "react";

/**
 * Carried inventory as one option per Stack, then How many for Cargo and
 * Carry. Install always takes one copy.
 */
export function BotPlacePicker({
  botCharacterId,
  inventory,
  installRefused,
  busy,
  onPlace,
}: {
  botCharacterId: string;
  inventory: ItemCharacter[];
  installRefused: boolean;
  busy: boolean;
  onPlace: (
    itemCharacterId: string,
    place: BotPlace,
    count: number
  ) => Promise<boolean>;
}) {
  const [itemCharacterId, setItemCharacterId] = useState("");
  const [countDraft, setCountDraft] = useState("1");

  const carried = useMemo(
    () => inventory.filter((row) => isItemCarried(row)),
    [inventory]
  );
  const options = useMemo(
    () =>
      projectStackPickerChoices(carried).map((choice) => ({
        value: choice.holding.id,
        label: choice.label,
      })),
    [carried]
  );

  const selected = carried.find((row) => row.id === itemCharacterId);
  const stackSize = selected ? stackSizeForCopy(selected.id, carried) : 0;

  const place = async (placeName: BotPlace) => {
    if (!selected) return;
    const placed = await onPlace(
      selected.id,
      placeName,
      placeName === "installed" ? 1 : copyCountForStack(countDraft, stackSize)
    );
    if (!placed) return;
    setItemCharacterId("");
    setCountDraft("1");
  };

  return (
    <div className="space-y-2">
      <SelectDropdown
        id={`bot-place-item-${botCharacterId}`}
        label="From carried inventory"
        surface="modal"
        placeholder={
          options.length === 0
            ? "Nothing carried to place"
            : "Select an item to place"
        }
        value={selected ? itemCharacterId : ""}
        options={options}
        disabled={busy || options.length === 0}
        onChange={(next) => {
          setItemCharacterId(next);
          setCountDraft("1");
        }}
      />
      <ItemDetailCopyCountField
        id={`bot-place-count-${botCharacterId}`}
        stackSize={stackSize}
        value={countDraft}
        onChange={setCountDraft}
        disabled={busy}
      />
      <div className="flex flex-wrap gap-2">
        {selected?.item?.botInstallable === true ? (
          <PlaceButton
            label="Install"
            disabled={busy || installRefused}
            onClick={() => void place("installed")}
          />
        ) : null}
        <PlaceButton
          label="Cargo"
          disabled={busy || !selected}
          onClick={() => void place("cargo")}
        />
        <PlaceButton
          label="Carry"
          disabled={busy || !selected}
          onClick={() => void place("carried")}
        />
      </div>
    </div>
  );
}

function PlaceButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="modalPaleOutline"
      fullWidth={false}
      disabled={disabled}
      onClick={onClick}
    >
      {label}
    </Button>
  );
}
