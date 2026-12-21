"use client";

import { ItemDetailCopyCountField } from "@/app/components/character/itemDetailModal/ItemDetailCopyCountField";
import { Button } from "@/app/components/shared/Button";
import { SelectDropdown } from "@/app/components/shared/SelectDropdown";
import { formatWeightKgForDisplay } from "@/app/lib/carryWeightUtils";
import {
  getInventoryEntryDisplayName,
  isItemCarried,
  isItemInVehicleCargo,
} from "@/app/lib/constants/inventory";
import {
  copyCountForStack,
  projectInventoryStackRows,
  projectStackPickerChoices,
  stackSizeForCopy,
  type InventoryLayoutRow,
} from "@/app/lib/itemHolding";
import type { ItemCharacter } from "@/app/lib/types/character";
import { isItemInventoryOperational } from "@/app/lib/types/item";
import { useInventoryStackOpenState } from "@/hooks/use-inventory-stack-open-state";
import {
  retrieveCharacterVehicleCargo,
  stowCharacterVehicleCargo,
} from "@/lib/api/vehicles";
import { useMemo, useState } from "react";

type RunVehicleAction = (
  label: string,
  action: () => Promise<void>
) => Promise<void>;

type VehicleCargoSectionProps = {
  characterId: string;
  vehicleCharacterId: string;
  inventory: ItemCharacter[];
  mountedItemCharacterIds: ReadonlySet<string>;
  cargoWeightKg: number;
  maxCargoWeightKg: number | null;
  busy: boolean;
  runAction: RunVehicleAction;
};

type CargoStackRow = Extract<
  InventoryLayoutRow<ItemCharacter>,
  { kind: "stack" }
>;

function cargoWeightLabel(weightKg: number): string {
  return weightKg > 0 ? `${formatWeightKgForDisplay(weightKg)} kg` : "—";
}

function CargoCopyRow({
  holding,
  stackCopy,
  busy,
  onRetrieve,
}: {
  holding: ItemCharacter;
  stackCopy?: boolean;
  busy: boolean;
  onRetrieve: (itemCharacterId: string, count: number) => void;
}) {
  return (
    <li
      className={`flex flex-wrap items-center justify-between gap-2 rounded-md border border-white/10 bg-black/20 px-3 py-2 ${stackCopy ? "ml-10" : ""}`}
    >
      <div className="min-w-0">
        <div className="font-medium text-white">
          {getInventoryEntryDisplayName(holding)}
        </div>
        <div className="text-xs text-white/60">
          Qty 1 · {cargoWeightLabel(holding.item?.weight ?? 0)}
        </div>
      </div>
      <Button
        type="button"
        variant="modalPaleOutline"
        fullWidth={false}
        disabled={busy}
        onClick={() => onRetrieve(holding.id, 1)}
      >
        Retrieve
      </Button>
    </li>
  );
}

