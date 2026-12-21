"use client";

import { BotPlacedCopyRow } from "@/app/components/character/botPlacementSection/BotPlacedStackList";
import type { BotPlacedStackMember } from "@/app/components/character/botPlacementSection/botPlacedStackMembers";

/** Installed copies, one row each, against the install cap. */
export function BotInstalledList({
  items,
  installedCount,
  maxInstalledItems,
  readOnly,
  busy,
  onReturn,
  onOpenItemDetail,
}: {
  items: BotPlacedStackMember[];
  installedCount: number;
  maxInstalledItems: number | null | undefined;
  readOnly: boolean;
  busy: boolean;
  onReturn: (itemCharacterId: string, count: number) => void;
  onOpenItemDetail?: (itemCharacterId: string) => void;
}) {
  const overCap =
    maxInstalledItems != null && installedCount > maxInstalledItems;
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-sm text-white">
        <span>Installed</span>
        <span
          className={`text-xs tabular-nums ${overCap ? "font-semibold text-neblirWarning-200" : "text-white/65"}`}
        >
          {maxInstalledItems == null
            ? `Installed ${installedCount} · no cap`
            : `Installed ${installedCount} / ${maxInstalledItems}`}
        </span>
      </div>
      {overCap ? (
        <p className="text-xs text-neblirWarning-200">
          This bot is over its install cap. Return items before installing
          another.
        </p>
      ) : null}
      {items.length === 0 ? (
        <p className="text-xs text-white/50">None</p>
      ) : (
        <ul className="space-y-1">
          {items.map((item) => (
            <BotPlacedCopyRow
              key={item.itemCharacterId}
              item={item}
              readOnly={readOnly}
              busy={busy}
              onReturn={onReturn}
              onOpenItemDetail={onOpenItemDetail}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
