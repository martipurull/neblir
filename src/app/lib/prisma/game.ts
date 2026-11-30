import { loadBotInitiativePortraits } from "@/app/lib/botInitiativePortraits";
import type { Prisma } from "@prisma/client";
import { prisma } from "./client";
import { clearFavouriteWeaponPointers } from "./soldierFavouriteWeapon";

export function createGame(data: Prisma.GameCreateInput) {
  return prisma.game.create({ data });
}

export function getGame(id: string) {
  return prisma.game.findUnique({ where: { id } });
}

export async function getGameWithDetails(id: string) {
  const game = await prisma.game.findUnique({
    where: { id },
    include: {
      users: {
        include: {
          user: {
            select: { id: true, name: true },
          },
        },
      },
      characters: {
        include: {
          playGrantUser: {
            select: { id: true, name: true },
          },
          character: {
            select: {
              id: true,
              generalInformation: true,
              combatInformation: true,
              health: true,
              users: { select: { userId: true } },
            },
          },
        },
      },
      customItems: {
        select: {
          id: true,
          name: true,
          type: true,
          description: true,
          imageKey: true,
        },
        orderBy: { name: "asc" },
      },
      customEnemies: {
        select: {
          id: true,
          name: true,
          initiativeModifier: true,
          numberOfReactions: true,
          imageKey: true,
          health: true,
          speed: true,
        },
        orderBy: { name: "asc" },
      },
      enemyInstances: {
        select: {
          id: true,
          sourceCustomEnemyId: true,
          sourceOfficialEnemyId: true,
          name: true,
          instanceNumber: true,
          sourceName: true,
          renamed: true,
          numberVisible: true,
          isPublic: true,
          imageKey: true,
          maxHealth: true,
          currentHealth: true,
          speed: true,
          initiativeModifier: true,
          reactionsPerRound: true,
          reactionsRemaining: true,
          status: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
      discordIntegration: true,
    },
  });
  if (!game) return null;
  const botInitiativePortraits = await loadBotInitiativePortraits(
    game.characters.map((row) => row.character.id)
  );
  return { ...game, botInitiativePortraits };
}

export function getUserGames(userId: string) {
  return prisma.game.findMany({
    where: { users: { some: { userId: userId } } },
    include: {
      users: {
        include: {
          user: {
            select: { id: true, name: true },
          },
        },
      },
    },
    orderBy: { name: "asc" },
  });
}

export function updateGame(id: string, data: Prisma.GameUpdateInput) {
  return prisma.game.update({ where: { id }, data });
}

export async function deleteGame(id: string) {
  const [customItems, uniqueItems] = await Promise.all([
    prisma.customItem.findMany({
      where: { gameId: id },
      select: { id: true },
    }),
    prisma.uniqueItem.findMany({
      where: { gameId: id },
      select: { id: true },
    }),
  ]);
  await clearFavouriteWeaponPointers(
    "CUSTOM_ITEM",
    customItems.map((item) => item.id)
  );
  await clearFavouriteWeaponPointers(
    "UNIQUE_ITEM",
    uniqueItems.map((item) => item.id)
  );
  return prisma.$transaction([
    prisma.gameInvite.deleteMany({ where: { gameId: id } }),
    prisma.gameUser.deleteMany({ where: { gameId: id } }),
    prisma.gameCharacter.deleteMany({ where: { gameId: id } }),
    prisma.customItem.deleteMany({ where: { gameId: id } }),
    prisma.customEnemy.deleteMany({ where: { gameId: id } }),
    prisma.enemyInstance.deleteMany({ where: { gameId: id } }),
    prisma.rollEvent.deleteMany({ where: { gameId: id } }),
    prisma.discordIntegration.deleteMany({ where: { gameId: id } }),
    prisma.game.delete({ where: { id } }),
  ]);
}

export async function userIsInGame(
  gameId: string,
  userId: string
): Promise<boolean> {
  const gu = await prisma.gameUser.findFirst({
    where: { gameId, userId },
  });
  return !!gu;
}

export async function hasPendingInvite(
  gameId: string,
  userId: string
): Promise<boolean> {
  const inv = await prisma.gameInvite.findUnique({
    where: {
      gameId_invitedUserId: { gameId, invitedUserId: userId },
    },
  });
  return !!inv;
}

export function createGameInvites(
  gameId: string,
  invitedByUserId: string,
  invitedUserIds: string[]
) {
  return prisma.gameInvite.createMany({
    data: invitedUserIds.map((invitedUserId) => ({
      gameId,
      invitedByUserId,
      invitedUserId,
    })),
  });
}

export function getGameInvitesForUser(userId: string) {
  return prisma.gameInvite.findMany({
    where: { invitedUserId: userId },
    include: {
      game: { select: { id: true, name: true } },
      invitedBy: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

/** Pending invites sent for a game (for GM view). */
export function getPendingInvitesForGame(gameId: string) {
  return prisma.gameInvite.findMany({
    where: { gameId },
    include: {
      invitedUser: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function acceptGameInvite(
  gameId: string,
  userId: string
): Promise<boolean> {
  const invite = await prisma.gameInvite.findUnique({
    where: {
      gameId_invitedUserId: { gameId, invitedUserId: userId },
    },
  });
  if (!invite) return false;
  await prisma.$transaction([
    prisma.gameUser.create({
      data: { gameId, userId },
    }),
    prisma.gameInvite.delete({
      where: {
        gameId_invitedUserId: { gameId, invitedUserId: userId },
      },
    }),
  ]);
  return true;
}

export async function declineGameInvite(
  gameId: string,
  userId: string
): Promise<boolean> {
  const invite = await prisma.gameInvite.findUnique({
    where: {
      gameId_invitedUserId: { gameId, invitedUserId: userId },
    },
  });
  if (!invite) return false;
  await prisma.gameInvite.delete({
    where: {
      gameId_invitedUserId: { gameId, invitedUserId: userId },
    },
  });
  return true;
}