function CargoStack({
  row,
  panelId,
  busy,
  onToggle,
  onRetrieve,
}: {
  row: CargoStackRow;
  panelId: string;
  busy: boolean;
  onToggle: () => void;
  onRetrieve: (itemCharacterId: string, count: number) => void;
}) {
  const [countDraft, setCountDraft] = useState("1");
  const oldest = row.holdings[0];
  if (!oldest) return null;
  const name = getInventoryEntryDisplayName(oldest);
  const count = copyCountForStack(countDraft, row.holdingCount);

  return (
    <li className="list-none space-y-2">
      <div className="space-y-3 rounded-md border border-white/10 bg-black/20 px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              type="button"
              variant="modalChevronExpand"
              fullWidth={false}
              aria-expanded={row.open}
              aria-controls={panelId}
              aria-label={
                row.open
                  ? `Collapse ${name}`
                  : `Expand ${name}, ${row.holdingCount}`
              }
              onClick={onToggle}
            >
              <span aria-hidden="true">{row.open ? "▾" : "▸"}</span>
            </Button>
            <Button
              type="button"
              variant="modalListRowHit"
              fullWidth={false}
              onClick={onToggle}
            >
              <span className="font-medium text-white">{name}</span>
              <span className="block text-xs text-white/60">
                Qty {row.holdingCount} · {cargoWeightLabel(row.totalWeightKg)}
              </span>
            </Button>
          </div>
          <Button
            type="button"
            variant="modalPaleOutline"
            fullWidth={false}
            disabled={busy}
            onClick={() => onRetrieve(oldest.id, count)}
          >
            Retrieve
          </Button>
        </div>
        <ItemDetailCopyCountField
          id={`${panelId}-retrieve-count`}
          stackSize={row.holdingCount}
          value={countDraft}
          onChange={setCountDraft}
          disabled={busy}
        />
      </div>
      {row.open ? (
        <ul id={panelId} className="space-y-2">
          {row.holdings.map((holding) => (
            <CargoCopyRow
              key={holding.id}
              holding={holding}
              stackCopy
              busy={busy}
              onRetrieve={onRetrieve}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** Vehicle cargo as Stacks, Retrieve with a count, and Stow as cargo. */
export function VehicleCargoSection({
  characterId,
  vehicleCharacterId,
  inventory,
  mountedItemCharacterIds,
  cargoWeightKg,
  maxCargoWeightKg,
  busy,
  runAction,
}: VehicleCargoSectionProps) {
  const [cargoItemId, setCargoItemId] = useState("");
  const [stowCountDraft, setStowCountDraft] = useState("1");
  const { openByKey, setInventoryStackOpen } =
    useInventoryStackOpenState(characterId);

  const cargoRows = projectInventoryStackRows(
    inventory.filter((row) => isItemInVehicleCargo(row, vehicleCharacterId)),
    { openByKey }
  );

  const stowOptions = useMemo(
    () =>
      projectStackPickerChoices(
        inventory.filter(
          (row) =>
            isItemCarried(row) &&
            isItemInventoryOperational(row.status) &&
            !mountedItemCharacterIds.has(row.id)
        )
      ).map((choice) => ({ value: choice.holding.id, label: choice.label })),
    [inventory, mountedItemCharacterIds]
  );

  const stowStackSize = cargoItemId
    ? stackSizeForCopy(cargoItemId, inventory)
    : 0;

  const retrieve = (itemCharacterId: string, count: number) => {
    void runAction(`retrieve-${itemCharacterId}`, async () => {
      await retrieveCharacterVehicleCargo(
        characterId,
        vehicleCharacterId,
        itemCharacterId,
        count
      );
    });
  };

  return (
    <section className="space-y-3 rounded-md border border-white/10 bg-white/5 p-3">
      <div>
        <div className="font-medium text-white">Cargo</div>
        <p className="text-xs text-white/65">
          Stow carried inventory in the vehicle. Cargo does not count toward
          carry weight.
          {maxCargoWeightKg != null
            ? ` Capacity: ${cargoWeightKg.toFixed(1)}/${maxCargoWeightKg} kg.`
            : ` Current load: ${cargoWeightKg.toFixed(1)} kg.`}
        </p>
      </div>

      {cargoRows.length > 0 ? (
        <ul className="space-y-2">
          {cargoRows.map((row) =>
            row.kind === "holding" ? (
              <CargoCopyRow
                key={row.holding.id}
                holding={row.holding}
                busy={busy}
                onRetrieve={retrieve}
              />
            ) : (
              <CargoStack
                key={row.stackKey}
                row={row}
                panelId={`vehicle-cargo-stack-${vehicleCharacterId}-${encodeURIComponent(row.stackKey)}`}
                busy={busy}
                onToggle={() => setInventoryStackOpen(row.stackKey, !row.open)}
                onRetrieve={retrieve}
              />
            )
          )}
        </ul>
      ) : (
        <p className="text-sm text-white/70">No cargo stowed.</p>
      )}

      <SelectDropdown
        id={`vehicle-cargo-item-${vehicleCharacterId}`}
        label="Carried item"
        surface="modal"
        placeholder={
          stowOptions.length === 0
            ? "No carried items to stow"
            : "Select an item to stow"
        }
        value={cargoItemId}
        options={stowOptions}
        disabled={busy || stowOptions.length === 0}
        onChange={(itemCharacterId) => {
          setCargoItemId(itemCharacterId);
          setStowCountDraft("1");
        }}
      />
      <ItemDetailCopyCountField
        id={`vehicle-cargo-stow-count-${vehicleCharacterId}`}
        stackSize={stowStackSize}
        value={stowCountDraft}
        onChange={setStowCountDraft}
        disabled={busy}
      />
      <Button
        type="button"
        variant="modalPaleOutline"
        fullWidth={false}
        disabled={busy || !cargoItemId}
        onClick={() => {
          void runAction("stow-cargo", async () => {
            await stowCharacterVehicleCargo(characterId, vehicleCharacterId, {
              itemCharacterId: cargoItemId,
              count: copyCountForStack(stowCountDraft, stowStackSize),
            });
            setCargoItemId("");
            setStowCountDraft("1");
          });
        }}
      >
        Stow as cargo
      </Button>
    </section>
  );
}
