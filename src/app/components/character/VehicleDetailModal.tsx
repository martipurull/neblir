"use client";

import { ItemDetailModal } from "@/app/components/character/ItemDetailModal";
import {
  CurrentHpAdjustRow,
  DetailRow,
  locomotionLabel,
  statusClassName,
  VEHICLE_STATUS_LABELS,
} from "@/app/components/character/vehicleDetailModal/VehicleDetailStatRows";
import { VehicleHoldingEditor } from "@/app/components/character/vehicleDetailModal/VehicleHoldingEditor";
import { Button } from "@/app/components/shared/Button";
import { Checkbox } from "@/app/components/shared/Checkbox";
import { DangerConfirmModal } from "@/app/components/shared/DangerConfirmModal";
import { ImageLoadingSkeleton } from "@/app/components/shared/ImageLoadingSkeleton";
import { ModalShell } from "@/app/components/shared/ModalShell";
import {
  SelectDropdown,
  type SelectDropdownOption,
} from "@/app/components/shared/SelectDropdown";
import { SignedRemoteImage } from "@/app/components/shared/SignedRemoteImage";
import { RichTextField } from "@/app/components/shared/RichTextField";
import { StoredRichTextHtml } from "@/app/components/shared/StoredRichTextHtml";
import { TextField } from "@/app/components/shared/TextField";
import { useHoldingCurrentHpDraft } from "@/hooks/use-holding-current-hp-draft";
import { useImageUrls } from "@/hooks/use-image-urls";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  VEHICLE_ACCELERATION_LABEL,
  VEHICLE_COMBAT_SPEED_HELP,
  VEHICLE_COMBAT_SPEED_LABEL,
  VEHICLE_TRAVEL_SPEED_HELP,
  VEHICLE_TRAVEL_SPEED_LABEL,
} from "@/app/lib/constants/vehicleFields";
import { isItemCarried } from "@/app/lib/constants/inventory";
import { isItemInventoryOperational } from "@/app/lib/types/item";
import { getDerivedVehicleStatus } from "@/app/lib/vehicleReadiness";
import {
  addCharacterVehiclePassenger,
  attachCharacterVehicleMountedItem,
  deleteCharacterVehicleEntry,
  detachCharacterVehicleMountedItem,
  removeCharacterVehiclePassenger,
  retrieveCharacterVehicleCargo,
  stowCharacterVehicleCargo,
  transferCharacterVehicle,
  updateCharacterActiveVehicle,
  updateCharacterVehicleEntry,
} from "@/lib/api/vehicles";
import { getUserSafeErrorMessage } from "@/lib/userSafeError";
import type { KeyedMutator } from "swr";
import type { CharacterDetail, ItemCharacter } from "@/app/lib/types/character";
import type { VehicleCharacter } from "@/app/lib/types/vehicle";

export type VehicleDetailModalProps = {
  isOpen: boolean;
  onCloseAction: () => void;
  entry: VehicleCharacter;
  character: CharacterDetail;
  characterId: string;
  inventory: NonNullable<CharacterDetail["inventory"]>;
  /** ItemCharacter ids already mounted on any of this character's vehicles. */
  allMountedItemCharacterIds?: string[];
  activeVehicleCharacterId?: string | null;
  activeGameId?: string | null;
  mutateAction: KeyedMutator<CharacterDetail | null>;
  resolveGiveRecipientsAction: (
    entry: VehicleCharacter
  ) => Promise<SelectDropdownOption[]>;
  /** Same-game give recipients for inventory items (mounted item detail). */
  resolveItemGiveRecipientsAction?: (
    entry: ItemCharacter
  ) => Promise<SelectDropdownOption[]>;
  onEditUniqueVehicleAction?: () => void;
  onEditUniqueItemAction?: (uniqueItemId: string) => void;
};

