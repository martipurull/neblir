"use client";

import { Button } from "@/app/components/shared/Button";
import { ImageLoadingSkeleton } from "@/app/components/shared/ImageLoadingSkeleton";
import { SelectDropdown } from "@/app/components/shared/SelectDropdown";
import { SignedRemoteImage } from "@/app/components/shared/SignedRemoteImage";
import { isItemCarried } from "@/app/lib/constants/inventory";
import { projectStackPickerChoices } from "@/app/lib/itemHolding";
import type { ItemCharacter } from "@/app/lib/types/character";
import { isItemInventoryOperational } from "@/app/lib/types/item";
import type { VehicleCharacter } from "@/app/lib/types/vehicle";
import { useImageUrls } from "@/hooks/use-image-urls";
import {
  attachCharacterVehicleMountedItem,
  detachCharacterVehicleMountedItem,
} from "@/lib/api/vehicles";
import { useMemo, useState } from "react";

type VehicleMountedItemsSectionProps = {
  characterId: string;
  entry: VehicleCharacter;
  inventory: ItemCharacter[];
  mountedItemCharacterIds: ReadonlySet<string>;
  busy: boolean;
  runAction: (label: string, action: () => Promise<void>) => Promise<void>;
  onOpenItemDetail: (itemCharacterId: string) => void;
};

/** Mounted copies, one row each, the mount cap, and the Mount item picker. */
export function VehicleMountedItemsSection({
  characterId,
  entry,
  inventory,
  mountedItemCharacterIds,
  busy,
  runAction,
  onOpenItemDetail,
}: VehicleMountedItemsSectionProps) {
  const [mountItemId, setMountItemId] = useState("");
  const [mountStatHint, setMountStatHint] = useState<string | null>(null);

  const mountedItems = useMemo(
    () => entry.mountedItems ?? [],
    [entry.mountedItems]
  );
  const mountedItemImageEntries = useMemo(
    () =>
      mountedItems.map((mount) => {
        const inventoryEntry = inventory.find(
          (row) => row.id === mount.itemCharacterId
        );
        return {
          id: mount.itemCharacterId,
          imageKey:
            inventoryEntry?.item?.imageKey ??
            mount.itemCharacter?.item?.imageKey ??
            null,
        };
      }),
    [inventory, mountedItems]
  );
  const mountedItemImageUrls = useImageUrls(mountedItemImageEntries);

  const maxMountedItems = entry.vehicle?.maxMountedItems ?? null;
  const mountedCount = mountedItems.length;
  const overCap = maxMountedItems != null && mountedCount > maxMountedItems;
  const mountRefused =
    maxMountedItems != null && mountedCount >= maxMountedItems;

  const mountOptions = useMemo(
    () =>
      projectStackPickerChoices(
        inventory.filter(
          (row) =>
            isItemCarried(row) &&
            isItemInventoryOperational(row.status) &&
            row.item?.vehicleMountable === true &&
            !mountedItemCharacterIds.has(row.id)
        )
      ).map((choice) => ({ value: choice.holding.id, label: choice.label })),
    [inventory, mountedItemCharacterIds]
  );

  return (
    <section className="space-y-3 rounded-md border border-white/10 bg-white/5 p-3">
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="font-medium text-white">Mounted items</div>
          {maxMountedItems != null ? (
            <div
              className={`text-sm tabular-nums ${overCap ? "font-semibold text-neblirWarning-200" : "text-white/70"}`}
            >
              Mounted {mountedCount} / {maxMountedItems}
            </div>
          ) : null}
        </div>
        <p className="text-xs text-white/65">
          Only items marked as vehicle-mountable can be attached. Ownership
          stays with the character. Mounted items move to Stored under this
          vehicle and no longer count toward carried weight; equipped items are
          unequipped when mounted. Mounting takes one copy. Mounted parts do not
          auto-change vehicle stats — edit a unique vehicle to apply their
          effects.
        </p>
        {overCap ? (
          <p className="mt-2 text-xs text-neblirWarning-200">
            This vehicle is over its mount cap. Detach items before mounting
            another.
          </p>
        ) : null}
        {mountStatHint ? (
          <p className="mt-2 text-xs text-neblirWarning-200">{mountStatHint}</p>
        ) : null}
      </div>

      {mountedItems.length > 0 ? (
        <ul className="space-y-2">
          {mountedItems.map((mount) => {
            const label =
              mount.itemCharacter?.customName?.trim() ??
              mount.itemCharacter?.item?.name?.trim() ??
              "Unknown item";
            const inventoryEntry = inventory.find(
              (row) => row.id === mount.itemCharacterId
            );
            const mountImageKey =
              inventoryEntry?.item?.imageKey ??
              mount.itemCharacter?.item?.imageKey ??
              null;
            const mountImageUrl = mountedItemImageUrls[mount.itemCharacterId];
            return (
              <li
                key={mount.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-white/10 bg-black/20 px-3 py-2"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md border border-white/15 bg-white/5">
                    {mountImageKey && mountImageUrl ? (
                      <SignedRemoteImage
                        src={mountImageUrl}
                        imageKey={mountImageKey}
                        alt=""
                        width={48}
                        height={48}
                        className="h-12 w-12 object-cover object-center"
                      />
                    ) : (
                      <ImageLoadingSkeleton
                        variant="item"
                        className="h-full w-full !bg-transparent"
                        animated={
                          mountImageKey != null && mountImageUrl === undefined
                        }
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    {inventoryEntry ? (
                      <Button
                        type="button"
                        variant="modalInlineLink"
                        fullWidth={false}
                        className="!p-0 text-left font-medium text-white underline-offset-2 hover:underline"
                        disabled={busy}
                        onClick={() => onOpenItemDetail(mount.itemCharacterId)}
                      >
                        {label}
                      </Button>
                    ) : (
                      <div className="font-medium text-white">{label}</div>
                    )}
                    {mount.mountSlot ? (
                      <div className="text-xs text-white/60">
                        Slot: {mount.mountSlot}
                      </div>
                    ) : null}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="modalPaleOutline"
                  fullWidth={false}
                  disabled={busy}
                  onClick={() => {
                    void runAction(`detach-${mount.id}`, async () => {
                      await detachCharacterVehicleMountedItem(
                        characterId,
                        entry.id,
                        mount.id
                      );
                    });
                  }}
                >
                  Detach
                </Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-white/70">No items mounted yet.</p>
      )}

      <SelectDropdown
        id={`vehicle-mount-item-${entry.id}`}
        label="Inventory item"
        surface="modal"
        placeholder={
          mountRefused
            ? overCap
              ? "Over mount cap"
              : "Mount capacity reached"
            : mountOptions.length === 0
              ? "No mountable items"
              : "Select an item to mount"
        }
        value={mountItemId}
        options={mountOptions}
        disabled={busy || mountRefused || mountOptions.length === 0}
        onChange={setMountItemId}
      />
      <Button
        type="button"
        variant="modalPaleOutline"
        fullWidth={false}
        disabled={busy || !mountItemId || mountRefused}
        onClick={() => {
          void runAction("attach-mount", async () => {
            await attachCharacterVehicleMountedItem(characterId, entry.id, {
              itemCharacterId: mountItemId,
            });
            setMountItemId("");
            setMountStatHint(
              entry.sourceType === "UNIQUE_VEHICLE"
                ? "Item mounted. Edit this unique vehicle’s stats to reflect the mod’s effects."
                : "Item mounted. Create a unique vehicle from this template to edit stats for this mod."
            );
          });
        }}
      >
        Mount item
      </Button>
    </section>
  );
}
