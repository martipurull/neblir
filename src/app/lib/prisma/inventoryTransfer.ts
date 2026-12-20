import type { ItemSourceType, Prisma } from "@prisma/client";
import { carriedHoldingWrite } from "@/app/lib/constants/inventory";
import { copiesForCount } from "@/app/lib/itemHolding";
import { prisma } from "./client";
import {
  characterIsInGame,
  charactersShareAnyGame,
  viewerCanGiveItemToRecipient,
} from "./gameCharacter";

export async function validateInventoryTransferParties(
  fromCharacterId: string,
  toCharacterId: string,
  sourceType: ItemSourceType,
  itemId: string,
  viewerUserId?: string
): Promise<{ message: string; status: number } | null> {
  if (fromCharacterId === toCharacterId) {
    return {
      message: "Cannot give an item to the same character",
      status: 400,
    };
  }

  const recipientExists = await prisma.character.findUnique({
    where: { id: toCharacterId },
    select: { id: true },
  });
  if (!recipientExists) {
    return { message: "Recipient character not found", status: 404 };
  }

  if (sourceType === "CUSTOM_ITEM") {
    const custom = await prisma.customItem.findUnique({
      where: { id: itemId },
      select: { gameId: true },
    });
    if (!custom) {
      return { message: "Custom item not found", status: 404 };
    }
    const [fromIn, toIn] = await Promise.all([
      characterIsInGame(custom.gameId, fromCharacterId),
      characterIsInGame(custom.gameId, toCharacterId),
    ]);
    if (!fromIn || !toIn) {
      return {
        message:
          "That item can only be given to another character in the same custom-item game",
        status: 403,
      };
    }
    if (
      viewerUserId &&
      !(await viewerCanGiveItemToRecipient(
        viewerUserId,
        fromCharacterId,
        toCharacterId,
        { restrictGameId: custom.gameId }
      ))
    ) {
      return {
        message: "You cannot give items to that character",
        status: 403,
      };
    }
    return null;
  }

  if (sourceType === "UNIQUE_ITEM") {
    const unique = await prisma.uniqueItem.findUnique({
      where: { id: itemId },
      select: { gameId: true },
    });
    if (!unique) {
      return { message: "Unique item not found", status: 404 };
    }
    if (unique.gameId != null) {
      const [fromIn, toIn] = await Promise.all([
        characterIsInGame(unique.gameId, fromCharacterId),
        characterIsInGame(unique.gameId, toCharacterId),
      ]);
      if (!fromIn || !toIn) {
        return {
          message:
            "That item can only be given to another character registered for its game",
          status: 403,
        };
      }
      if (
        viewerUserId &&
        !(await viewerCanGiveItemToRecipient(
          viewerUserId,
          fromCharacterId,
          toCharacterId,
          { restrictGameId: unique.gameId }
        ))
      ) {
        return {
          message: "You cannot give items to that character",
          status: 403,
        };
      }
    } else {
      const share = await charactersShareAnyGame(
        fromCharacterId,
        toCharacterId
      );
      if (!share) {
        return {
          message:
            "Recipient must be in a game that this character is registered for",
          status: 403,
        };
      }
      if (
        viewerUserId &&
        !(await viewerCanGiveItemToRecipient(
          viewerUserId,
          fromCharacterId,
          toCharacterId
        ))
      ) {
        return {
          message: "You cannot give items to that character",
          status: 403,
        };
      }
    }
    return null;
  }

  const share = await charactersShareAnyGame(fromCharacterId, toCharacterId);
  if (!share) {
    return {
      message:
        "Recipient must be in a game that this character is registered for",
      status: 403,
    };
  }
  if (
    viewerUserId &&
    !(await viewerCanGiveItemToRecipient(
      viewerUserId,
      fromCharacterId,
      toCharacterId
    ))
  ) {
    return {
      message: "You cannot give items to that character",
      status: 403,
    };
  }
  return null;
}

async function transferWithinClient(
  db: Prisma.TransactionClient,
  args: {
    fromCharacterId: string;
    toCharacterId: string;
    itemCharacterId: string;
    count: number;
  }
): Promise<void> {
  const holdings = await db.itemCharacter.findMany({
    where: { characterId: args.fromCharacterId },
  });
  const copies = copiesForCount({
    openedId: args.itemCharacterId,
    holdings,
    count: args.count,
  });
  const ids = copies.map((copy) => copy.id);
  const linkWhere = { itemCharacterId: { in: ids } };
  await db.vehicleMountedItem.deleteMany({ where: linkWhere });
  await db.botInstalledItem.deleteMany({ where: linkWhere });
  await db.itemCharacter.updateMany({
    where: { id: { in: ids } },
    data: {
      characterId: args.toCharacterId,
      ...carriedHoldingWrite(),
      equipSlots: [],
      botEquipSlots: [],
      isEquipped: false,
    },
  });
}

export async function performInventoryItemTransfer(args: {
  fromCharacterId: string;
  toCharacterId: string;
  itemCharacterId: string;
  count: number;
}): Promise<void> {
  const entry = await prisma.itemCharacter.findFirst({
    where: {
      id: args.itemCharacterId,
      characterId: args.fromCharacterId,
    },
  });
  if (!entry) {
    throw new Error("ITEM_NOT_FOUND");
  }

  await prisma.$transaction(async (tx) => {
    await transferWithinClient(tx, args);
  });
}
