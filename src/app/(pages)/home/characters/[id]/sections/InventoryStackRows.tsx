"use client";

import { Button } from "@/app/components/shared/Button";
import { formatWeightKgForDisplay } from "@/app/lib/carryWeightUtils";
import type { InventoryLayoutRow } from "@/app/lib/itemHolding";
import type { ItemCharacter } from "@/app/lib/types/character";
import {
  InventoryHoldingRow,
  type CarriedHoldingRow,
  type HoldingRowShared,
} from "./InventoryHoldingRow";

const CARRIED_GRID = "grid grid-cols-[minmax(0,1fr)_2.5rem_3rem_4.5rem] gap-3";
const STORED_GRID =
  "grid grid-cols-[minmax(0,1fr)_2.5rem_3rem_minmax(5.5rem,11rem)] gap-3";

type InventoryStackRowsProps = {
  characterId: string;
  rows: InventoryLayoutRow<ItemCharacter>[];
  locationLabel?: string | null;
  onToggleStack: (stackKey: string, open: boolean) => void;
} & (
  | { variant: "carried"; row: CarriedHoldingRow }
  | { variant: "stored"; row: HoldingRowShared }
);

function stackDisplayName(holding: ItemCharacter): string {
  return holding.customName ?? holding.item?.name ?? "Unknown item";
}

function HoldingLayoutRow({
  holding,
  locationLabel,
  stackCopy,
  props,
}: {
  holding: ItemCharacter;
  locationLabel?: string | null;
  stackCopy?: boolean;
  props: InventoryStackRowsProps;
}) {
  if (props.variant === "carried") {
    return (
      <InventoryHoldingRow
        holding={holding}
        locationLabel={locationLabel}
        stackCopy={stackCopy}
        variant="carried"
        row={props.row}
      />
    );
  }
  return (
    <InventoryHoldingRow
      holding={holding}
      locationLabel={locationLabel}
      stackCopy={stackCopy}
      variant="stored"
      row={props.row}
    />
  );
}

export function InventoryStackRows(props: InventoryStackRowsProps) {
  const gridClass = props.variant === "stored" ? STORED_GRID : CARRIED_GRID;

  return (
    <>
      {props.rows.map((layoutRow) => {
        if (layoutRow.kind === "holding") {
          return (
            <HoldingLayoutRow
              key={layoutRow.holding.id}
              holding={layoutRow.holding}
              locationLabel={props.locationLabel}
              props={props}
            />
          );
        }

        const first = layoutRow.holdings[0];
        if (!first) return null;
        const name = stackDisplayName(first);
        const panelId = `inventory-stack-${props.characterId}-${encodeURIComponent(layoutRow.stackKey)}`;
        const toggle = () =>
          props.onToggleStack(layoutRow.stackKey, !layoutRow.open);

        return (
          <li key={layoutRow.stackKey} className="list-none">
            <div className={`${gridClass} items-start py-2.5`}>
              <div className="flex min-w-0 items-start gap-2">
                <Button
                  type="button"
                  variant="lightChevronExpand"
                  fullWidth={false}
                  aria-expanded={layoutRow.open}
                  aria-controls={panelId}
                  aria-label={
                    layoutRow.open
                      ? `Collapse ${name}`
                      : `Expand ${name}, ${layoutRow.holdingCount}`
                  }
                  onClick={toggle}
                >
                  <span aria-hidden="true">{layoutRow.open ? "▾" : "▸"}</span>
                </Button>
                <Button
                  type="button"
                  variant="lightRowHit"
                  fullWidth={false}
                  className="min-w-0"
                  onClick={toggle}
                >
                  <span className="break-words text-sm text-black">{name}</span>
                </Button>
              </div>
              <span className="text-right text-sm tabular-nums text-black">
                {layoutRow.holdingCount}
              </span>
              <span className="text-right text-sm tabular-nums text-black">
                {layoutRow.totalWeightKg > 0
                  ? `${formatWeightKgForDisplay(layoutRow.totalWeightKg)} kg`
                  : "—"}
              </span>
              {props.variant === "stored" ? (
                <span className="min-w-0 truncate text-right text-sm text-black">
                  {props.locationLabel ?? first.itemLocation ?? "—"}
                </span>
              ) : (
                <span className="text-right text-xs text-black/50">—</span>
              )}
            </div>
            {layoutRow.open ? (
              <ul id={panelId} className="divide-y divide-black">
                {layoutRow.holdings.map((holding) => (
                  <HoldingLayoutRow
                    key={holding.id}
                    holding={holding}
                    locationLabel={props.locationLabel}
                    stackCopy
                    props={props}
                  />
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </>
  );
}
