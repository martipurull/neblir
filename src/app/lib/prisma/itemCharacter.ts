import {
  Prisma,
  type CustomItem,
  type Item,
  type ItemCharacter,
  type ItemSourceType,
  type UniqueItem,
} from "@prisma/client";
import type { UniqueItemCreate } from "@/app/lib/types/item";
import {
  carriedHoldingWrite,
  MAX_ITEM_HOLDING_COUNT,
} from "@/app/lib/constants/inventory";
import { readBotActionList } from "@/app/lib/botActions";
import type { BotAction } from "@/app/lib/types/botAction";
import {
  mapPrismaCustomItemToApi,
  mapPrismaItemToApi,
} from "@/app/lib/itemModifierPrisma";
import { prisma } from "./client";
import {
  applyUniqueItemOverrides,
  buildStandaloneResolvedItem,
} from "./uniqueItem";

export class AddItemCopiesError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 409
  ) {
    super(message);
    this.name = "AddItemCopiesError";
  }
}

const UNIQUE_ITEM_CLAIM_ATTEMPTS = 3;

/** Jittered, so requests that conflicted do not retry in lockstep. */
function waitBeforeClaimRetry(attempt: number): Promise<void> {
  const ms = attempt * 50 + Math.random() * 50;
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isWriteConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2034"
  );
}

/**
 * Creates the one holding of a unique item unless it already has one. The
 * check and the write share a transaction; a request that loses a race is
 * retried and then sees the winner's holding.
 */
async function claimUniqueItemCopy(copy: Prisma.ItemCharacterCreateManyInput) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        // MongoDB lets two transactions insert different rows; writing the
        // shared unique item row makes concurrent claims conflict instead.
        await tx.uniqueItem.update({
          where: { id: copy.itemId },
          data: { holdingClaimedAt: new Date() },
        });
        const held = await tx.itemCharacter.findFirst({
          where: { sourceType: "UNIQUE_ITEM", itemId: copy.itemId },
        });
        if (held) {
          throw new AddItemCopiesError(
            "That unique item is already in an inventory.",
            409
          );
        }
        return tx.itemCharacter.createMany({ data: [copy] });
      });
    } catch (error) {
      if (!isWriteConflict(error)) throw error;
      if (attempt >= UNIQUE_ITEM_CLAIM_ATTEMPTS) {
        throw new AddItemCopiesError(
          "Someone else is adding that unique item right now. Try again.",
          409
        );
      }
      await waitBeforeClaimRetry(attempt);
    }
  }
}

/**
 * Creates `count` fresh copies on the character: carried, Functional, full
 * charges, no nickname. Holdings the character already has stay as they are.
 * A unique item gets one copy, and only when it has no holding yet.
 */
export async function addItemCopies(
  characterId: string,
  sourceType: ItemSourceType,
  itemId: string,
  options?: {
    count?: number;
    initialCurrentUsesMax?: number | null;
  }
) {
  const count = options?.count ?? 1;
  if (!Number.isInteger(count) || count < 1 || count > MAX_ITEM_HOLDING_COUNT) {
    throw new AddItemCopiesError(
      `Quantity must be from 1 to ${MAX_ITEM_HOLDING_COUNT}.`,
      400
    );
  }
  if (sourceType === "UNIQUE_ITEM" && count > 1) {
    throw new AddItemCopiesError("A unique item can only be added once.", 400);
  }
  const maxUses =
    options?.initialCurrentUsesMax !== undefined
      ? options.initialCurrentUsesMax
      : await getMaxUsesForItem(sourceType, itemId);
  const copy = freshItemCopy(characterId, sourceType, itemId, maxUses);
  if (sourceType === "UNIQUE_ITEM") return claimUniqueItemCopy(copy);
  return prisma.itemCharacter.createMany({
    data: Array.from({ length: count }, () => copy),
  });
}

/** A new copy: carried, Functional, full charges, no nickname, unequipped. */
function freshItemCopy(
  characterId: string,
  sourceType: ItemSourceType,
  itemId: string,
  maxUses: number | null
) {
  return {
    characterId,
    sourceType,
    itemId,
    quantity: 1,
    currentUses: maxUses ?? 0,
    isEquipped: false,
    equipSlots: [],
    botEquipSlots: [],
    customName: null,
    status: "FUNCTIONAL",
    ...carriedHoldingWrite(),
  } satisfies Prisma.ItemCharacterCreateManyInput;
}

/**
 * Creates a unique item and its one holding on the character together:
 * both are written, or neither is.
 */