export function VehicleDetailModal({
  isOpen,
  onCloseAction,
  entry,
  character,
  characterId,
  inventory,
  allMountedItemCharacterIds = [],
  activeVehicleCharacterId,
  activeGameId = null,
  mutateAction,
  resolveGiveRecipientsAction,
  resolveItemGiveRecipientsAction,
  onEditUniqueVehicleAction,
  onEditUniqueItemAction,
}: VehicleDetailModalProps) {
  const hp = useHoldingCurrentHpDraft(entry.currentHp, entry.effectiveMaxHp);
  const [hpSaving, setHpSaving] = useState(false);

  const [notesDraft, setNotesDraft] = useState(entry.notes ?? "");
  const notesRef = useRef(entry.notes ?? "");
  const [parkedAtDraft, setParkedAtDraft] = useState(entry.parkedAt ?? "");
  const [dismountLocation, setDismountLocation] = useState(
    entry.parkedAt ?? ""
  );
  const [recipientId, setRecipientId] = useState("");
  const [recipientOptions, setRecipientOptions] = useState<
    SelectDropdownOption[]
  >([]);
  const [recipientsLoading, setRecipientsLoading] = useState(false);
  const [transferConfirmOpen, setTransferConfirmOpen] = useState(false);
  const [alreadyRidingWarningOpen, setAlreadyRidingWarningOpen] =
    useState(false);
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false);
  const [mountItemId, setMountItemId] = useState("");
  const [mountStatHint, setMountStatHint] = useState<string | null>(null);
  const [mountedDetailItemId, setMountedDetailItemId] = useState<string | null>(
    null
  );
  const [cargoItemId, setCargoItemId] = useState("");
  const [passengerId, setPassengerId] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const imageKey = entry.vehicle?.imageKey ?? null;
  const imageEntries = useMemo(
    () => (imageKey ? [{ id: `vehicle-${entry.id}`, imageKey }] : []),
    [entry.id, imageKey]
  );
  const imageUrls = useImageUrls(imageEntries);
  const imageUrl = imageKey ? imageUrls[`vehicle-${entry.id}`] : null;
  const isActive = activeVehicleCharacterId === entry.id;
  const displayName =
    entry.customName ?? entry.vehicle?.name ?? "Unknown vehicle";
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
  const cargoItems = useMemo(() => entry.cargoItems ?? [], [entry.cargoItems]);
  const passengers = useMemo(() => entry.passengers ?? [], [entry.passengers]);
  const passengerCharacterIds = useMemo(
    () => entry.passengerCharacterIds ?? [],
    [entry.passengerCharacterIds]
  );
  const maxMountedItems = entry.vehicle?.maxMountedItems ?? null;
  const maxCargoWeightKg = entry.vehicle?.maxCargoWeightKg ?? null;
  const maxPassengers = entry.vehicle?.maxPassengers ?? 1;
  const mountAtCapacity =
    maxMountedItems != null && mountedItems.length >= maxMountedItems;
  const cargoWeightKg = entry.cargoWeightKg ?? 0;
  const occupantCount = entry.occupantCount ?? 0;
  const passengerAtCapacity =
    !entry.driverPresent || occupantCount >= maxPassengers;

  const mountedDetailEntry = useMemo(
    () =>
      mountedDetailItemId
        ? (inventory.find((row) => row.id === mountedDetailItemId) ?? null)
        : null,
    [inventory, mountedDetailItemId]
  );

  const mountedItemCharacterIds = useMemo(() => {
    const ids = new Set<string>(allMountedItemCharacterIds);
    for (const mount of mountedItems) {
      ids.add(mount.itemCharacterId);
    }
    return ids;
  }, [allMountedItemCharacterIds, mountedItems]);

  const mountableInventoryOptions: SelectDropdownOption[] = useMemo(() => {
    return inventory
      .filter(
        (row) =>
          isItemCarried(row) &&
          isItemInventoryOperational(row.status) &&
          row.item?.vehicleMountable === true &&
          !mountedItemCharacterIds.has(row.id)
      )
      .map((row) => ({
        value: row.id,
        label:
          row.customName?.trim() ?? row.item?.name?.trim() ?? "Unknown item",
      }))
      .sort((a, b) =>
        a.label.localeCompare(b.label, undefined, { sensitivity: "base" })
      );
  }, [inventory, mountedItemCharacterIds]);

  const stowableCargoOptions: SelectDropdownOption[] = useMemo(() => {
    return inventory
      .filter(
        (row) =>
          isItemCarried(row) &&
          isItemInventoryOperational(row.status) &&
          !mountedItemCharacterIds.has(row.id)
      )
      .map((row) => ({
        value: row.id,
        label:
          row.customName?.trim() ?? row.item?.name?.trim() ?? "Unknown item",
      }))
      .sort((a, b) =>
        a.label.localeCompare(b.label, undefined, { sensitivity: "base" })
      );
  }, [inventory, mountedItemCharacterIds]);

  const passengerOptions: SelectDropdownOption[] = useMemo(
    () =>
      recipientOptions.filter(
        (option) =>
          option.value !== characterId &&
          !passengerCharacterIds.includes(option.value)
      ),
    [characterId, passengerCharacterIds, recipientOptions]
  );

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setRecipientsLoading(true);
    setActionError(null);
    void resolveGiveRecipientsAction(entry)
      .then((options) => {
        if (cancelled) return;
        setRecipientOptions(options);
        setRecipientId("");
      })
      .catch((e) => {
        if (cancelled) return;
        setRecipientOptions([]);
        setActionError(getUserSafeErrorMessage(e, "Could not load characters"));
      })
      .finally(() => {
        if (!cancelled) setRecipientsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [entry, isOpen, resolveGiveRecipientsAction]);

  const saveCurrentHp = async () => {
    const next = hp.draft.hpSaveWouldSend;
    if (next == null || hpSaving) return;
    setHpSaving(true);
    setActionError(null);
    try {
      await updateCharacterVehicleEntry(characterId, entry.id, {
        action: "setHp",
        currentHp: next,
      });
      await mutateAction();
      hp.noteSaved(next);
    } catch (saveError) {
      setActionError(getUserSafeErrorMessage(saveError, "Failed to update HP"));
    } finally {
      setHpSaving(false);
    }
  };

  const readiness = getDerivedVehicleStatus({
    currentHp: hp.draft.displayedHp,
    isBeyondRepair: entry.isBeyondRepair,
  });

  const runAction = async (label: string, action: () => Promise<void>) => {
    setBusyAction(label);
    setActionError(null);
    try {
      await action();
      await mutateAction();
    } catch (e) {
      const message = getUserSafeErrorMessage(e, "Vehicle action failed");
      if (
        label === "mount" &&
        message.includes("Dismount the current vehicle")
      ) {
        setAlreadyRidingWarningOpen(true);
        return;
      }
      setActionError(message);
    } finally {
      setBusyAction(null);
    }
  };

  const riddenVehicleName = useMemo(() => {
    const ridden = (character.vehicles ?? []).find(
      (vehicle) => vehicle.id === activeVehicleCharacterId
    );
    return (
      ridden?.customName ?? ridden?.vehicle?.name ?? "your current vehicle"
    );
  }, [activeVehicleCharacterId, character.vehicles]);

  const isAlreadyRidingAnotherVehicle = Boolean(
    activeVehicleCharacterId && activeVehicleCharacterId !== entry.id
  );

  const requestMount = () => {
    if (isAlreadyRidingAnotherVehicle) {
      setActionError(null);
      setAlreadyRidingWarningOpen(true);
      return;
    }
    void runAction("mount", async () => {
      await updateCharacterActiveVehicle(characterId, {
        action: "mount",
        vehicleCharacterId: entry.id,
      });
    });
  };

  const requestTransfer = () => {
    if (!recipientId) {
      setActionError("Choose a character to transfer the vehicle to.");
      return;
    }
    setActionError(null);
    setTransferConfirmOpen(true);
  };

  const handleTransferConfirm = async () => {
    if (!recipientId) {
      setTransferConfirmOpen(false);
      setActionError("Choose a character to transfer the vehicle to.");
      return;
    }
    await runAction("transfer", async () => {
      await transferCharacterVehicle(characterId, entry.id, {
        toCharacterId: recipientId,
      });
      setTransferConfirmOpen(false);
      onCloseAction();
    });
  };

  const handleRemove = async () => {
    await runAction("remove", async () => {
      await deleteCharacterVehicleEntry(characterId, entry.id);
      setRemoveConfirmOpen(false);
      onCloseAction();
    });
  };

  if (!isOpen) return null;

  return (
    <ModalShell
      isOpen
      onClose={onCloseAction}
      title="Vehicle details"
      titleId="vehicle-detail-modal-title"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4 text-sm text-white">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold text-white">
                {displayName}
              </h3>
              <span
                className={`rounded-full border px-2 py-0.5 text-xs ${statusClassName(readiness)}`}
              >
                {VEHICLE_STATUS_LABELS[readiness]}
              </span>
              {isActive ? (
                <span className="rounded-full border border-paleBlue px-2 py-0.5 text-xs text-paleBlue">
                  Riding
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-white/70">
              {entry.vehicle?.brand ? `${entry.vehicle.brand} · ` : ""}
              {entry.vehicle?.vehicleSizeCategory ?? "—"} ·{" "}
              {locomotionLabel(entry.vehicle?.locomotionModes)}
            </p>
          </div>
          {imageKey ? (
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg">
              {imageUrl ? (
                <SignedRemoteImage
                  src={imageUrl}
                  imageKey={imageKey}
                  alt=""
                  width={80}
                  height={80}
                  className="h-20 w-20 object-cover object-center"
                />
              ) : imageUrl === undefined ? (
                <ImageLoadingSkeleton variant="vehicle" />
              ) : null}
            </div>
          ) : null}
        </div>

        {entry.vehicle?.description ? (
          <div>
            <div className="text-[11px] uppercase tracking-wider text-white/60">
              Description
            </div>
            <StoredRichTextHtml
              content={entry.vehicle.description}
              className="mt-1 text-white"
            />
          </div>
        ) : null}

        <VehicleHoldingEditor
          key={entry.id}
          characterId={characterId}
          vehicleCharacterId={entry.id}
          nickname={entry.customName ?? ""}
          maxHpBonus={entry.maxHpBonus}
          disabled={busyAction != null}
          mutate={mutateAction}
        />

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <CurrentHpAdjustRow
            currentHp={hp.draft.displayedHp}
            maxHp={hp.draft.effectiveMaxHp}
            editable
            disabled={busyAction != null || hpSaving}
            dirty={hp.draft.hpSaveWouldSend != null}
            onAdjust={(amount) => {
              if (amount < 0) hp.stepDown();
              else if (amount > 0) hp.stepUp();
            }}
            onCancel={hp.cancel}
            onSave={() => {
              void saveCurrentHp();
            }}
          />
          <DetailRow label="Effective max HP" value={entry.effectiveMaxHp} />
          <DetailRow
            label={VEHICLE_COMBAT_SPEED_LABEL}
            hint={VEHICLE_COMBAT_SPEED_HELP}
            value={
              entry.vehicle?.combatSpeedMetres != null
                ? `${entry.vehicle.combatSpeedMetres} m`
                : "—"
            }
          />
          <DetailRow
            label={VEHICLE_TRAVEL_SPEED_LABEL}
            hint={VEHICLE_TRAVEL_SPEED_HELP}
            value={
              entry.vehicle?.travelSpeedKmh != null
                ? `${entry.vehicle.travelSpeedKmh} km/h`
                : "—"
            }
          />
          <DetailRow
            label="Manoeuvrability"
            value={entry.vehicle?.manoeuvrability}
          />
          <DetailRow
            label={VEHICLE_ACCELERATION_LABEL}
            value={entry.vehicle?.acceleration}
          />
          <DetailRow
            label="Max passengers"
            value={entry.vehicle?.maxPassengers}
          />
          <DetailRow
            label="Max mounted items"
            value={entry.vehicle?.maxMountedItems}
          />
          <DetailRow
            label="Parked at"
            value={isActive ? "Mounted" : entry.parkedAt}
          />
        </div>

        <section className="space-y-3 rounded-md border border-white/10 bg-white/5 p-3">
          <div>
            <div className="font-medium text-white">Condition</div>
            <p className="text-xs text-white/65">
              Broken down status is derived from HP. Beyond repair is a manual
              lock.
            </p>
          </div>
          <Checkbox
            checked={entry.isBeyondRepair}
            onChange={(checked) => {
              void runAction("beyond-repair", async () => {
                await updateCharacterVehicleEntry(characterId, entry.id, {
                  action: "setBeyondRepair",
                  isBeyondRepair: checked,
                });
              });
            }}
            label="Mark as beyond repair"
            disabled={busyAction != null}
            tone="inverse"
          />
        </section>

        <section className="space-y-3 rounded-md border border-white/10 bg-white/5 p-3">
          <div>
            <div className="font-medium text-white">Riding and parking</div>
            <p className="text-xs text-white/65">
              Mounting clears the parked location. Dismounting requires a
              location.
            </p>
          </div>
          {isActive ? (
            <>
              <TextField
                id={`vehicle-dismount-location-${entry.id}`}
                type="text"
                variant="dark"
                value={dismountLocation}
                onChange={(e) => setDismountLocation(e.target.value)}
                placeholder="Where did you leave the vehicle?"
                disabled={busyAction != null}
              />
              <Button
                type="button"
                variant="modalPalePrimary"
                fullWidth={false}
                disabled={busyAction != null || !dismountLocation.trim()}
                onClick={() => {
                  void runAction("dismount", async () => {
                    await updateCharacterActiveVehicle(characterId, {
                      action: "dismount",
                      parkedAt: dismountLocation.trim(),
                    });
                  });
                }}
              >
                Dismount vehicle
              </Button>
            </>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="modalPalePrimary"
                  fullWidth={false}
                  disabled={busyAction != null || !entry.canBeRidden}
                  onClick={requestMount}
                >
                  {entry.canBeRidden ? "Mount vehicle" : "Cannot be ridden"}
                </Button>
              </div>
              <div className="space-y-2">
                <TextField
                  id={`vehicle-parked-at-${entry.id}`}
                  type="text"
                  variant="dark"
                  value={parkedAtDraft}
                  onChange={(e) => setParkedAtDraft(e.target.value)}
                  placeholder="Set parked location"
                  disabled={busyAction != null}
                />
                <Button
                  type="button"
                  variant="modalPaleOutline"
                  fullWidth={false}
                  disabled={busyAction != null || !parkedAtDraft.trim()}
                  onClick={() => {
                    void runAction("parked-at", async () => {
                      await updateCharacterVehicleEntry(characterId, entry.id, {
                        action: "setParkedAt",
                        parkedAt: parkedAtDraft.trim(),
                      });
                    });
                  }}
                >
                  Save parked location
                </Button>
              </div>
            </>
          )}
        </section>

        <section className="space-y-3 rounded-md border border-white/10 bg-white/5 p-3">
          <div>
            <div className="font-medium text-white">Instance notes</div>
            <p className="text-xs text-white/65">
              These notes belong to this owned vehicle row, not the catalogue
              template.
            </p>
          </div>
          <RichTextField
            id={`vehicle-notes-${entry.id}`}
            variant="dark"
            value={notesDraft}
            onChange={(html) => {
              notesRef.current = html;
              setNotesDraft(html);
            }}
            onBlur={() => {}}
            minHeightClass="min-h-24"
            disabled={busyAction != null}
          />
          <Button
            type="button"
            variant="modalPaleOutline"
            fullWidth={false}
            disabled={busyAction != null}
            onClick={() => {
              void runAction("notes", async () => {
                await updateCharacterVehicleEntry(characterId, entry.id, {
                  action: "setNotes",
                  notes: notesRef.current.trim() || null,
                });
              });
            }}
          >
            Save notes
          </Button>
        </section>

        <section className="space-y-3 rounded-md border border-white/10 bg-white/5 p-3">
          <div>
            <div className="font-medium text-white">Mounted items</div>
            <p className="text-xs text-white/65">
              Only items marked as vehicle-mountable can be attached. Ownership
              stays with the character. Mounted items move to Stored under this
              vehicle and no longer count toward carried weight; equipped items
              are unequipped when mounted. Mounted parts do not auto-change
              vehicle stats — edit a unique vehicle to apply their effects.
              {maxMountedItems != null
                ? ` Capacity: ${mountedItems.length}/${maxMountedItems}.`
                : null}
            </p>
            {mountStatHint ? (
              <p className="mt-2 text-xs text-neblirWarning-200">
                {mountStatHint}
              </p>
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
                const mountImageUrl =
                  mountedItemImageUrls[mount.itemCharacterId];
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
                              mountImageKey != null &&
                              mountImageUrl === undefined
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
                            disabled={busyAction != null}
                            onClick={() =>
                              setMountedDetailItemId(mount.itemCharacterId)
                            }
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
                      disabled={busyAction != null}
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
              mountAtCapacity
                ? "Mount capacity reached"
                : mountableInventoryOptions.length === 0
                  ? "No mountable items"
                  : "Select an item to mount"
            }
            value={mountItemId}
            options={mountableInventoryOptions}
            disabled={
              busyAction != null ||
              mountAtCapacity ||
              mountableInventoryOptions.length === 0
            }
            onChange={setMountItemId}
          />
          <Button
            type="button"
            variant="modalPaleOutline"
            fullWidth={false}
            disabled={busyAction != null || !mountItemId || mountAtCapacity}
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

          {cargoItems.length > 0 ? (
            <ul className="space-y-2">
              {cargoItems.map((cargo) => {
                const label =
                  cargo.customName?.trim() ??
                  cargo.item?.name?.trim() ??
                  "Unknown item";
                return (
                  <li
                    key={cargo.itemCharacterId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-white/10 bg-black/20 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-white">{label}</div>
                      <div className="text-xs text-white/60">
                        Qty {cargo.quantity} · {cargo.weightKg.toFixed(1)} kg
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="modalPaleOutline"
                      fullWidth={false}
                      disabled={busyAction != null}
                      onClick={() => {
                        void runAction(
                          `retrieve-${cargo.itemCharacterId}`,
                          async () => {
                            await retrieveCharacterVehicleCargo(
                              characterId,
                              entry.id,
                              cargo.itemCharacterId
                            );
                          }
                        );
                      }}
                    >
                      Retrieve
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-white/70">No cargo stowed.</p>
          )}

          <SelectDropdown
            id={`vehicle-cargo-item-${entry.id}`}
            label="Carried item"
            surface="modal"
            placeholder={
              stowableCargoOptions.length === 0
                ? "No carried items to stow"
                : "Select an item to stow"
            }
            value={cargoItemId}
            options={stowableCargoOptions}
            disabled={busyAction != null || stowableCargoOptions.length === 0}
            onChange={setCargoItemId}
          />
          <Button
            type="button"
            variant="modalPaleOutline"
            fullWidth={false}
            disabled={busyAction != null || !cargoItemId}
            onClick={() => {
              void runAction("stow-cargo", async () => {
                await stowCharacterVehicleCargo(characterId, entry.id, {
                  itemCharacterId: cargoItemId,
                });
                setCargoItemId("");
              });
            }}
          >
            Stow as cargo
          </Button>
        </section>

        <section className="space-y-3 rounded-md border border-white/10 bg-white/5 p-3">
          <div>
            <div className="font-medium text-white">Passengers</div>
            <p className="text-xs text-white/65">
              Max passengers includes the driver. Occupants: {occupantCount}/
              {maxPassengers}
              {entry.driverPresent ? " (driver present)" : " (no driver yet)"}.
            </p>
          </div>

          {passengers.length > 0 ? (
            <ul className="space-y-2">
              {passengers.map((passenger) => {
                const label = [passenger.name, passenger.surname]
                  .filter(Boolean)
                  .join(" ")
                  .trim();
                return (
                  <li
                    key={passenger.characterId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-white/10 bg-black/20 px-3 py-2"
                  >
                    <div className="font-medium text-white">
                      {label || "Unnamed"}
                    </div>
                    <Button
                      type="button"
                      variant="modalPaleOutline"
                      fullWidth={false}
                      disabled={busyAction != null}
                      onClick={() => {
                        void runAction(
                          `remove-passenger-${passenger.characterId}`,
                          async () => {
                            await removeCharacterVehiclePassenger(
                              characterId,
                              entry.id,
                              passenger.characterId
                            );
                          }
                        );
                      }}
                    >
                      Remove
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-white/70">No passengers.</p>
          )}

          <SelectDropdown
            id={`vehicle-passenger-${entry.id}`}
            label="Passenger"
            surface="modal"
            placeholder={
              passengerAtCapacity
                ? "Vehicle is at capacity"
                : passengerOptions.length === 0
                  ? "No eligible passengers"
                  : "Select a character"
            }
            value={passengerId}
            options={passengerOptions}
            disabled={
              busyAction != null ||
              passengerAtCapacity ||
              passengerOptions.length === 0
            }
            onChange={setPassengerId}
          />
          <Button
            type="button"
            variant="modalPaleOutline"
            fullWidth={false}
            disabled={busyAction != null || !passengerId || passengerAtCapacity}
            onClick={() => {
              void runAction("add-passenger", async () => {
                await addCharacterVehiclePassenger(characterId, entry.id, {
                  passengerCharacterId: passengerId,
                });
                setPassengerId("");
              });
            }}
          >
            Add passenger
          </Button>
        </section>

        <section className="space-y-3 rounded-md border border-white/10 bg-white/5 p-3">
          <div>
            <div className="font-medium text-white">Transfer</div>
            <p className="text-xs text-white/65">
              Transfer this vehicle to another visible character who is allowed
              to receive it. Mounted items and cargo go with the vehicle;
              passengers are cleared. Unmount or retrieve anything you want to
              keep first.
            </p>
          </div>
          <SelectDropdown
            id={`vehicle-transfer-recipient-${entry.id}`}
            label="Transfer recipient"
            showLabel={false}
            surface="modal"
            placeholder={
              recipientsLoading ? "Loading characters…" : "Choose a character"
            }
            value={recipientId}
            options={recipientOptions}
            disabled={
              busyAction != null ||
              recipientsLoading ||
              recipientOptions.length === 0
            }
            onChange={setRecipientId}
          />
          <Button
            type="button"
            variant="modalPaleOutline"
            fullWidth={false}
            disabled={busyAction != null || !recipientId}
            onClick={requestTransfer}
          >
            Transfer vehicle
          </Button>
        </section>

        <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
          {onEditUniqueVehicleAction ? (
            <Button
              type="button"
              variant="modalPaleOutline"
              fullWidth={false}
              disabled={busyAction != null}
              onClick={onEditUniqueVehicleAction}
            >
              Edit unique vehicle
            </Button>
          ) : (
            <p className="w-full text-xs text-white/65">
              Catalogue and custom vehicles are not edited in place. Create a
              unique vehicle from the template to change stats.
            </p>
          )}
          <Button
            type="button"
            variant="danger"
            fullWidth={false}
            disabled={busyAction != null}
            onClick={() => {
              setActionError(null);
              setRemoveConfirmOpen(true);
            }}
          >
            Remove vehicle
          </Button>
        </div>

        {actionError ? (
          <p className="text-sm text-neblirDanger-400">{actionError}</p>
        ) : null}
      </div>

      <DangerConfirmModal
        isOpen={alreadyRidingWarningOpen}
        variant="modalBackground"
        hideCancel
        title="Already riding a vehicle"
        description={
          <>
            Dismount {riddenVehicleName} before mounting another vehicle. You
            can ride at most one vehicle at a time.
          </>
        }
        confirmLabel="OK"
        onCancel={() => setAlreadyRidingWarningOpen(false)}
        onConfirm={() => setAlreadyRidingWarningOpen(false)}
      />

      <DangerConfirmModal
        isOpen={transferConfirmOpen}
        variant="modalBackground"
        title="Transfer this vehicle?"
        description={
          <>
            Transferring also moves any mounted items and cargo stowed in this
            vehicle to the recipient. Passengers are cleared. If you want to
            keep those items, unmount or retrieve them first.
          </>
        }
        confirmLabel="Transfer vehicle"
        confirmSubmittingLabel="Transferring…"
        isSubmitting={busyAction === "transfer"}
        errorMessage={transferConfirmOpen ? actionError : null}
        onCancel={() => {
          if (busyAction === "transfer") return;
          setTransferConfirmOpen(false);
        }}
        onConfirm={() => {
          void handleTransferConfirm();
        }}
      />

      <DangerConfirmModal
        isOpen={removeConfirmOpen}
        variant="modalBackground"
        title="Remove this vehicle from the character?"
        description="This cannot be undone."
        confirmLabel="Remove vehicle"
        confirmSubmittingLabel="Removing…"
        isSubmitting={busyAction === "remove"}
        errorMessage={removeConfirmOpen ? actionError : null}
        onCancel={() => {
          if (busyAction === "remove") return;
          setRemoveConfirmOpen(false);
        }}
        onConfirm={() => {
          void handleRemove();
        }}
      />

      {mountedDetailEntry ? (
        <ItemDetailModal
          key={`mounted-item-detail-${mountedDetailEntry.id}`}
          isOpen={Boolean(mountedDetailEntry)}
          onClose={() => setMountedDetailItemId(null)}
          entry={mountedDetailEntry}
          characterId={characterId}
          gameId={activeGameId}
          mutate={mutateAction}
          resolveGiveRecipients={resolveItemGiveRecipientsAction}
          onEditUniqueItem={
            mountedDetailEntry.sourceType === "UNIQUE_ITEM" &&
            onEditUniqueItemAction
              ? () => {
                  onEditUniqueItemAction(mountedDetailEntry.itemId);
                  setMountedDetailItemId(null);
                }
              : undefined
          }
          vehicleNamesById={{ [entry.id]: displayName }}
        />
      ) : null}
    </ModalShell>
  );
}
