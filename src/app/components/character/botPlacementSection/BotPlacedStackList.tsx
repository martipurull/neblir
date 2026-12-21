"use client";

import { ModalInventoryStackList } from "@/app/components/character/ModalInventoryStackList";
import type { BotPlacedStackMember } from "@/app/components/character/botPlacementSection/botPlacedStackMembers";
import { Button } from "@/app/components/shared/Button";
import { formatWeightKgCell } from "@/app/lib/carryWeightUtils";
import { getInventoryEntryDisplayName } from "@/app/lib/constants/inventory";
import {
  copyChargeLabel,
  type InventoryStackOpenState,
} from "@/app/lib/itemHolding";
import type { BotEquip } from "@/app/lib/types/bot";

type BotEquipSlot = "HAND" | "BODY";

type BotEquipHandler = (
  itemCharacterId: string,
  action: BotEquip["action"],
  slot: BotEquipSlot
) => void;

type BotReturnHandler = (itemCharacterId: string, count: number) => void;

type RowActions = {
  readOnly: boolean;
  busy: boolean;
  onReturn: BotReturnHandler;
  onOpenItemDetail?: (itemCharacterId: string) => void;
  onEquip?: BotEquipHandler;
};

function SlotButton({
  item,
  slot,
  label,
  busy,
  onEquip,
}: {
  item: BotPlacedStackMember;
  slot: BotEquipSlot;
  label: string;
  busy: boolean;
  onEquip: BotEquipHandler;
}) {
  const types = item.item?.equipSlotTypes ?? [];
  const equipped = item.botEquipSlots.includes(slot);
  if (!equipped && types.length > 0 && !types.includes(slot)) return null;
  return (
    <Button
      type="button"
      variant="modalPaleOutline"
      fullWidth={false}
      disabled={busy}
      onClick={() =>
        onEquip(item.itemCharacterId, equipped ? "unequip" : "equip", slot)
      }
    >
      {equipped ? `Unequip ${label.toLowerCase()}` : label}
    </Button>
  );
}

export function BotPlacedCopyRow({
  item,
  stackCopy = false,
  readOnly,
  busy,
  onReturn,
  onOpenItemDetail,
  onEquip,
}: RowActions & { item: BotPlacedStackMember; stackCopy?: boolean }) {
  const chargeLabel = stackCopy ? copyChargeLabel(item) : null;
  const label = (
    <>
      <span className="text-sm text-white">
        {getInventoryEntryDisplayName(item)}
      </span>
      <span className="text-sm text-white/50">
        {" "}
        · {formatWeightKgCell(item.weightKg)}
        {chargeLabel ? ` · ${chargeLabel}` : null}
      </span>
    </>
  );

  return (
    <li
      className={`flex items-center justify-between gap-2 ${stackCopy ? "ml-10" : ""}`}
    >
      {!readOnly && onOpenItemDetail ? (
        <Button
          type="button"
          variant="modalListRowHit"
          fullWidth={false}
          disabled={busy}
          onClick={() => onOpenItemDetail(item.itemCharacterId)}
        >
          {label}
        </Button>
      ) : (
        <span className="min-w-0">{label}</span>
      )}
      {!readOnly ? (
        <div className="flex flex-wrap justify-end gap-2">
          {onEquip ? (
            <>
              <SlotButton
                item={item}
                slot="HAND"
                label="Hand"
                busy={busy}
                onEquip={onEquip}
              />
              <SlotButton
                item={item}
                slot="BODY"
                label="Body"
                busy={busy}
                onEquip={onEquip}
              />
            </>
          ) : null}
          <Button
            type="button"
            variant="modalPaleOutline"
            fullWidth={false}
            disabled={busy}
            onClick={() => onReturn(item.itemCharacterId, 1)}
          >
            Return
          </Button>
        </div>
      ) : null}
    </li>
  );
}

/** Bot cargo or bot-carried as Stacks. Return takes a count from an open Stack. */
export function BotPlacedStackList({
  title,
  summary,
  items,
  panelIdPrefix,
  openByKey,
  onToggleStack,
  ...actions
}: RowActions & {
  title: string;
  summary: string;
  items: BotPlacedStackMember[];
  panelIdPrefix: string;
  openByKey: InventoryStackOpenState;
  onToggleStack: (stackKey: string, open: boolean) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-sm text-white">
        <span>{title}</span>
        <span className="text-xs text-white/65">{summary}</span>
      </div>
      <ModalInventoryStackList
        holdings={items}
        openByKey={openByKey}
        onToggleStack={onToggleStack}
        panelIdPrefix={panelIdPrefix}
        empty={<p className="text-xs text-white/50">None</p>}
        stackAction={
          actions.readOnly
            ? null
            : {
                label: "Return",
                fieldSuffix: "return-count",
                busy: actions.busy,
                onAction: actions.onReturn,
              }
        }
        renderCopy={(item, stackCopy) => (
          <BotPlacedCopyRow
            key={item.itemCharacterId}
            item={item}
            stackCopy={stackCopy}
            {...actions}
          />
        )}
      />
    </div>
  );
}
