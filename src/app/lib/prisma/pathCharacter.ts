import type { Prisma } from "@prisma/client";
import { clearFavouriteWeaponPointers } from "./soldierFavouriteWeapon";
import { prisma } from "./client";

export async function getCharacterPaths(characterId: string) {
  return prisma.pathCharacter.findMany({
    where: { characterId },
    include: { path: true },
  });
}

export async function updatePathCharacter(
  id: string,
  data: Prisma.PathCharacterUpdateInput
) {
  return prisma.pathCharacter.update({ where: { id }, data });
}

export async function clearFavouriteWeaponPointersToItem(itemId: string) {
  return clearFavouriteWeaponPointers("GLOBAL_ITEM", [itemId]);
}

export async function clearFavouriteWeaponPointersToUniqueItem(
  uniqueItemId: string
) {
  return clearFavouriteWeaponPointers("UNIQUE_ITEM", [uniqueItemId]);
}

export async function clearFavouriteWeaponPointersToCustomItem(
  customItemId: string
) {
  return clearFavouriteWeaponPointers("CUSTOM_ITEM", [customItemId]);
}
