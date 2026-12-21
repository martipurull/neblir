"use client";

import {
  formatItemLocationLabel,
  isItemCarried,
} from "@/app/lib/constants/inventory";
import {
  deleteCharacterInventoryEntry,
  transferInventoryItem,
  updateCharacterInventoryEntry,
} from "@/lib/api/items";
import { ItemDetailPicture } from "@/app/components/shared/ItemDetailPicture";
import { ModalShell } from "@/app/components/shared/ModalShell";
import { StoredRichTextHtml } from "@/app/components/shared/StoredRichTextHtml";
import type { SelectDropdownOption } from "@/app/components/shared/SelectDropdown";
import { Button } from "@/app/components/shared/Button";
import { DangerConfirmModal } from "@/app/components/shared/DangerConfirmModal";
import { SelectDropdown } from "@/app/components/shared/SelectDropdown";
import { copyCountForStack } from "@/app/lib/itemHolding";
import { useImageUrls } from "@/hooks/use-image-urls";
import { getUserSafeErrorMessage } from "@/lib/userSafeError";
import { useEffect, useMemo, useState } from "react";
import { ItemDamageRollModal } from "./itemDetailModal/ItemDamageRollModal";
import { ItemDetailExtraWeaponGrid } from "./itemDetailModal/ItemDetailExtraWeaponGrid";
import { ItemDetailEquipSection } from "./itemDetailModal/ItemDetailEquipSection";
import { ItemDetailHoldingEditor } from "./itemDetailModal/ItemDetailHoldingEditor";
import { ItemDetailDiscardSection } from "./itemDetailModal/ItemDetailDiscardSection";
import { ItemDetailGiveSection } from "./itemDetailModal/ItemDetailGiveSection";
import { ItemDetailLocationSection } from "./itemDetailModal/ItemDetailLocationSection";
import { ItemDetailSummaryGrid } from "./itemDetailModal/ItemDetailSummaryGrid";
import { ItemDetailUsesSection } from "./itemDetailModal/ItemDetailUsesSection";
import type { ItemDetailModalProps } from "./itemDetailModal/types";
import { useInventoryUses } from "./itemDetailModal/useInventoryUses";
import type { ItemStatus } from "@/app/lib/types/item";
import { ITEM_STATUS_LABELS } from "@/app/lib/types/item";
import {
  getWeaponDamage,
  hasExtraWeaponCombatStats,
} from "./itemDetailModal/weaponDerived";

export type { ItemDetailModalProps } from "./itemDetailModal/types";

