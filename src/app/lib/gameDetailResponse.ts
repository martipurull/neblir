import { withInstanceLabels } from "@/app/lib/enemyInstanceLabel";
import { sortInitiativeEntries } from "@/app/lib/initiativeOrder";
import type { getGameWithDetails } from "@/app/lib/prisma/game";

type GameWithDetails = NonNullable<
  Awaited<ReturnType<typeof getGameWithDetails>>
>;

type VisibleCharacterRow = {
  character: {
    id: string;
    avatarKey?: string | null;
    generalInformation?: {
      name?: string;
      surname?: string;
      avatarKey?: string | null;
    } | null;
  };
};

type LabeledEnemyInstance = NonNullable<
  GameWithDetails["enemyInstances"]
>[number] & { instanceLabel: string };

function botPortraitImageKey(
  portrait: GameWithDetails["botInitiativePortraits"][number] | undefined
): string | null {
  if (!portrait) return null;
  return portrait.imageKeyOverride ?? portrait.templateImageKey ?? null;
}

function shapeInitiativeOrderForResponse(
  game: GameWithDetails,
  visibleCharacters: VisibleCharacterRow[],
  labeledEnemyInstances: LabeledEnemyInstance[],
  visibleEnemyIds: ReadonlySet<string>
) {
  const sorted = sortInitiativeEntries(game.initiativeOrder ?? []);
  const characterById = new Map(
    visibleCharacters.map((gc) => [gc.character.id, gc.character])
  );
  const enemyInstanceById = new Map(
    labeledEnemyInstances.map((enemy) => [enemy.id, enemy])
  );
  const portraitByHoldingId = new Map(
    (game.botInitiativePortraits ?? []).map((portrait) => [
      portrait.holdingId,
      portrait,
    ])
  );
  return sorted.map((entry) => {
    const isCharacter = entry.combatantType === "CHARACTER";
    const isEnemy = entry.combatantType === "ENEMY";
    const isBot = entry.combatantType === "BOT";
    const ch = isCharacter ? characterById.get(entry.combatantId) : undefined;
    const gi = ch?.generalInformation;
    const enemyInstance = isEnemy
      ? enemyInstanceById.get(entry.combatantId)
      : undefined;
    const liveEnemyLabel =
      enemyInstance?.instanceLabel ?? entry.combatantName ?? "Enemy";
    const displayName = isCharacter
      ? (gi?.name ?? null)
      : isEnemy
        ? liveEnemyLabel
        : (entry.combatantName ?? null);
    const displaySurname = isCharacter ? (gi?.surname ?? null) : null;
    const combatantName = isEnemy ? liveEnemyLabel : entry.combatantName;
    const imageKey = isCharacter
      ? ch
        ? (ch.avatarKey ?? gi?.avatarKey ?? null)
        : undefined
      : isEnemy
        ? enemyInstance && visibleEnemyIds.has(enemyInstance.id)
          ? (enemyInstance.imageKey ?? null)
          : undefined
        : isBot
          ? botPortraitImageKey(portraitByHoldingId.get(entry.combatantId))
          : undefined;
    return {
      combatantType: entry.combatantType,
      combatantId: entry.combatantId,
      combatantName,
      rolledValue: entry.rolledValue,
      initiativeModifier: entry.initiativeModifier,
      submittedAt: entry.submittedAt,
      totalInitiative: entry.rolledValue + entry.initiativeModifier,
      displayName,
      displaySurname,
      ...(imageKey === undefined ? {} : { imageKey }),
    };
  });
}

export function shapeGameForResponse(
  game: Awaited<ReturnType<typeof getGameWithDetails>>,
  userId: string
) {
  if (!game) return null;
  const isGameMaster = game.gameMaster === userId;
  const characters = game.characters
    ?.filter((gc) => {
      if (isGameMaster) return true;
      const isOwnedByCurrentUser = gc.character.users.some(
        (u) => u.userId === userId
      );
      if (isOwnedByCurrentUser) return true;
      if (gc.playGrantUserId === userId) return true;
      return gc.isPublic !== false;
    })
    .map((gc) => {
      const gi = gc.character.generalInformation;
      const isOwnedByCurrentUser = gc.character.users.some(
        (u) => u.userId === userId
      );
      const health = gc.character.health;
      const combat = gc.character.combatInformation;
      const canSeeGrant = isGameMaster || gc.playGrantUserId === userId;
      const playGrantUser = gc.playGrantUser;
      return {
        id: gc.id,
        gameId: gc.gameId,
        characterId: gc.characterId,
        isPublic: gc.isPublic,
        ...(isGameMaster ? { npcGroup: gc.npcGroup ?? null } : {}),
        playGrant:
          canSeeGrant && playGrantUser
            ? { userId: playGrantUser.id, name: playGrantUser.name }
            : undefined,
        character: {
          id: gc.character.id,
          name: gi?.name ?? "",
          surname: gi?.surname ?? null,
          avatarKey: gi?.avatarKey ?? null,
          isOwnedByCurrentUser,
          generalInformation: gi ?? undefined,
          initiativeMod: combat?.initiativeMod ?? 0,
          linkedUserIds: gc.character.users.map((u) => u.userId),
          currentPhysicalHealth: isGameMaster
            ? health?.currentPhysicalHealth
            : undefined,
          maxPhysicalHealth: isGameMaster
            ? health?.maxPhysicalHealth
            : undefined,
          reactionsPerRound: isGameMaster
            ? combat?.reactionsPerRound
            : undefined,
          reactionsRemaining: isGameMaster
            ? combat?.reactionsRemaining
            : undefined,
          healthStatus: health?.status,
        },
      };
    });
  const labeledEnemyInstances = withInstanceLabels(
    game.enemyInstances ?? [],
    isGameMaster
  );
  const visibleEnemyInstances = labeledEnemyInstances.filter((enemy) => {
    if (isGameMaster) return true;
    return enemy.isPublic !== false;
  });
  const visibleEnemyIds = new Set(
    visibleEnemyInstances.map((enemy) => enemy.id)
  );
  const {
    initiativeOrder: _rawInitiative,
    enemyInstances: _enemyInstances,
    botInitiativePortraits: _botInitiativePortraits,
    ...gameRest
  } = game;
  return {
    ...gameRest,
    isGameMaster,
    characters: characters ?? [],
    enemyInstances: visibleEnemyInstances,
    initiativeOrder: shapeInitiativeOrderForResponse(
      game,
      characters ?? [],
      labeledEnemyInstances,
      visibleEnemyIds
    ),
    discordIntegration: game.discordIntegration
      ? {
          gameId: game.discordIntegration.gameId,
          guildId: game.discordIntegration.guildId,
          channelId: game.discordIntegration.channelId,
          status: game.discordIntegration.status,
          lastError: game.discordIntegration.lastError ?? null,
        }
      : null,
  };
}
