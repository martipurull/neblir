"use client";

import {
  BotDamageProfile,
  botConditionClassName,
  botConditionLabel,
} from "@/app/components/character/BotDamageProfile";
import { CurrentHpAdjustRow } from "@/app/components/character/vehicleDetailModal/VehicleDetailStatRows";
import { Button } from "@/app/components/shared/Button";
import { SelectDropdown } from "@/app/components/shared/SelectDropdown";
import type { SelectDropdownOption } from "@/app/components/shared/SelectDropdown";
import { FieldLabel } from "@/app/components/shared/FieldLabel";
import { ImageLoadingSkeleton } from "@/app/components/shared/ImageLoadingSkeleton";
import { ModalShell } from "@/app/components/shared/ModalShell";
import { NumberField } from "@/app/components/shared/NumberField";
import { SignedRemoteImage } from "@/app/components/shared/SignedRemoteImage";
import { RichTextField } from "@/app/components/shared/RichTextField";
import { StoredRichTextHtml } from "@/app/components/shared/StoredRichTextHtml";
import { TextField } from "@/app/components/shared/TextField";
import { BotActionsSection } from "@/app/components/character/BotActionsSection";
import { BotAttributeRollModal } from "@/app/components/character/BotAttributeRollModal";
import { BotCombatRollModal } from "@/app/components/character/BotCombatRollModal";
import { BotCombatSection } from "@/app/components/character/BotCombatSection";
import { BotInitiativeRollModal } from "@/app/components/character/BotInitiativeRollModal";
import { BotHoldingTracksSection } from "@/app/components/character/BotHoldingTracksSection";
import type { BotAttributeRoll } from "@/app/lib/botAttributeRoll";
import type { BotCombatValue } from "@/app/lib/botCombat";
import type { RollPrivacyOptions } from "@/app/lib/roll-privacy";
import { InitiativeOrderModal } from "@/app/components/combat/InitiativeOrderModal";
import { ItemDetailModal } from "@/app/components/character/ItemDetailModal";
import { BotPlacementSection } from "@/app/components/character/BotPlacementSection";
import { BotSpeedReadout } from "@/app/components/character/BotSpeedReadout";
import { botCondition } from "@/app/lib/botTracks";
import { formatWeightKgForDisplay } from "@/app/lib/carryWeightUtils";
import { stackSizeForCopy } from "@/app/lib/itemHolding";
import { DangerConfirmModal } from "@/app/components/shared/DangerConfirmModal";
import type { BotHolding } from "@/app/lib/types/bot";
import type { GameDetail } from "@/app/lib/types/game";
import { useHoldingCurrentHpDraft } from "@/hooks/use-holding-current-hp-draft";
import { useHoldingCurrentHpSave } from "@/hooks/use-holding-current-hp-save";
import { useImageUrls } from "@/hooks/use-image-urls";
import {
  removeCharacterBotHolding,
  transferCharacterBotHolding,
  updateCharacterBotHolding,
} from "@/lib/api/bots";
import { getUserSafeErrorMessage } from "@/lib/userSafeError";
import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyedMutator } from "swr";
import type { CharacterDetail, ItemCharacter } from "@/app/lib/types/character";

type BotDetailModalProps = {
  isOpen: boolean;
  onCloseAction: () => void;
  characterId: string;
  holding: BotHolding | null;
  inventory: ItemCharacter[];
  mutateAction: KeyedMutator<CharacterDetail | null>;
  readOnly?: boolean;
  gameId?: string | null;
  rollPrivacy?: RollPrivacyOptions;
  resolveGiveRecipientsAction?: () => Promise<SelectDropdownOption[]>;
  resolveItemGiveRecipientsAction?: (
    entry: ItemCharacter
  ) => Promise<SelectDropdownOption[]>;
  onEditUniqueAction?: () => void;
  onEditUniqueItemAction?: (uniqueItemId: string) => void;
  initiativeGameDetails?: GameDetail[];
  initiativeGamesLoading?: boolean;
  onInitiativeRegisteredAction?: () => void | Promise<void>;
};

export function BotDetailModal(props: BotDetailModalProps) {
  if (!props.isOpen || !props.holding) return null;
  return (
    <BotDetailModalBody
      key={props.holding.id}
      {...props}
      holding={props.holding}
    />
  );
}

