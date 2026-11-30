import type { ItemSourceType, Prisma } from "@prisma/client";
import type { SoldierFavouriteWeapon } from "@/app/lib/types/path";
import {
  readResolvedWeapon,
  soldierFavouriteWeaponRejection,
  type FavouriteWeaponSourceType,
} from "@/app/lib/soldierFavouriteWeapon";
import { getCustomItem } from "./customItem";
import { getItem } from "./item";
import { prisma } from "./client";
import { getResolvedUniqueItem } from "./uniqueItem";

type FavouriteWeaponDb = Prisma.TransactionClient | typeof prisma;

type CatalogueName = {
  id: string;
  name: string;
  type: string;
};

type UniqueWeaponRow = {
  id: string;
  ownerUserId: string;
  sourceType: ItemSourceType;
  itemId: string | null;
  nameOverride: string | null;
  itemType: string | null;
};

type CustomWeaponRow = {
  id: string;
  name: string;
  type: string;
  gameId: string;
};

type SoldierFavouriteWeaponChoice = {
  sourceType: FavouriteWeaponSourceType;
  id: string;
  name: string;
};

function displayName(
  nameOverride: string | null,
  templateName: string
): string {
  const override = nameOverride?.trim() ?? "";
  return override !== "" ? override : templateName;
}

export async function listSoldierFavouriteWeaponChoices(
  characterId: string
): Promise<SoldierFavouriteWeaponChoice[]> {
  const [ownerRows, gameRows] = await Promise.all([
    prisma.characterUser.findMany({
      where: { characterId },
      select: { userId: true },
    }),
    prisma.gameCharacter.findMany({
      where: { characterId },
      select: { gameId: true },
    }),
  ]);
  const ownerIds = ownerRows.map((row) => row.userId);
  const gameIds = gameRows.map((row) => row.gameId);
  const [items, customItems, uniqueItems] = await Promise.all([
    prisma.item.findMany({
      select: { id: true, name: true, type: true },
    }),
    prisma.customItem.findMany({
      select: { id: true, name: true, type: true, gameId: true },
    }),
    prisma.uniqueItem.findMany({
      where: { ownerUserId: { in: ownerIds } },
      select: {
        id: true,
        ownerUserId: true,
        sourceType: true,
        itemId: true,
        nameOverride: true,
        itemType: true,
      },
    }),
  ]);

  const itemsById = new Map<string, CatalogueName>(
    items.map((item) => [item.id, item])
  );
  const customById = new Map<string, CustomWeaponRow>(
    customItems.map((item) => [item.id, item])
  );

  const official = items.flatMap((item) => {
    if (
      soldierFavouriteWeaponRejection({
        sourceType: "GLOBAL_ITEM",
        itemType: item.type,
        characterOwnerIds: ownerIds,
        characterGameIds: gameIds,
      }) != null
    ) {
      return [];
    }
    return [
      {
        sourceType: "GLOBAL_ITEM" as const,
        id: item.id,
        name: item.name,
      },
    ];
  });

  const unique = uniqueItems.flatMap((item) => {
    const resolved = resolveUniqueWeapon(item, itemsById, customById);
    if (
      soldierFavouriteWeaponRejection({
        sourceType: "UNIQUE_ITEM",
        itemType: resolved?.itemType,
        ownerUserId: item.ownerUserId,
        characterOwnerIds: ownerIds,
        characterGameIds: gameIds,
      }) != null ||
      resolved == null
    ) {
      return [];
    }
    return [
      {
        sourceType: "UNIQUE_ITEM" as const,
        id: item.id,
        name: resolved.name,
      },
    ];
  });

  const custom = customItems.flatMap((item) => {
    if (
      soldierFavouriteWeaponRejection({
        sourceType: "CUSTOM_ITEM",
        itemType: item.type,
        gameId: item.gameId,
        characterOwnerIds: ownerIds,
        characterGameIds: gameIds,
      }) != null
    ) {
      return [];
    }
    return [
      {
        sourceType: "CUSTOM_ITEM" as const,
        id: item.id,
        name: item.name,
      },
    ];
  });

  return [...official, ...unique, ...custom];
}

