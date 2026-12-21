"use client";

import { ModalInventoryStackList } from "@/app/components/character/ModalInventoryStackList";
import { ModalStackCountPicker } from "@/app/components/character/ModalStackCountPicker";
import { Button } from "@/app/components/shared/Button";
import { formatWeightKgCell } from "@/app/lib/carryWeightUtils";
import {
  getInventoryEntryDisplayName,
  isItemCarried,
  isItemInVehicleCargo,
} from "@/app/lib/constants/inventory";
import { copyChargeLabel } from "@/app/lib/itemHolding";
import type { ItemCharacter } from "@/app/lib/types/character";
import { isItemInventoryOperational } from "@/app/lib/types/item";
import { useInventoryStackOpenState } from "@/hooks/use-inventory-stack-open-state";
import {
  retrieveCharacterVehicleCargo,
  stowCharacterVehicleCargo,
} from "@/lib/api/vehicles";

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
  onOpenItemDetail: (itemCharacterId: string) => void;
};

function CargoCopyRow({
  holding,
  stackCopy = false,
  busy,
  onRetrieve,
  onOpenItemDetail,
}: {
  holding: ItemCharacter;
  stackCopy?: boolean;
  busy: boolean;
  onRetrieve: (itemCharacterId: string, count: number) => void;
  onOpenItemDetail: (itemCharacterId: string) => void;
}) {
  const chargeLabel = stackCopy ? copyChargeLabel(holding) : null;
  return (
    <li
      className={`flex flex-wrap items-center justify-between gap-2 rounded-md border border-white/10 bg-black/20 px-3 py-2 ${stackCopy ? "ml-10" : ""}`}
    >
      <Button
        type="button"
        variant="modalListRowHit"
        fullWidth={false}
        onClick={() => onOpenItemDetail(holding.id)}
      >
        <span className="font-medium text-white">
          {getInventoryEntryDisplayName(holding)}
        </span>
        <span className="block text-xs text-white/60">
          Qty 1 · {formatWeightKgCell(holding.item?.weight ?? 0)}
          {chargeLabel ? ` · ${chargeLabel}` : null}
        </span>
      </Button>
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
  onOpenItemDetail,
}: VehicleCargoSectionProps) {
  const { openByKey, setInventoryStackOpen } =
    useInventoryStackOpenState(characterId);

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

      <ModalInventoryStackList
        holdings={inventory.filter((row) =>
          isItemInVehicleCargo(row, vehicleCharacterId)
        )}
        openByKey={openByKey}
        onToggleStack={setInventoryStackOpen}
        panelIdPrefix={`vehicle-cargo-stack-${vehicleCharacterId}`}
        empty={<p className="text-sm text-white/70">No cargo stowed.</p>}
        framed
        stackAction={{
          label: "Retrieve",
          fieldSuffix: "retrieve-count",
          busy,
          onAction: retrieve,
        }}
        renderCopy={(holding, stackCopy) => (
          <CargoCopyRow
            key={holding.id}
            holding={holding}
            stackCopy={stackCopy}
            busy={busy}
            onRetrieve={retrieve}
            onOpenItemDetail={onOpenItemDetail}
          />
        )}
      />

      <ModalStackCountPicker
        id={`vehicle-cargo-item-${vehicleCharacterId}`}
        countId={`vehicle-cargo-stow-count-${vehicleCharacterId}`}
        label="Carried item"
        emptyPlaceholder="No carried items to stow"
        readyPlaceholder="Select an item to stow"
        holdings={inventory.filter(
          (row) =>
            isItemCarried(row) &&
            isItemInventoryOperational(row.status) &&
            !mountedItemCharacterIds.has(row.id)
        )}
        busy={busy}
      >
        {({ selected, count, reset }) => (
          <Button
            type="button"
            variant="modalPaleOutline"
            fullWidth={false}
            disabled={busy || !selected}
            onClick={() => {
              if (!selected) return;
              void runAction("stow-cargo", async () => {
                await stowCharacterVehicleCargo(
                  characterId,
                  vehicleCharacterId,
                  {
                    itemCharacterId: selected.id,
                    count,
                  }
                );
                reset();
              });
            }}
          >
            Stow as cargo
          </Button>
        )}
      </ModalStackCountPicker>
    </section>
  );
}
