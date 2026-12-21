import { botItemLocation } from "@/app/lib/constants/inventory";
import type { BotPlace, BotPlacedItem } from "@/app/lib/types/bot";

type InventoryChargeSource = {
  id: string;
  currentUses?: number | null;
  item?: { maxUses?: number | null } | null;
};

export type BotPlacedStackMember = Omit<BotPlacedItem, "item"> & {
  id: string;
  itemLocation: string;
  currentUses: number | null;
  item:
    | (NonNullable<BotPlacedItem["item"]> & { maxUses: number | null })
    | null;
};

/** Placed rows on one bot place, shaped for Stack layout, charges, and pickers. */
export function botPlacedStackMembers(
  items: readonly BotPlacedItem[],
  place: BotPlace,
  botCharacterId: string,
  inventory: readonly InventoryChargeSource[] = []
): BotPlacedStackMember[] {
  const itemLocation = botItemLocation(place, botCharacterId);
  const byId = new Map(inventory.map((holding) => [holding.id, holding]));
  return items.map((item) => {
    const holding = byId.get(item.itemCharacterId);
    return {
      ...item,
      id: item.itemCharacterId,
      itemLocation,
      currentUses: holding?.currentUses ?? null,
      item: item.item
        ? { ...item.item, maxUses: holding?.item?.maxUses ?? null }
        : null,
    };
  });
}