function resolveUniqueWeapon(
  unique: UniqueWeaponRow,
  itemsById: Map<string, CatalogueName>,
  customById: Map<string, CustomWeaponRow>
): { name: string; itemType: string } | null {
  if (unique.sourceType === "STANDALONE" || unique.itemId == null) {
    if (unique.itemType !== "WEAPON") return null;
    const name = unique.nameOverride?.trim() ?? "";
    if (name === "") return null;
    return { name, itemType: "WEAPON" };
  }
  const template =
    unique.sourceType === "GLOBAL_ITEM"
      ? itemsById.get(unique.itemId)
      : unique.sourceType === "CUSTOM_ITEM"
        ? customById.get(unique.itemId)
        : undefined;
  if (!template) return null;
  return {
    name: displayName(unique.nameOverride, template.name),
    itemType: template.type,
  };
}

function weaponCard(
  sourceType: FavouriteWeaponSourceType,
  id: string,
  name: string,
  description: string | null | undefined,
  imageKey: string | null | undefined
): SoldierFavouriteWeapon {
  return {
    sourceType,
    id,
    name,
    description: description ?? "",
    imageKey: imageKey ?? null,
    type: "WEAPON",
  };
}

export async function presentStoredFavouriteWeapon(
  sourceType: ItemSourceType | null,
  recordId: string | null
): Promise<SoldierFavouriteWeapon | null> {
  if (recordId == null) return null;
  const source = sourceType ?? "GLOBAL_ITEM";
  if (source === "STANDALONE") return null;

  if (source === "GLOBAL_ITEM") {
    const item = await getItem(recordId);
    if (item?.type !== "WEAPON") return null;
    return weaponCard(
      "GLOBAL_ITEM",
      item.id,
      item.name,
      item.description,
      item.imageKey
    );
  }

  if (source === "UNIQUE_ITEM") {
    const unique = await getResolvedUniqueItem(recordId);
    const resolved = readResolvedWeapon(unique?.resolvedItem);
    if (resolved?.type !== "WEAPON") return null;
    return weaponCard(
      "UNIQUE_ITEM",
      recordId,
      resolved.name,
      resolved.description,
      resolved.imageKey
    );
  }

  const custom = await getCustomItem(recordId);
  if (custom?.type !== "WEAPON") return null;
  return weaponCard(
    "CUSTOM_ITEM",
    custom.id,
    custom.name,
    custom.description,
    custom.imageKey
  );
}

export async function clearFavouriteWeaponPointers(
  sourceType: FavouriteWeaponSourceType,
  recordIds: string[],
  db: FavouriteWeaponDb = prisma
) {
  if (recordIds.length === 0) return;
  return db.pathCharacter.updateMany({
    where: {
      favouriteWeaponItemId: { in: recordIds },
      ...(sourceType === "GLOBAL_ITEM"
        ? {
            OR: [
              { favouriteWeaponSourceType: "GLOBAL_ITEM" as const },
              { favouriteWeaponSourceType: null },
            ],
          }
        : { favouriteWeaponSourceType: sourceType }),
    },
    data: {
      favouriteWeaponItemId: null,
      favouriteWeaponSourceType: null,
    },
  });
}

export async function clearCustomFavouriteWeaponsForGame(
  gameId: string,
  characterIds: string[]
) {
  if (characterIds.length === 0) return;
  const customItems = await prisma.customItem.findMany({
    where: { gameId },
    select: { id: true },
  });
  const recordIds = customItems.map((item) => item.id);
  if (recordIds.length === 0) return;
  await prisma.pathCharacter.updateMany({
    where: {
      characterId: { in: characterIds },
      favouriteWeaponSourceType: "CUSTOM_ITEM",
      favouriteWeaponItemId: { in: recordIds },
    },
    data: {
      favouriteWeaponSourceType: null,
      favouriteWeaponItemId: null,
    },
  });
}
