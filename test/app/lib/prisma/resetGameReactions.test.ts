import { beforeEach, describe, expect, it, vi } from "vitest";
import { shapeGameForResponse } from "@/app/lib/gameDetailResponse";

type CharacterRow = {
  id: string;
  gameId: string;
  combatInformation: {
    armourCurrentHP: number;
    armourMaxHP: number;
    armourMod: number;
    initiativeMod: number;
    meleeAttackMod: number;
    meleeDefenceMod: number;
    rangeAttackMod: number;
    rangeDefenceMod: number;
    throwAttackMod: number;
    speed: number;
    reactionsPerRound: number;
    reactionsRemaining: number;
    maxCarryWeight: number;
  };
};

type EnemyRow = {
  id: string;
  gameId: string;
  name: string;
  isPublic: boolean;
  reactionsPerRound: number;
  reactionsRemaining: number;
  status: "ACTIVE" | "DEFEATED" | "DEAD";
};

type HoldingRow = {
  id: string;
  gameId: string;
  botId: string;
  sourceType: string;
  reactionsRemaining: number;
};

const state = vi.hoisted(() => ({
  characters: [] as CharacterRow[],
  enemies: [] as EnemyRow[],
  holdings: [] as HoldingRow[],
  officialCaps: new Map<string, number>(),
}));

function combatInfo(remaining: number, perRound: number) {
  return {
    armourCurrentHP: 0,
    armourMaxHP: 0,
    armourMod: 0,
    initiativeMod: 0,
    meleeAttackMod: 0,
    meleeDefenceMod: 0,
    rangeAttackMod: 0,
    rangeDefenceMod: 0,
    throwAttackMod: 0,
    speed: 0,
    reactionsPerRound: perRound,
    reactionsRemaining: remaining,
    maxCarryWeight: 0,
  };
}

const tx = {
  character: {
    findMany: async (args: {
      where: { games: { some: { gameId: string } } };
    }) => {
      const gameId = args.where.games.some.gameId;
      return state.characters
        .filter((character) => character.gameId === gameId)
        .map((character) => ({
          id: character.id,
          combatInformation: character.combatInformation,
        }));
    },
    update: async (args: {
      where: { id: string };
      data: { combatInformation: CharacterRow["combatInformation"] };
    }) => {
      const character = state.characters.find(
        (row) => row.id === args.where.id
      );
      if (!character) throw new Error(`Missing character ${args.where.id}`);
      character.combatInformation = args.data.combatInformation;
      return character;
    },
  },
  enemyInstance: {
    findMany: async (args: { where: { gameId: string } }) =>
      state.enemies
        .filter((enemy) => enemy.gameId === args.where.gameId)
        .map((enemy) => ({
          id: enemy.id,
          reactionsPerRound: enemy.reactionsPerRound,
          reactionsRemaining: enemy.reactionsRemaining,
        })),
    update: async (args: {
      where: { id: string };
      data: { reactionsRemaining: number };
    }) => {
      const enemy = state.enemies.find((row) => row.id === args.where.id);
      if (!enemy) throw new Error(`Missing enemy ${args.where.id}`);
      enemy.reactionsRemaining = args.data.reactionsRemaining;
      return enemy;
    },
  },
  botCharacter: {
    findMany: async (args: {
      where: { character: { games: { some: { gameId: string } } } };
    }) => {
      const gameId = args.where.character.games.some.gameId;
      return state.holdings
        .filter((holding) => holding.gameId === gameId)
        .map((holding) => ({
          id: holding.id,
          botId: holding.botId,
          sourceType: holding.sourceType,
          reactionsRemaining: holding.reactionsRemaining,
        }));
    },
    update: async (args: {
      where: { id: string };
      data: { reactionsRemaining: number };
    }) => {
      const holding = state.holdings.find((row) => row.id === args.where.id);
      if (!holding) throw new Error(`Missing holding ${args.where.id}`);
      holding.reactionsRemaining = args.data.reactionsRemaining;
      return holding;
    },
  },
  bot: {
    findUnique: async (args: { where: { id: string } }) => {
      const cap = state.officialCaps.get(args.where.id);
      return cap == null ? null : { numberOfReactions: cap };
    },
  },
  customBot: {
    findUnique: async () => null,
  },
  uniqueBot: {
    findUnique: async () => null,
  },
};