export async function createUniqueItemHeldBy(
  characterId: string,
  data: Prisma.UniqueItemUncheckedCreateInput,
  maxUses: number | null
) {
  return prisma.$transaction(async (tx) => {
    const uniqueItem = await tx.uniqueItem.create({
      data: { ...data, holdingClaimedAt: new Date() },
    });
    await tx.itemCharacter.create({
      data: freshItemCopy(characterId, "UNIQUE_ITEM", uniqueItem.id, maxUses),
    });
    return uniqueItem;
  });
}

/**
 * Effective maxUses for a unique item the same way as {@link getMaxUsesForItem}
 * for a persisted UNIQUE_ITEM, but using the create payload so inventory can be
 * seeded without relying on an immediate re-read of the new UniqueItem row.
 */
export async function getEffectiveMaxUsesForUniqueCreate(
  parsed: UniqueItemCreate
): Promise<number | null> {
  const override = parsed.maxUsesOverride ?? parsed.maxUses ?? null;
  if (override != null) return override;
  if (parsed.sourceType === "STANDALONE") return null;
  return getMaxUsesForItem(parsed.sourceType, parsed.itemId);
}

/** Resolve effective maxUses for an item (template or unique override). */
export async function getMaxUsesForItem(
  sourceType: ItemSourceType,
  itemId: string
): Promise<number | null> {
  switch (sourceType) {
    case "GLOBAL_ITEM": {
      const item = await prisma.item.findUnique({
        where: { id: itemId },
        select: { maxUses: true },
      });
      return item?.maxUses ?? null;
    }
    case "CUSTOM_ITEM": {
      const item = await prisma.customItem.findUnique({
        where: { id: itemId },
        select: { maxUses: true },
      });
      return item?.maxUses ?? null;
    }
    case "UNIQUE_ITEM": {
      const uniqueItem = await prisma.uniqueItem.findUnique({
        where: { id: itemId },
        select: { maxUsesOverride: true, itemId: true, sourceType: true },
      });
      if (!uniqueItem) return null;
      if (uniqueItem.maxUsesOverride != null) return uniqueItem.maxUsesOverride;
      if (uniqueItem.sourceType === "STANDALONE" || uniqueItem.itemId == null) {
        return null;
      }
      const template =
        uniqueItem.sourceType === "GLOBAL_ITEM"
          ? await prisma.item.findUnique({
              where: { id: uniqueItem.itemId },
              select: { maxUses: true },
            })
          : await prisma.customItem.findUnique({
              where: { id: uniqueItem.itemId },
              select: { maxUses: true },
            });
      return template?.maxUses ?? null;
    }
    default:
      return null;
  }
}

function holdingItemKey(sourceType: ItemSourceType, itemId: string) {
  return `${sourceType}:${itemId}`;
}

function distinctIds(ids: string[]) {
  return [...new Set(ids)];
}

function resolveUniqueHoldingItem(
  uniqueItem: UniqueItem,
  officialById: Map<string, Item>,
  customById: Map<string, CustomItem>
) {
  if (uniqueItem.sourceType === "STANDALONE" || uniqueItem.itemId == null) {
    return buildStandaloneResolvedItem(uniqueItem);
  }

  const template =
    uniqueItem.sourceType === "GLOBAL_ITEM"
      ? officialById.get(uniqueItem.itemId)
      : customById.get(uniqueItem.itemId);

  if (!template) {
    return buildStandaloneResolvedItem(uniqueItem);
  }

  const templateApi =
    "gameId" in template
      ? mapPrismaCustomItemToApi(template)
      : mapPrismaItemToApi(template);

  return applyUniqueItemOverrides(uniqueItem, templateApi);
}

