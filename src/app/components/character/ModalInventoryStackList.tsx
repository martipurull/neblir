"use client";

import { ModalStackCountAction } from "@/app/components/character/ModalStackCountAction";
import { StackToggle } from "@/app/components/shared/StackToggle";
import { formatWeightKgCell } from "@/app/lib/carryWeightUtils";
import { getInventoryEntryDisplayName } from "@/app/lib/constants/inventory";
import {
  projectInventoryStackRows,
  type InventoryStackOpenState,
  type ItemHoldingLayoutMember,
} from "@/app/lib/itemHolding";
import type { ReactNode } from "react";

/**
 * Holdings in one modal section as Stacks. An open Stack can take a count
 * action on its oldest copy, then lists each copy.
 */
export function ModalInventoryStackList<T extends ItemHoldingLayoutMember>({
  holdings,
  openByKey,
  onToggleStack,
  panelIdPrefix,
  empty,
  framed = false,
  renderCopy,
  stackAction = null,
}: {
  holdings: readonly T[];
  openByKey: InventoryStackOpenState;
  onToggleStack: (stackKey: string, open: boolean) => void;
  panelIdPrefix: string;
  empty: ReactNode;
  framed?: boolean;
  renderCopy: (holding: T, stackCopy: boolean) => ReactNode;
  stackAction?: {
    label: string;
    fieldSuffix: string;
    busy: boolean;
    onAction: (itemCharacterId: string, count: number) => void;
  } | null;
}) {
  const rows = projectInventoryStackRows(holdings, { openByKey });
  if (rows.length === 0) return empty;

  const stackGap = framed ? "space-y-2" : "space-y-1";

  return (
    <ul className={stackGap}>
      {rows.map((row) => {
        if (row.kind === "holding") {
          return renderCopy(row.holding, false);
        }
        const oldest = row.holdings[0];
        if (!oldest) return null;
        const name = getInventoryEntryDisplayName(oldest);
        const panelId = `${panelIdPrefix}-${encodeURIComponent(row.stackKey)}`;
        return (
          <li key={row.stackKey} className={`list-none ${stackGap}`}>
            <div
              className={
                framed
                  ? "space-y-3 rounded-md border border-white/10 bg-black/20 px-3 py-2"
                  : undefined
              }
            >
              <div className="flex min-w-0 items-center gap-2">
                <StackToggle
                  name={name}
                  count={row.holdingCount}
                  open={row.open}
                  panelId={panelId}
                  onToggle={() => onToggleStack(row.stackKey, !row.open)}
                  surface="modal"
                >
                  <span
                    className={
                      framed ? "font-medium text-white" : "text-sm text-white"
                    }
                  >
                    {name}
                  </span>
                  <span className="block text-xs text-white/60">
                    Qty {row.holdingCount} ·{" "}
                    {formatWeightKgCell(row.totalWeightKg)}
                  </span>
                </StackToggle>
              </div>
              {row.open && stackAction ? (
                <ModalStackCountAction
                  oldestId={oldest.id}
                  stackSize={row.holdingCount}
                  fieldId={`${panelId}-${stackAction.fieldSuffix}`}
                  actionLabel={stackAction.label}
                  busy={stackAction.busy}
                  onAction={stackAction.onAction}
                />
              ) : null}
            </div>
            {row.open ? (
              <ul id={panelId} className={stackGap}>
                {row.holdings.map((holding) => renderCopy(holding, true))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
