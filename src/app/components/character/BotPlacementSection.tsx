"use client";

import { BotInstalledList } from "@/app/components/character/botPlacementSection/BotInstalledList";
import { BotPlacePicker } from "@/app/components/character/botPlacementSection/BotPlacePicker";
import { BotPlacedStackList } from "@/app/components/character/botPlacementSection/BotPlacedStackList";
import { botPlacedStackMembers } from "@/app/components/character/botPlacementSection/botPlacedStackMembers";
import { formatWeightKgForDisplay } from "@/app/lib/carryWeightUtils";
import type { BotHolding } from "@/app/lib/types/bot";
import type { ItemCharacter } from "@/app/lib/types/character";
import { useInventoryStackOpenState } from "@/hooks/use-inventory-stack-open-state";
import {
  equipItemOnCharacterBot,
  placeItemOnCharacterBot,
  returnBotItemToCarried,
} from "@/lib/api/bots";
import { getUserSafeErrorMessage } from "@/lib/userSafeError";
import { useState } from "react";

type BotPlacementSectionProps = {
  characterId: string;
  holding: BotHolding;
  inventory: ItemCharacter[];
  readOnly?: boolean;
  onChanged: () => Promise<unknown>;
  onOpenItemDetail?: (itemCharacterId: string) => void;
};

function cargoSummary(holding: BotHolding): string {
  const cargo = formatWeightKgForDisplay(holding.cargoWeightKg);
  return holding.maxCargoWeightKg == null
    ? `${cargo} kg · no cap`
    : `${cargo} / ${formatWeightKgForDisplay(holding.maxCargoWeightKg)} kg`;
}

function carrySummary(holding: BotHolding): string {
  const carried = formatWeightKgForDisplay(holding.carriedWeightKg);
  const max = holding.effectiveMaxCarryWeight ?? holding.maxCarryWeight;
  return `${carried} / ${formatWeightKgForDisplay(max)} kg`;
}

export function BotPlacementSection({
  characterId,
  holding,
  inventory,
  readOnly = false,
  onChanged,
  onOpenItemDetail,
}: BotPlacementSectionProps) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { openByKey, setInventoryStackOpen } =
    useInventoryStackOpenState(characterId);

  const run = async (action: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await onChanged();
      return true;
    } catch (actionError) {
      setError(
        getUserSafeErrorMessage(actionError, "Could not update the bot")
      );
      return false;
    } finally {
      setBusy(false);
    }
  };

  const returnToCarried = (itemCharacterId: string, count: number) =>
    void run(() =>
      returnBotItemToCarried(characterId, holding.id, itemCharacterId, count)
    );

  const maxInstalledItems = holding.maxInstalledItems ?? null;
  const installRefused =
    maxInstalledItems != null && holding.installedCount >= maxInstalledItems;
  const stackListProps = {
    readOnly,
    busy,
    openByKey,
    onToggleStack: setInventoryStackOpen,
    onReturn: returnToCarried,
    onOpenItemDetail,
  };

  return (
    <section className="space-y-3 rounded-md border border-white/10 bg-white/5 p-3">
      <div>
        <div className="font-medium text-white">Placements</div>
        <p className="text-xs text-white/65">
          Installed hardware is not a load. Cargo counts toward cargo capacity.
          Carried items count toward this bot&apos;s carry, not the
          character&apos;s. Installing takes one copy.
        </p>
      </div>
      <BotInstalledList
        items={botPlacedStackMembers(
          holding.installedItems,
          "installed",
          holding.id,
          inventory
        )}
        installedCount={holding.installedCount}
        maxInstalledItems={maxInstalledItems}
        readOnly={readOnly}
        busy={busy}
        onReturn={returnToCarried}
        onOpenItemDetail={onOpenItemDetail}
      />
      <BotPlacedStackList
        title="Cargo"
        summary={cargoSummary(holding)}
        items={botPlacedStackMembers(
          holding.cargoItems,
          "cargo",
          holding.id,
          inventory
        )}
        panelIdPrefix={`bot-cargo-stack-${holding.id}`}
        {...stackListProps}
      />
      <BotPlacedStackList
        title="Carried"
        summary={carrySummary(holding)}
        items={botPlacedStackMembers(
          holding.carriedItems,
          "carried",
          holding.id,
          inventory
        )}
        panelIdPrefix={`bot-carried-stack-${holding.id}`}
        onEquip={(itemCharacterId, action, slot) =>
          void run(() =>
            equipItemOnCharacterBot(characterId, holding.id, {
              itemCharacterId,
              action,
              slot,
            })
          )
        }
        {...stackListProps}
      />
      {!readOnly ? (
        <BotPlacePicker
          botCharacterId={holding.id}
          inventory={inventory}
          installRefused={installRefused}
          busy={busy}
          onPlace={(itemCharacterId, place, count) =>
            run(() =>
              placeItemOnCharacterBot(characterId, holding.id, {
                itemCharacterId,
                place,
                count,
              })
            )
          }
        />
      ) : null}
      {error ? <p className="text-sm text-neblirDanger-400">{error}</p> : null}
    </section>
  );
}
