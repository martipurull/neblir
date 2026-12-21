import { botItemLocation } from "@/app/lib/constants/inventory";
import type { BotPlace, BotPlacedItem } from "@/app/lib/types/bot";

export type BotPlacedStackMember = BotPlacedItem & {
  id: string;
  itemLocation: string;
};

/** Placed rows on one bot place, shaped for Stack layout and pickers. */
export function botPlacedStackMembers(
  items: readonly BotPlacedItem[],
  place: BotPlace,
  botCharacterId: string
): BotPlacedStackMember[] {
  const itemLocation = botItemLocation(place, botCharacterId);
  return items.map((item) => ({
    ...item,
    id: item.itemCharacterId,
    itemLocation,
  }));
}