vi.mock("@/app/lib/prisma/client", () => ({
  prisma: {
    $transaction: async (callback: (value: typeof tx) => unknown) =>
      callback(tx),
  },
}));

function gameMasterView() {
  return shapeGameForResponse(
    {
      id: "g-1",
      gameMaster: "gm-1",
      name: "Game",
      users: [],
      characters: state.characters.map((character) => ({
        id: `gc-${character.id}`,
        gameId: character.gameId,
        characterId: character.id,
        isPublic: true,
        character: {
          id: character.id,
          generalInformation: { name: character.id, surname: "" },
          combatInformation: character.combatInformation,
          health: {
            currentPhysicalHealth: 1,
            maxPhysicalHealth: 1,
            status: "ALIVE",
          },
          users: [{ userId: "gm-1" }],
        },
      })),
      enemyInstances: state.enemies,
      initiativeOrder: [],
      discordIntegration: null,
    } as never,
    "gm-1"
  );
}

describe("resetReactionsForGame", () => {
  beforeEach(() => {
    state.characters = [];
    state.enemies = [];
    state.holdings = [];
    state.officialCaps = new Map();
  });

  it("restores every character and enemy instance to its cap, including dead and defeated", async () => {
    state.characters = [
      { id: "c-spent", gameId: "g-1", combatInformation: combatInfo(0, 2) },
      { id: "c-full", gameId: "g-1", combatInformation: combatInfo(1, 1) },
    ];
    state.enemies = [
      {
        id: "ei-two",
        gameId: "g-1",
        name: "Two",
        isPublic: true,
        reactionsPerRound: 3,
        reactionsRemaining: 2,
        status: "ACTIVE",
      },
      {
        id: "ei-one",
        gameId: "g-1",
        name: "One",
        isPublic: true,
        reactionsPerRound: 3,
        reactionsRemaining: 1,
        status: "ACTIVE",
      },
      {
        id: "ei-dead",
        gameId: "g-1",
        name: "Dead",
        isPublic: true,
        reactionsPerRound: 3,
        reactionsRemaining: 0,
        status: "DEAD",
      },
      {
        id: "ei-defeated",
        gameId: "g-1",
        name: "Defeated",
        isPublic: true,
        reactionsPerRound: 3,
        reactionsRemaining: 1,
        status: "DEFEATED",
      },
      {
        id: "ei-full",
        gameId: "g-1",
        name: "Full",
        isPublic: true,
        reactionsPerRound: 2,
        reactionsRemaining: 2,
        status: "ACTIVE",
      },
    ];

    const { resetReactionsForGame } =
      await import("@/app/lib/prisma/resetGameReactions");
    await resetReactionsForGame("g-1");

    const view = gameMasterView();
    const characters = new Map(
      (view?.characters ?? []).map((row) => [
        row.character.id,
        row.character.reactionsRemaining,
      ])
    );
    expect(characters.get("c-spent")).toBe(2);
    expect(characters.get("c-full")).toBe(1);

    const enemies = new Map(
      (view?.enemyInstances ?? []).map((enemy) => [
        enemy.id,
        enemy.reactionsRemaining,
      ])
    );
    expect(enemies.get("ei-two")).toBe(3);
    expect(enemies.get("ei-one")).toBe(3);
    expect(enemies.get("ei-dead")).toBe(3);
    expect(enemies.get("ei-defeated")).toBe(3);
    expect(enemies.get("ei-full")).toBe(2);
  });

  it("restores a bot holding to its Reaction cap", async () => {
    state.holdings = [
      {
        id: "hold-spent",
        gameId: "g-1",
        botId: "bot-1",
        sourceType: "OFFICIAL",
        reactionsRemaining: 0,
      },
      {
        id: "hold-full",
        gameId: "g-1",
        botId: "bot-2",
        sourceType: "OFFICIAL",
        reactionsRemaining: 4,
      },
    ];
    state.officialCaps.set("bot-1", 2);
    state.officialCaps.set("bot-2", 4);

    const { resetReactionsForGame } =
      await import("@/app/lib/prisma/resetGameReactions");
    await resetReactionsForGame("g-1");

    const remaining = new Map(
      state.holdings.map((holding) => [holding.id, holding.reactionsRemaining])
    );
    expect(remaining.get("hold-spent")).toBe(2);
    expect(remaining.get("hold-full")).toBe(4);
  });
});
