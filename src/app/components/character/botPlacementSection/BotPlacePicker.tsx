"use client";

import { ModalStackCountPicker } from "@/app/components/character/ModalStackCountPicker";
import { Button } from "@/app/components/shared/Button";
import { isItemCarried } from "@/app/lib/constants/inventory";
import type { BotPlace } from "@/app/lib/types/bot";
import type { ItemCharacter } from "@/app/lib/types/character";

/**
 * Carried inventory as one option per Stack, then How many for Cargo and
 * Carry. Install always takes one copy.
 */
export function BotPlacePicker({
  botCharacterId,
  inventory,
  installRefused,
  busy,
  onPlace,
}: {
  botCharacterId: string;
  inventory: ItemCharacter[];
  installRefused: boolean;
  busy: boolean;
  onPlace: (
    itemCharacterId: string,
    place: BotPlace,
    count: number
  ) => Promise<boolean>;
}) {
  const carried = inventory.filter((row) => isItemCarried(row));

  return (
    <div className="space-y-2">
      <ModalStackCountPicker
        id={`bot-place-item-${botCharacterId}`}
        countId={`bot-place-count-${botCharacterId}`}
        label="From carried inventory"
        emptyPlaceholder="Nothing carried to place"
        readyPlaceholder="Select an item to place"
        holdings={carried}
        busy={busy}
      >
        {({ selected, count, reset }) => {
          const place = async (placeName: BotPlace) => {
            if (!selected) return;
            const placed = await onPlace(
              selected.id,
              placeName,
              placeName === "installed" ? 1 : count
            );
            if (placed) reset();
          };
          return (
            <div className="flex flex-wrap gap-2">
              {selected?.item?.botInstallable === true ? (
                <Button
                  type="button"
                  variant="modalPaleOutline"
                  fullWidth={false}
                  disabled={busy || installRefused}
                  onClick={() => void place("installed")}
                >
                  Install
                </Button>
              ) : null}
              <Button
                type="button"
                variant="modalPaleOutline"
                fullWidth={false}
                disabled={busy || !selected}
                onClick={() => void place("cargo")}
              >
                Cargo
              </Button>
              <Button
                type="button"
                variant="modalPaleOutline"
                fullWidth={false}
                disabled={busy || !selected}
                onClick={() => void place("carried")}
              >
                Carry
              </Button>
            </div>
          );
        }}
      </ModalStackCountPicker>
    </div>
  );
}