export function ItemDetailModal({
  isOpen,
  onClose,
  entry,
  characterId,
  gameId,
  mutate,
  resolveGiveRecipients,
  equipControl,
  rollPrivacy,
  onEditUniqueItem,
  vehicleNamesById,
  botNamesById,
  stashNames = [],
  stackSize = 1,
}: ItemDetailModalProps) {
  const [isDiscarding, setIsDiscarding] = useState(false);
  const [discardError, setDiscardError] = useState<string | null>(null);
  const [discardCountDraft, setDiscardCountDraft] = useState("1");
  const [giveOpen, setGiveOpen] = useState(false);
  const [giveCountDraft, setGiveCountDraft] = useState("1");
  const [recipientId, setRecipientId] = useState("");
  const [recipientOptions, setRecipientOptions] = useState<
    SelectDropdownOption[]
  >([]);
  const [recipientsLoading, setRecipientsLoading] = useState(false);
  const [recipientsError, setRecipientsError] = useState<string | null>(null);
  const [giveSubmitting, setGiveSubmitting] = useState(false);
  const [giveError, setGiveError] = useState<string | null>(null);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [isSettingLocation, setIsSettingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [damageRollOpen, setDamageRollOpen] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const { maxUses, displayUses, updateUses, canIncreaseUses } =
    useInventoryUses({
      entry,
      characterId,
      mutate,
    });

  useEffect(() => {
    if (!isOpen) {
      setGiveOpen(false);
      setDiscardConfirmOpen(false);
      setRecipientId("");
      setRecipientOptions([]);
      setRecipientsError(null);
      setGiveError(null);
      setGiveCountDraft("1");
      setDamageRollOpen(false);
      setStatusError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!giveOpen || !resolveGiveRecipients) return;
    setRecipientsLoading(true);
    setRecipientsError(null);
    void resolveGiveRecipients(entry)
      .then((opts) => {
        setRecipientOptions(opts);
        setRecipientId("");
      })
      .catch((e: unknown) => {
        setRecipientOptions([]);
        setRecipientsError(
          getUserSafeErrorMessage(e, "Could not load characters")
        );
      })
      .finally(() => setRecipientsLoading(false));
  }, [giveOpen, resolveGiveRecipients, entry]);

  const carried = isItemCarried(entry);
  const displayLocation = carried
    ? "On hand"
    : (formatItemLocationLabel(entry.itemLocation, {
        vehicleNamesById,
        botNamesById,
      }) ?? "—");

  const itemImageKey =
    entry.item && "imageKey" in entry.item
      ? (entry.item as { imageKey?: string | null }).imageKey
      : null;
  const imageEntries = useMemo(
    () =>
      itemImageKey ? [{ id: `item-${entry.id}`, imageKey: itemImageKey }] : [],
    [entry.id, itemImageKey]
  );
  const imageUrls = useImageUrls(imageEntries);
  const itemImageUrl = itemImageKey ? imageUrls[`item-${entry.id}`] : null;

  const statusOptions = useMemo(
    () =>
      (Object.keys(ITEM_STATUS_LABELS) as ItemStatus[]).map((value) => ({
        value,
        label: ITEM_STATUS_LABELS[value],
      })),
    []
  );

  const discardCount = copyCountForStack(discardCountDraft, stackSize);
  const giveCount = copyCountForStack(giveCountDraft, stackSize);

  const submitPlaceChange = async (
    body:
      | {
          action: "leave";
          placeName: string;
          gameId: string | null;
          count: number;
        }
      | { action: "take"; count: number },
    failureMessage: string
  ) => {
    setLocationError(null);
    setIsSettingLocation(true);
    try {
      await updateCharacterInventoryEntry(characterId, entry.id, body);
      await mutate();
    } catch (e) {
      setLocationError(getUserSafeErrorMessage(e, failureMessage));
    } finally {
      setIsSettingLocation(false);
    }
  };

  const handleLeave = (stashName: string, count: number) =>
    submitPlaceChange(
      { action: "leave", placeName: stashName, gameId: gameId ?? null, count },
      "Could not leave this item."
    );

  const handleTakeWithYou = (count: number) =>
    submitPlaceChange(
      { action: "take", count },
      "Could not take this item with you."
    );

  const handleDiscard = async () => {
    setDiscardError(null);
    setIsDiscarding(true);
    try {
      await deleteCharacterInventoryEntry(characterId, entry.id, discardCount);
      await mutate();
      setDiscardConfirmOpen(false);
      onClose();
    } catch (e) {
      setDiscardError(getUserSafeErrorMessage(e, "Failed to discard item"));
    } finally {
      setIsDiscarding(false);
    }
  };

  const handleStatusChange = async (status: ItemStatus) => {
    if (status === entry.status) return;
    setStatusError(null);
    setIsUpdatingStatus(true);
    try {
      await updateCharacterInventoryEntry(characterId, entry.id, {
        action: "setStatus",
        status,
      });
      await mutate();
    } catch (e) {
      setStatusError(
        getUserSafeErrorMessage(e, "Failed to update item status")
      );
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleGiveConfirm = async () => {
    if (!recipientId) {
      setGiveError("Choose a character to give the item to.");
      return;
    }
    setGiveError(null);
    setGiveSubmitting(true);
    try {
      await transferInventoryItem(characterId, entry.id, {
        toCharacterId: recipientId,
        count: giveCount,
      });
      await mutate();
      setGiveOpen(false);
      onClose();
    } catch (e) {
      setGiveError(getUserSafeErrorMessage(e, "Failed to give item"));
    } finally {
      setGiveSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const name = entry.customName ?? entry.item?.name ?? "Unknown item";
  const item = entry.item;
  const isWeapon = item?.type === "WEAPON";
  const weaponDamage = getWeaponDamage(item ?? undefined);
  const hasRangeAtkBonus = isWeapon && item?.attackRangeBonus != null;
  const showExtraWeaponGrid =
    item != null && isWeapon && hasExtraWeaponCombatStats(item);

  return (
    <>
      <ModalShell
        isOpen
        onClose={onClose}
        title="Item details"
        titleId="item-detail-modal-title"
        maxWidthClass="max-w-md"
        maxHeightClass="max-h-[90vh]"
      >
        <div className="space-y-3 text-sm">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <span className="text-white/60 uppercase tracking-wider">
                Name
              </span>
              <p className="mt-0.5 text-white">{name}</p>
            </div>
            <ItemDetailPicture
              imageKey={itemImageKey}
              imageUrl={itemImageUrl}
              name={name}
              className="mr-4"
            />
          </div>
          <div>
            <span className="text-white/60 uppercase tracking-wider">
              Status
            </span>
            <div className="mt-0.5 rounded-md bg-transparent p-2">
              <SelectDropdown
                id={`item-detail-status-${entry.id}`}
                label="Item condition"
                showLabel={false}
                placeholder="Choose status…"
                value={entry.status}
                options={statusOptions}
                disabled={isUpdatingStatus}
                pinValueFirst={entry.status}
                onChange={(v) => void handleStatusChange(v as ItemStatus)}
              />
            </div>
            {statusError ? (
              <p className="mt-1 text-xs text-neblirDanger-600">
                {statusError}
              </p>
            ) : null}
          </div>
          {item?.description && (
            <div>
              <span className="text-white/60 uppercase tracking-wider">
                Description
              </span>
              <StoredRichTextHtml
                content={item.description}
                className="mt-0.5 text-white"
              />
            </div>
          )}
          {item && "usage" in item && item.usage && (
            <div>
              <span className="text-white/60 uppercase tracking-wider">
                Usage
              </span>
              <StoredRichTextHtml
                content={item.usage}
                className="mt-0.5 text-white"
              />
            </div>
          )}

          <ItemDetailHoldingEditor
            key={entry.id}
            characterId={characterId}
            itemCharacterId={entry.id}
            nickname={entry.customName ?? ""}
            mutate={mutate}
          />

          <ItemDetailSummaryGrid
            entry={entry}
            item={item ?? undefined}
            displayLocation={displayLocation}
            isWeapon={isWeapon}
            hasRangeAtkBonus={hasRangeAtkBonus}
            weaponDamage={weaponDamage}
            onOpenDamageRoll={() => setDamageRollOpen(true)}
          />

          {maxUses != null && (
            <ItemDetailUsesSection
              displayUses={displayUses}
              maxUses={maxUses}
              onDelta={updateUses}
              allowIncrease={canIncreaseUses}
            />
          )}

          <ItemDetailLocationSection
            key={`leave-${entry.id}`}
            carried={carried}
            stackSize={stackSize}
            stashNames={stashNames}
            onLeave={(stashName, count) => {
              void handleLeave(stashName, count);
            }}
            onTakeWithYou={(count) => void handleTakeWithYou(count)}
            isSettingLocation={isSettingLocation}
            locationError={locationError}
          />

          {equipControl && (
            <ItemDetailEquipSection
              entry={entry}
              carried={carried}
              carriedInventory={equipControl.carriedInventory}
              equippingId={equipControl.equippingId}
              unequippingId={equipControl.unequippingId}
              onEquip={() => void equipControl.onEquip(entry)}
              onUnequip={() => void equipControl.onUnequip(entry)}
            />
          )}

          {showExtraWeaponGrid && item && (
            <ItemDetailExtraWeaponGrid item={item} />
          )}

          {item?.notes && (
            <div>
              <span className="text-white/60 uppercase tracking-wider">
                Notes
              </span>
              <StoredRichTextHtml
                content={item.notes}
                className="mt-0.5 text-white"
              />
            </div>
          )}

          {onEditUniqueItem ? (
            <Button
              type="button"
              variant="semanticSafeOutline"
              fullWidth
              onClick={onEditUniqueItem}
            >
              Edit unique item
            </Button>
          ) : null}

          <div className="mt-6 pt-4 border-t border-white/20 space-y-3">
            {resolveGiveRecipients ? (
              <ItemDetailGiveSection
                giveOpen={giveOpen}
                stackSize={stackSize}
                countDraft={giveCountDraft}
                onCountDraftChange={setGiveCountDraft}
                recipientId={recipientId}
                onRecipientIdChange={setRecipientId}
                recipientOptions={recipientOptions}
                recipientsLoading={recipientsLoading}
                recipientsError={recipientsError}
                giveError={giveError}
                giveSubmitting={giveSubmitting}
                onGiveConfirm={() => void handleGiveConfirm()}
                onGiveOpen={() => setGiveOpen(true)}
                onGiveCancel={() => {
                  setGiveOpen(false);
                  setGiveError(null);
                }}
              />
            ) : null}
            <ItemDetailDiscardSection
              stackSize={stackSize}
              countDraft={discardCountDraft}
              onCountDraftChange={setDiscardCountDraft}
              isDiscarding={isDiscarding}
              onDiscard={() => {
                setDiscardError(null);
                setDiscardConfirmOpen(true);
              }}
            />
          </div>
        </div>
      </ModalShell>

      <DangerConfirmModal
        isOpen={discardConfirmOpen}
        variant="modalBackground"
        title={
          discardCount > 1
            ? `Discard ${discardCount} copies of ${name}?`
            : `Discard ${name}?`
        }
        description="This cannot be undone."
        confirmLabel="Discard"
        confirmSubmittingLabel="Discarding…"
        isSubmitting={isDiscarding}
        errorMessage={discardError}
        onCancel={() => {
          if (isDiscarding) return;
          setDiscardConfirmOpen(false);
        }}
        onConfirm={() => void handleDiscard()}
      />

      {weaponDamage && (
        <ItemDamageRollModal
          isOpen={damageRollOpen}
          onClose={() => setDamageRollOpen(false)}
          damage={weaponDamage}
          gameId={gameId}
          characterId={characterId}
          rollPrivacy={rollPrivacy}
        />
      )}
    </>
  );
}
