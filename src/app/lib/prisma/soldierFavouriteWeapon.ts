import type { ItemSourceType, Prisma } from "@prisma/client";
import type {
  FavouriteWeaponSourceType,
  SoldierFavouriteWeapon,
  SoldierFavouriteWeaponChoice,
} from "@/app/lib/types/path";
import {
  isFavouriteWeaponSourceType,
  officialFavouriteWeaponSourceMatch,
  readResolvedWeapon,
  soldierFavouriteWeaponRejection,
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

type LoadedFavouriteWeapon = {
  id: string;
  itemType: string | null;
  name: string;
  description: string;
  imageKey: string | null;
  ownerUserId: string | null;
  gameId: string | null;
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

  const official = items.flatMap((item) =>
    eligibleChoice("GLOBAL_ITEM", item.id, item.name, {
      sourceType: "GLOBAL_ITEM",
      itemType: item.type,
      characterOwnerIds: ownerIds,
      characterGameIds: gameIds,
    })
  );

  const unique = uniqueItems.flatMap((item) => {
    const resolved = resolveUniqueWeapon(item, itemsById, customById);
    if (resolved == null) return [];
    return eligibleChoice("UNIQUE_ITEM", item.id, resolved.name, {
      sourceType: "UNIQUE_ITEM",
      itemType: resolved.itemType,
      ownerUserId: item.ownerUserId,
      characterOwnerIds: ownerIds,
      characterGameIds: gameIds,
    });
  });

  const custom = customItems.flatMap((item) =>
    eligibleChoice("CUSTOM_ITEM", item.id, item.name, {
      sourceType: "CUSTOM_ITEM",
      itemType: item.type,
      gameId: item.gameId,
      characterOwnerIds: ownerIds,
      characterGameIds: gameIds,
    })
  );

  return [...official, ...unique, ...custom];
}

function eligibleChoice(
  sourceType: FavouriteWeaponSourceType,
  id: string,
  name: string,
  input: Parameters<typeof soldierFavouriteWeaponRejection>[0]
): SoldierFavouriteWeaponChoice[] {
  if (soldierFavouriteWeaponRejection(input) != null) return [];
  return [{ sourceType, id, name }];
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

export async function loadFavouriteWeaponRecord(
  sourceType: FavouriteWeaponSourceType,
  recordId: string
): Promise<LoadedFavouriteWeapon | null> {
  if (sourceType === "GLOBAL_ITEM") {
    const item = await getItem(recordId);
    if (!item) return null;
    return {
      id: item.id,
      itemType: item.type,
      name: item.name,
      description: item.description ?? "",
      imageKey: item.imageKey ?? null,
      ownerUserId: null,
      gameId: null,
    };
  }
  if (sourceType === "UNIQUE_ITEM") {
    const unique = await getResolvedUniqueItem(recordId);
    if (!unique) return null;
    const resolved = readResolvedWeapon(unique.resolvedItem);
    return {
      id: recordId,
      itemType: resolved?.type ?? null,
      name: resolved?.name ?? "",
      description: resolved?.description ?? "",
      imageKey: resolved?.imageKey ?? null,
      ownerUserId: unique.ownerUserId,
      gameId: null,
    };
  }
  const custom = await getCustomItem(recordId);
  if (!custom) return null;
  return {
    id: custom.id,
    itemType: custom.type,
    name: custom.name,
    description: custom.description ?? "",
    imageKey: custom.imageKey ?? null,
    ownerUserId: null,
    gameId: custom.gameId,
  };
}

export async function presentStoredFavouriteWeapon(
  sourceType: ItemSourceType | null,
  recordId: string | null
): Promise<SoldierFavouriteWeapon | null> {
  if (recordId == null) return null;
  const source = sourceType ?? "GLOBAL_ITEM";
  if (!isFavouriteWeaponSourceType(source)) return null;
  const loaded = await loadFavouriteWeaponRecord(source, recordId);
  if (loaded?.itemType !== "WEAPON") return null;
  return weaponCard(
    source,
    loaded.id,
    loaded.name,
    loaded.description,
    loaded.imageKey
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
        ? officialFavouriteWeaponSourceMatch()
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