function BotDetailModalBody({
  onCloseAction,
  characterId,
  holding,
  inventory,
  mutateAction,
  readOnly = false,
  gameId = null,
  rollPrivacy = { allowPrivateRoll: false, defaultPrivateRoll: false },
  resolveGiveRecipientsAction,
  resolveItemGiveRecipientsAction,
  onEditUniqueAction,
  onEditUniqueItemAction,
  initiativeGameDetails = [],
  initiativeGamesLoading = false,
  onInitiativeRegisteredAction,
}: BotDetailModalProps & { holding: BotHolding }) {
  const [nickname, setNickname] = useState(holding.customName ?? "");
  const [notes, setNotes] = useState(holding.notes ?? "");
  const notesRef = useRef(holding.notes ?? "");
  const [bonus, setBonus] = useState(String(holding.maxHpBonus));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [rollingAttribute, setRollingAttribute] =
    useState<BotAttributeRoll | null>(null);
  const [rollingCombat, setRollingCombat] = useState<BotCombatValue | null>(
    null
  );
  const [initiativeOpen, setInitiativeOpen] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);
  const [orderGameId, setOrderGameId] = useState<string | null>(null);
  const [itemDetailId, setItemDetailId] = useState<string | null>(null);
  const itemDetailEntry = useMemo(
    () =>
      itemDetailId
        ? (inventory.find((row) => row.id === itemDetailId) ?? null)
        : null,
    [inventory, itemDetailId]
  );
  const hp = useHoldingCurrentHpDraft(
    holding.currentHp,
    holding.effectiveMaxHp
  );
  const hpSave = useHoldingCurrentHpSave({
    hpSaveWouldSend: hp.draft.hpSaveWouldSend,
    noteSaved: hp.noteSaved,
    write: (currentHp) =>
      updateCharacterBotHolding(characterId, holding.id, {
        action: "setHp",
        currentHp,
      }),
    mutate: () => mutateAction(),
    setError,
  });
  const [recipientId, setRecipientId] = useState("");
  const [recipients, setRecipients] = useState<SelectDropdownOption[]>([]);
  const [recipientsLoading, setRecipientsLoading] = useState(false);
  const imageKey = holding.bot?.imageKey ?? null;
  const imageUrls = useImageUrls(
    imageKey ? [{ id: holding.id, imageKey }] : []
  );
  const imageUrl = imageUrls[holding.id];
  const locked = readOnly || busy;

  useEffect(() => {
    if (readOnly || !resolveGiveRecipientsAction) return;
    let cancelled = false;
    setRecipientsLoading(true);
    void resolveGiveRecipientsAction()
      .then((options) => {
        if (!cancelled) setRecipients(options);
      })
      .catch(() => {
        if (!cancelled) setRecipients([]);
      })
      .finally(() => {
        if (!cancelled) setRecipientsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [readOnly, resolveGiveRecipientsAction]);

  const save = async (
    body: Parameters<typeof updateCharacterBotHolding>[2],
    fallback: string
  ): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await updateCharacterBotHolding(characterId, holding.id, body);
      await mutateAction();
      return true;
    } catch (saveError) {
      setError(getUserSafeErrorMessage(saveError, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveNickname = () => {
    const next = nickname.trim();
    const current = holding.customName ?? "";
    if (next === current) return;
    void save(
      { action: "setCustomName", customName: next.length > 0 ? next : null },
      "Failed to update nickname"
    );
  };

  const saveNotes = () => {
    if (locked) return;
    const next = notesRef.current.trim();
    const current = holding.notes ?? "";
    if (next === current) return;
    void save(
      { action: "setNotes", notes: next.length > 0 ? next : null },
      "Failed to update notes"
    );
  };

  const saveBonus = () => {
    const parsed = Number.parseInt(bonus, 10);
    if (!Number.isFinite(parsed)) {
      setBonus(String(holding.maxHpBonus));
      return;
    }
    if (parsed === holding.maxHpBonus) {
      setBonus(String(holding.maxHpBonus));
      return;
    }
    void save(
      { action: "setMaxHpBonus", maxHpBonus: parsed },
      "Failed to update max HP bonus"
    ).then((saved) => {
      setBonus(saved ? String(parsed) : String(holding.maxHpBonus));
    });
  };

  const canRoll = !readOnly && gameId != null && gameId.length > 0;
  const shownCondition = botCondition(
    holding.isBeyondRepair,
    readOnly ? holding.currentHp : hp.draft.displayedHp
  );
  const openInitiativeOrder = (initialGameId: string) => {
    setOrderGameId(initialGameId);
    setOrderOpen(true);
  };

  return (
    <>
      <ModalShell
        isOpen
        onClose={onCloseAction}
        title="Bot"
        titleId="bot-detail-modal-title"
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4 text-sm text-white">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-semibold text-white">
                  {holding.displayName}
                </h3>
                <span
                  className={`text-xs ${botConditionClassName(shownCondition, "dark")}`}
                >
                  {botConditionLabel(shownCondition)}
                </span>
              </div>
              {holding.customName && holding.bot?.name ? (
                <p className="mt-1 text-xs text-white/60">{holding.bot.name}</p>
              ) : null}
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
                    className="h-20 w-20 object-cover object-top"
                  />
                ) : imageUrl === undefined ? (
                  <ImageLoadingSkeleton variant="item" />
                ) : null}
              </div>
            ) : null}
          </div>

          {canRoll && gameId != null ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button
                type="button"
                variant="semanticWarningOutline"
                className="w-full"
                disabled={!holding.mayRoll}
                onClick={() => setInitiativeOpen(true)}
              >
                Roll initiative
              </Button>
              <Button
                type="button"
                variant="semanticSafeOutline"
                className="w-full"
                disabled={initiativeGamesLoading}
                title={initiativeGamesLoading ? "Loading games…" : undefined}
                onClick={() => openInitiativeOrder(gameId)}
              >
                Show Initiative Order
              </Button>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <CurrentHpAdjustRow
              currentHp={readOnly ? holding.currentHp : hp.draft.displayedHp}
              maxHp={
                readOnly ? holding.effectiveMaxHp : hp.draft.effectiveMaxHp
              }
              editable={!readOnly}
              disabled={locked || hpSave.saving}
              dirty={hp.draft.hpSaveWouldSend != null}
              onAdjust={hp.adjust}
              onCancel={hp.cancel}
              onSave={() => {
                void hpSave.save();
              }}
            />
            <div className="rounded-md border border-white/15 bg-white/5 px-3 py-2">
              <div className="text-[11px] uppercase tracking-wider text-white/60">
                Effective max HP
              </div>
              <div className="mt-1 text-sm text-white">
                {holding.effectiveMaxHp ?? "—"}
              </div>
            </div>
            <div className="rounded-md border border-white/15 bg-white/5 px-3 py-2">
              <div className="text-[11px] uppercase tracking-wider text-white/60">
                Speed
              </div>
              <div className="mt-1 text-sm">
                <BotSpeedReadout
                  speed={holding.speed}
                  effectiveSpeed={holding.effectiveSpeed}
                  strikethrough={holding.speedStrikethrough}
                  tone="dark"
                />
              </div>
            </div>
            <div className="rounded-md border border-white/15 bg-white/5 px-3 py-2">
              <div className="text-[11px] uppercase tracking-wider text-white/60">
                Carry
              </div>
              <div className="mt-1 text-sm text-white">
                {formatWeightKgForDisplay(holding.carriedWeightKg)} /{" "}
                {formatWeightKgForDisplay(
                  holding.effectiveMaxCarryWeight ?? holding.maxCarryWeight
                )}{" "}
                kg
              </div>
            </div>
            <div className="rounded-md border border-white/15 bg-white/5 px-3 py-2">
              <div className="text-[11px] uppercase tracking-wider text-white/60">
                Height
              </div>
              <div className="mt-1 text-sm text-white">
                {holding.heightMetres != null
                  ? `${formatWeightKgForDisplay(holding.heightMetres)} m`
                  : "—"}
              </div>
            </div>
            <div className="rounded-md border border-white/15 bg-white/5 px-3 py-2">
              <div className="text-[11px] uppercase tracking-wider text-white/60">
                Weight
              </div>
              <div className="mt-1 text-sm text-white">
                {holding.weight != null
                  ? `${formatWeightKgForDisplay(holding.weight)} kg`
                  : "—"}
              </div>
            </div>
          </div>

          <BotHoldingTracksSection
            holding={holding}
            locked={locked}
            canRoll={canRoll}
            onRollAttribute={setRollingAttribute}
            onSave={save}
          />

          <BotCombatSection
            holding={holding}
            inventory={inventory}
            canRoll={canRoll}
            onRoll={setRollingCombat}
          />

          <BotActionsSection
            holding={holding}
            canRoll={canRoll}
            characterId={characterId}
            gameId={gameId}
            rollPrivacy={rollPrivacy}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <FieldLabel id={`bot-nickname-${holding.id}`} label="Nickname" />
              <TextField
                id={`bot-nickname-${holding.id}`}
                variant="dark"
                value={nickname}
                disabled={locked}
                onChange={(event) => setNickname(event.target.value)}
                onBlur={saveNickname}
              />
            </div>
            <div>
              <FieldLabel
                id={`bot-max-hp-bonus-${holding.id}`}
                label="Max HP bonus"
                required
              />
              <NumberField
                id={`bot-max-hp-bonus-${holding.id}`}
                variant="dark"
                value={bonus}
                disabled={locked}
                onChange={setBonus}
                onBlur={saveBonus}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <FieldLabel
                id={`bot-notes-${holding.id}`}
                label="Holding notes"
              />
              <RichTextField
                id={`bot-notes-${holding.id}`}
                variant="dark"
                value={notes}
                disabled={locked}
                minHeightClass="min-h-24"
                onChange={(html) => {
                  notesRef.current = html;
                  setNotes(html);
                }}
                onBlur={() => {}}
              />
              <Button
                type="button"
                variant="modalPaleOutline"
                fullWidth={false}
                disabled={locked}
                onClick={saveNotes}
              >
                Save notes
              </Button>
            </div>
          </div>

          {holding.bot?.description ? (
            <RichBlock label="Description" text={holding.bot.description} />
          ) : null}
          {holding.bot?.usage ? (
            <RichBlock label="Usage" text={holding.bot.usage} />
          ) : null}
          {holding.bot?.notes ? (
            <RichBlock label="Template notes" text={holding.bot.notes} />
          ) : null}

          <BotPlacementSection
            characterId={characterId}
            holding={holding}
            inventory={inventory}
            readOnly={readOnly}
            onChanged={() => mutateAction()}
            onOpenItemDetail={readOnly ? undefined : setItemDetailId}
          />

          <section className="space-y-2 rounded-md border border-white/10 bg-white/5 p-3">
            <div className="font-medium text-white">Damage profile</div>
            <p className="text-xs text-white/60">
              The same profile on every bot. Rolls are unchanged.
            </p>
            <BotDamageProfile profile={holding.damageProfile} tone="dark" />
          </section>

          {!readOnly && resolveGiveRecipientsAction ? (
            <section className="space-y-2 rounded-md border border-white/10 bg-white/5 p-3">
              <div>
                <div className="font-medium text-white">Give bot</div>
                <p className="text-xs text-white/65">
                  Return installed, cargo, and carried items before giving this
                  bot to another character.
                </p>
              </div>
              <SelectDropdown
                id={`bot-give-recipient-${holding.id}`}
                label="Give to"
                showLabel={false}
                placeholder={
                  recipientsLoading
                    ? "Loading characters…"
                    : "Choose a character"
                }
                value={recipientId}
                options={recipients}
                disabled={
                  locked || recipientsLoading || recipients.length === 0
                }
                onChange={setRecipientId}
              />
              <Button
                type="button"
                variant="modalPaleOutline"
                fullWidth={false}
                disabled={locked || recipientId.length === 0}
                onClick={() => {
                  void giveBot();
                }}
              >
                Give bot
              </Button>
            </section>
          ) : null}

          {error ? (
            <p className="text-xs text-neblirDanger-300">{error}</p>
          ) : null}

          <div className="flex justify-end gap-2">
            {onEditUniqueAction ? (
              <Button
                type="button"
                variant="modalPaleOutline"
                fullWidth={false}
                disabled={locked}
                onClick={onEditUniqueAction}
              >
                Edit unique bot
              </Button>
            ) : null}
            {!readOnly ? (
              <Button
                type="button"
                variant="danger"
                fullWidth={false}
                disabled={locked}
                onClick={() => setRemoveOpen(true)}
              >
                Remove bot
              </Button>
            ) : null}
            <Button
              type="button"
              variant="modalPalePrimary"
              fullWidth={false}
              onClick={onCloseAction}
            >
              Close
            </Button>
          </div>
        </div>
        <DangerConfirmModal
          isOpen={removeOpen}
          variant="modalBackground"
          title="Remove bot"
          description="Return installed, cargo, and carried items to this character first. An empty holding can be removed."
          confirmLabel="Remove bot"
          isSubmitting={busy}
          errorMessage={removeOpen ? error : null}
          onCancel={() => {
            if (busy) return;
            setRemoveOpen(false);
          }}
          onConfirm={() => {
            void saveRemoval();
          }}
        />
      </ModalShell>
      {initiativeOpen && gameId != null && gameId.length > 0 ? (
        <BotInitiativeRollModal
          key={holding.id}
          holding={holding}
          characterId={characterId}
          gameId={gameId}
          rollPrivacy={rollPrivacy}
          onClose={() => setInitiativeOpen(false)}
          onRegistered={onInitiativeRegisteredAction}
          onShowInitiative={() => {
            setInitiativeOpen(false);
            openInitiativeOrder(gameId);
          }}
        />
      ) : null}
      {orderOpen ? (
        <InitiativeOrderModal
          isOpen
          zIndexClass="z-[80]"
          onClose={() => {
            setOrderOpen(false);
            setOrderGameId(null);
          }}
          gameDetails={initiativeGameDetails}
          initialGameId={orderGameId}
        />
      ) : null}
      {rollingAttribute != null && gameId != null && gameId.length > 0 ? (
        <BotAttributeRollModal
          key={`${holding.id}-${rollingAttribute}`}
          holding={holding}
          attribute={rollingAttribute}
          characterId={characterId}
          gameId={gameId}
          rollPrivacy={rollPrivacy}
          onClose={() => setRollingAttribute(null)}
        />
      ) : null}
      {rollingCombat != null && gameId != null && gameId.length > 0 ? (
        <BotCombatRollModal
          key={`${holding.id}-${rollingCombat}`}
          holding={holding}
          combat={rollingCombat}
          inventory={inventory}
          characterId={characterId}
          gameId={gameId}
          rollPrivacy={rollPrivacy}
          onClose={() => setRollingCombat(null)}
          onRolled={() => {
            void mutateAction();
          }}
        />
      ) : null}
      {!readOnly && itemDetailEntry ? (
        <ItemDetailModal
          key={`bot-item-detail-${itemDetailEntry.id}`}
          isOpen={Boolean(itemDetailEntry)}
          onClose={() => setItemDetailId(null)}
          entry={itemDetailEntry}
          characterId={characterId}
          gameId={gameId}
          mutate={mutateAction}
          stackSize={stackSizeForCopy(itemDetailEntry.id, inventory)}
          resolveGiveRecipients={resolveItemGiveRecipientsAction}
          rollPrivacy={rollPrivacy}
          onEditUniqueItem={
            itemDetailEntry.sourceType === "UNIQUE_ITEM" &&
            onEditUniqueItemAction
              ? () => {
                  onEditUniqueItemAction(itemDetailEntry.itemId);
                  setItemDetailId(null);
                }
              : undefined
          }
          botNamesById={{ [holding.id]: holding.displayName }}
        />
      ) : null}
    </>
  );

  async function giveBot() {
    if (recipientId.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await transferCharacterBotHolding(characterId, holding.id, recipientId);
      await mutateAction();
      onCloseAction();
    } catch (giveError) {
      setError(getUserSafeErrorMessage(giveError, "Failed to give bot"));
    } finally {
      setBusy(false);
    }
  }

  async function saveRemoval() {
    setBusy(true);
    setError(null);
    try {
      await removeCharacterBotHolding(characterId, holding.id);
      setRemoveOpen(false);
      await mutateAction();
      onCloseAction();
    } catch (removeError) {
      setError(getUserSafeErrorMessage(removeError, "Failed to remove bot"));
    } finally {
      setBusy(false);
    }
  }
}

function RichBlock({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wider text-white/60">
        {label}
      </div>
      <StoredRichTextHtml content={text} className="mt-1 text-white" />
    </div>
  );
}