async function loadResolvedItems(
  holdings: Array<{ sourceType: ItemSourceType; itemId: string }>
) {
  const officialIds = distinctIds(
    holdings
      .filter((holding) => holding.sourceType === "GLOBAL_ITEM")
      .map((holding) => holding.itemId)
  );
  const customIds = distinctIds(
    holdings
      .filter((holding) => holding.sourceType === "CUSTOM_ITEM")
      .map((holding) => holding.itemId)
  );
  const uniqueIds = distinctIds(
    holdings
      .filter((holding) => holding.sourceType === "UNIQUE_ITEM")
      .map((holding) => holding.itemId)
  );

  const uniqueRows =
    uniqueIds.length > 0
      ? await prisma.uniqueItem.findMany({
          where: { id: { in: uniqueIds } },
        })
      : [];

  const officialTemplateIds = uniqueRows
    .filter(
      (uniqueItem) =>
        uniqueItem.sourceType === "GLOBAL_ITEM" && uniqueItem.itemId != null
    )
    .map((uniqueItem) => uniqueItem.itemId as string);
  const customTemplateIds = uniqueRows
    .filter(
      (uniqueItem) =>
        uniqueItem.sourceType === "CUSTOM_ITEM" && uniqueItem.itemId != null
    )
    .map((uniqueItem) => uniqueItem.itemId as string);

  const officialLookupIds = distinctIds([
    ...officialIds,
    ...officialTemplateIds,
  ]);
  const customLookupIds = distinctIds([...customIds, ...customTemplateIds]);

  const [officialRows, customRows] = await Promise.all([
    officialLookupIds.length > 0
      ? prisma.item.findMany({ where: { id: { in: officialLookupIds } } })
      : Promise.resolve([]),
    customLookupIds.length > 0
      ? prisma.customItem.findMany({
          where: { id: { in: customLookupIds } },
        })
      : Promise.resolve([]),
  ]);

  const officialById = new Map(officialRows.map((row) => [row.id, row]));
  const customById = new Map(customRows.map((row) => [row.id, row]));
  const uniqueById = new Map(uniqueRows.map((row) => [row.id, row]));

  const resolved = new Map<
    string,
    | ReturnType<typeof mapPrismaItemToApi>
    | ReturnType<typeof mapPrismaCustomItemToApi>
    | ReturnType<typeof buildStandaloneResolvedItem>
    | ReturnType<typeof applyUniqueItemOverrides>
    | null
  >();

  for (const holding of holdings) {
    const key = holdingItemKey(holding.sourceType, holding.itemId);
    if (resolved.has(key)) continue;
    switch (holding.sourceType) {
      case "GLOBAL_ITEM": {
        const row = officialById.get(holding.itemId);
        resolved.set(key, row ? mapPrismaItemToApi(row) : null);
        break;
      }
      case "CUSTOM_ITEM": {
        const row = customById.get(holding.itemId);
        resolved.set(key, row ? mapPrismaCustomItemToApi(row) : null);
        break;
      }
      case "UNIQUE_ITEM": {
        const uniqueItem = uniqueById.get(holding.itemId);
        resolved.set(
          key,
          uniqueItem
            ? resolveUniqueHoldingItem(uniqueItem, officialById, customById)
            : null
        );
        break;
      }
      default:
        resolved.set(key, null);
    }
  }

  return resolved;
}

async function resolveItem(sourceType: ItemSourceType, itemId: string) {
  const resolved = await loadResolvedItems([{ sourceType, itemId }]);
  return resolved.get(holdingItemKey(sourceType, itemId)) ?? null;
}

export async function resolvedItemBotActions(
  sourceType: ItemSourceType,
  itemId: string
): Promise<{ name: string; botActions: BotAction[] } | null> {
  const item = await resolveItem(sourceType, itemId);
  if (item == null || typeof item !== "object") return null;
  const record = item as { name?: unknown; botActions?: unknown };
  return {
    name: typeof record.name === "string" ? record.name : "Item",
    botActions: readBotActionList(record.botActions),
  };
}

export async function getCharacterInventory(characterId: string) {
  const records = await prisma.itemCharacter.findMany({
    where: { characterId },
  });
  return hydrateItemCharacters(records);
}

export async function hydrateItemCharacters(records: ItemCharacter[]) {
  if (records.length === 0) return [];
  const resolved = await loadResolvedItems(records);
  return records.map((record) => ({
    ...record,
    item:
      resolved.get(holdingItemKey(record.sourceType, record.itemId)) ?? null,
  }));
}

export type HydratedItemCharacter = Awaited<
  ReturnType<typeof hydrateItemCharacters>
>[number];

export async function updateItemCharacter(
  id: string,
  data: Prisma.ItemCharacterUpdateInput
) {
  return prisma.itemCharacter.update({ where: { id }, data });
}

export async function deleteItemCharacters(ids: readonly string[]) {
  const where = { itemCharacterId: { in: [...ids] } };
  return prisma.$transaction(async (tx) => {
    // Mount links have no FK cascade from ItemCharacter; clear before delete.
    await tx.vehicleMountedItem.deleteMany({ where });
    await tx.botInstalledItem.deleteMany({ where });
    return tx.itemCharacter.deleteMany({ where: { id: { in: [...ids] } } });
  });
}
