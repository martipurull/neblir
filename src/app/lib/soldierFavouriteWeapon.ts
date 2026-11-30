import {
  favouriteWeaponSourceTypeSchema,
  type FavouriteWeaponSourceType,
} from "@/app/lib/types/path";

export function isFavouriteWeaponSourceType(
  value: string
): value is FavouriteWeaponSourceType {
  return favouriteWeaponSourceTypeSchema.safeParse(value).success;
}

/** Legacy favourites stored an Official item id and left the source null. */
export function officialFavouriteWeaponSourceMatch() {
  return {
    OR: [
      { favouriteWeaponSourceType: "GLOBAL_ITEM" as const },
      { favouriteWeaponSourceType: null },
    ],
  };
}

const NOT_A_WEAPON = "Selected catalogue item is not a weapon";
const UNIQUE_OWNED_BY_SOMEONE_ELSE =
  "That unique weapon is owned by someone else";
const CUSTOM_FROM_UNLINKED_GAME =
  "That custom weapon is from a game this character is not linked to";

export function readResolvedWeapon(resolved: unknown): {
  type: string;
  name: string;
  description: string;
  imageKey: string | null;
} | null {
  if (typeof resolved !== "object" || resolved == null) return null;
  const record = resolved as Record<string, unknown>;
  if (typeof record.type !== "string") return null;
  const name = typeof record.name === "string" ? record.name : "";
  return {
    type: record.type,
    name,
    description:
      typeof record.description === "string" ? record.description : "",
    imageKey: typeof record.imageKey === "string" ? record.imageKey : null,
  };
}

export function soldierFavouriteWeaponRejection(input: {
  sourceType: FavouriteWeaponSourceType;
  itemType: string | null | undefined;
  ownerUserId?: string | null;
  gameId?: string | null;
  characterOwnerIds: readonly string[];
  characterGameIds: readonly string[];
}): string | null {
  if (input.itemType !== "WEAPON") {
    return NOT_A_WEAPON;
  }
  if (
    input.sourceType === "UNIQUE_ITEM" &&
    (input.ownerUserId == null ||
      !input.characterOwnerIds.includes(input.ownerUserId))
  ) {
    return UNIQUE_OWNED_BY_SOMEONE_ELSE;
  }
  if (
    input.sourceType === "CUSTOM_ITEM" &&
    (input.gameId == null || !input.characterGameIds.includes(input.gameId))
  ) {
    return CUSTOM_FROM_UNLINKED_GAME;
  }
  return null;
}
