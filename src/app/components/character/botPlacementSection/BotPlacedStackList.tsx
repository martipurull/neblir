"use client";

import { ItemDetailCopyCountField } from "@/app/components/character/itemDetailModal/ItemDetailCopyCountField";
import { Button } from "@/app/components/shared/Button";
import { formatWeightKgCell } from "@/app/lib/carryWeightUtils";
import { getInventoryEntryDisplayName } from "@/app/lib/constants/inventory";
import {
  copyCountForStack,
  projectInventoryStackRows,
  type InventoryLayoutRow,
  type InventoryStackOpenState,
} from "@/app/lib/itemHolding";
import type { BotEquip } from "@/app/lib/types/bot";
import { useState } from "react";
import type { BotPlacedStackMember } from "@/app/components/character/botPlacementSection/botPlacedStackMembers";

export type BotEquipSlot = "HAND" | "BODY";

export type BotEquipHandler = (
  itemCharacterId: string,
  action: BotEquip["action"],
  slot: BotEquipSlot
) => void;

type BotReturnHandler = (itemCharacterId: string, count: number) => void;

type BotPlacedStackRow = Extract<
  InventoryLayoutRow<BotPlacedStackMember>,
  { kind: "stack" }
>;

type RowActions = {
  readOnly: boolean;
  busy: boolean;
  onReturn: BotReturnHandler;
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
  onEquip,
}: RowActions & { item: BotPlacedStackMember; stackCopy?: boolean }) {
  return (
    <li
      className={`flex items-center justify-between gap-2 ${stackCopy ? "ml-10" : ""}`}
    >
      <span className="text-sm text-white">
        {getInventoryEntryDisplayName(item)}
        <span className="text-white/50">
          {" "}
          · {formatWeightKgCell(item.weightKg)}
        </span>
      </span>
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

function BotPlacedStack({
  row,
  panelId,
  onToggle,
  ...actions
}: RowActions & {
  row: BotPlacedStackRow;
  panelId: string;
  onToggle: () => void;
}) {
  const [countDraft, setCountDraft] = useState("1");
  const oldest = row.holdings[0];
  if (!oldest) return null;
  const name = getInventoryEntryDisplayName(oldest);

  return (
    <li className="list-none space-y-1">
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
            <span className="text-sm text-white">{name}</span>
            <span className="block text-xs text-white/60">
              Qty {row.holdingCount} · {formatWeightKgCell(row.totalWeightKg)}
            </span>
          </Button>
        </div>
        {!actions.readOnly ? (
          <Button
            type="button"
            variant="modalPaleOutline"
            fullWidth={false}
            disabled={actions.busy}
            onClick={() =>
              actions.onReturn(
                oldest.itemCharacterId,
                copyCountForStack(countDraft, row.holdingCount)
              )
            }
          >
            Return
          </Button>
        ) : null}
      </div>
      {!actions.readOnly ? (
        <ItemDetailCopyCountField
          id={`${panelId}-return-count`}
          stackSize={row.holdingCount}
          value={countDraft}
          onChange={setCountDraft}
          disabled={actions.busy}
        />
      ) : null}
      {row.open ? (
        <ul id={panelId} className="space-y-1">
          {row.holdings.map((item) => (
            <BotPlacedCopyRow
              key={item.itemCharacterId}
              item={item}
              stackCopy
              {...actions}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** Bot cargo or bot-carried as Stacks. Return takes a count from a Stack. */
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
  const rows = projectInventoryStackRows(items, { openByKey });
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-sm text-white">
        <span>{title}</span>
        <span className="text-xs text-white/65">{summary}</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-white/50">None</p>
      ) : (
        <ul className="space-y-1">
          {rows.map((row) =>
            row.kind === "holding" ? (
              <BotPlacedCopyRow
                key={row.holding.itemCharacterId}
                item={row.holding}
                {...actions}
              />
            ) : (
              <BotPlacedStack
                key={row.stackKey}
                row={row}
                panelId={`${panelIdPrefix}-${encodeURIComponent(row.stackKey)}`}
                onToggle={() => onToggleStack(row.stackKey, !row.open)}
                {...actions}
              />
            )
          )}
        </ul>
      )}
    </div>
  );
}
