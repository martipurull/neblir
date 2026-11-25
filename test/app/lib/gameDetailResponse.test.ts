import { describe, expect, it } from "vitest";
import { shapeGameForResponse } from "@/app/lib/gameDetailResponse";

function makeGameWithCharacters() {
  return {
    id: "g-1",
    gameMaster: "gm-1",
    name: "Game",
    premise: null,
    imageKey: null,
    nextSession: null,
    lore: null,
    users: [
      {
        id: "gu-gm",
        gameId: "g-1",
        userId: "gm-1",
        user: { id: "gm-1", name: "GM" },
      },
      {
        id: "gu-p1",
        gameId: "g-1",
        userId: "player-1",
        user: { id: "player-1", name: "Player" },
      },
      {
        id: "gu-p2",
        gameId: "g-1",
        userId: "player-2",
        user: { id: "player-2", name: "Other" },
      },
    ],
    characters: [
      {
        id: "gc-owned",
        gameId: "g-1",
        characterId: "char-owned",
        isPublic: false,
        character: {
          id: "char-owned",
          generalInformation: {
            name: "Owned",
            surname: "Hero",
            level: 3,
            avatarKey: null,
          },
          combatInformation: { initiativeMod: 2 },
          users: [{ userId: "player-1" }],
        },
      },
      {
        id: "gc-other-private",
        gameId: "g-1",
        characterId: "char-other-private",
        isPublic: false,
        character: {
          id: "char-other-private",
          generalInformation: {
            name: "Secret",
            surname: "PC",
            level: 5,
            avatarKey: null,
          },
          combatInformation: { initiativeMod: 1 },
          users: [{ userId: "player-2" }],
        },
      },
      {
        id: "gc-other-public",
        gameId: "g-1",
        characterId: "char-other-public",
        isPublic: true,
        character: {
          id: "char-other-public",
          generalInformation: {
            name: "Open",
            surname: "PC",
            level: 2,
            avatarKey: null,
          },
          combatInformation: { initiativeMod: 0 },
          users: [{ userId: "player-2" }],
        },
      },
      {
        id: "gc-public",
        gameId: "g-1",
        characterId: "char-public",
        isPublic: true,
        character: {
          id: "char-public",
          generalInformation: {
            name: "Known",
            surname: "Npc",
            level: 1,
            avatarKey: null,
          },
          combatInformation: { initiativeMod: 0 },
          users: [{ userId: "gm-1" }],
        },
      },
      {
        id: "gc-private",
        gameId: "g-1",
        characterId: "char-private",
        isPublic: false,
        character: {
          id: "char-private",
          generalInformation: {
            name: "Hidden",
            surname: "Npc",
            level: 4,
            avatarKey: null,
          },
          combatInformation: { initiativeMod: 1 },
          users: [{ userId: "gm-1" }],
        },
      },
      {
        id: "gc-legacy",
        gameId: "g-1",
        characterId: "char-legacy",
        character: {
          id: "char-legacy",
          generalInformation: {
            name: "Legacy",
            surname: "Npc",
            level: 2,
            avatarKey: null,
          },
          combatInformation: { initiativeMod: 1 },
          users: [{ userId: "gm-1" }],
        },
      },
    ],
    customItems: [],
    initiativeOrder: [],
    discordIntegration: null,
  };
}

describe("shapeGameForResponse visibility filtering", () => {
  it("includes all linked characters for game master", () => {
    const shaped = shapeGameForResponse(
      makeGameWithCharacters() as any,
      "gm-1"
    );
    expect(shaped?.characters?.map((c) => c.character.id).sort()).toEqual([
      "char-legacy",
      "char-other-private",
      "char-other-public",
      "char-owned",
      "char-private",
      "char-public",
    ]);
  });

  it("filters out private non-owned characters for non-GM", () => {
    const shaped = shapeGameForResponse(
      makeGameWithCharacters() as any,
      "player-1"
    );
    expect(shaped?.characters?.map((c) => c.character.id).sort()).toEqual([
      "char-legacy",
      "char-other-public",
      "char-owned",
      "char-public",
    ]);
  });

  it("hides another player's private PC from a different player", () => {
    const shaped = shapeGameForResponse(
      makeGameWithCharacters() as any,
      "player-2"
    );
    expect(shaped?.characters?.map((c) => c.character.id).sort()).toEqual([
      "char-legacy",
      "char-other-private",
      "char-other-public",
      "char-public",
    ]);
  });

  it("includes GM-only combat snapshot fields on characters", () => {
    const game = {
      ...makeGameWithCharacters(),
      characters: [
        {
          id: "gc-owned",
          gameId: "g-1",
          characterId: "char-owned",
          isPublic: false,
          character: {
            id: "char-owned",
            generalInformation: {
              name: "Owned",
              surname: "Hero",
              level: 3,
              avatarKey: null,
            },
            combatInformation: {
              initiativeMod: 2,
              reactionsPerRound: 3,
              reactionsRemaining: 1,
            },
            health: {
              currentPhysicalHealth: 12,
              maxPhysicalHealth: 20,
              status: "ALIVE",
            },
            users: [{ userId: "player-1" }],
          },
        },
      ],
    };

    const gmView = shapeGameForResponse(game as any, "gm-1");
    expect(gmView?.characters?.[0]?.character).toMatchObject({
      currentPhysicalHealth: 12,
      maxPhysicalHealth: 20,
      reactionsPerRound: 3,
      reactionsRemaining: 1,
      healthStatus: "ALIVE",
    });

    const playerView = shapeGameForResponse(game as any, "player-1");
    expect(playerView?.characters?.[0]?.character.currentPhysicalHealth).toBe(
      undefined
    );
    expect(playerView?.characters?.[0]?.character.healthStatus).toBe("ALIVE");
  });

  it("includes health status for a player viewing a known NPC and keeps hit points for the GM", () => {
    const game = {
      ...makeGameWithCharacters(),
      characters: [
        {
          id: "gc-public",
          gameId: "g-1",
          characterId: "char-public",
          isPublic: true,
          character: {
            id: "char-public",
            generalInformation: {
              name: "Known",
              surname: "Npc",
              level: 1,
              avatarKey: null,
            },
            combatInformation: {
              initiativeMod: 0,
              reactionsPerRound: 1,
              reactionsRemaining: 1,
            },
            health: {
              currentPhysicalHealth: 0,
              maxPhysicalHealth: 10,
              status: "DECEASED",
            },
            users: [{ userId: "gm-1" }],
          },
        },
      ],
    };

    const playerView = shapeGameForResponse(game as any, "player-1");
    expect(playerView?.characters?.[0]?.character.healthStatus).toBe(
      "DECEASED"
    );
    expect(playerView?.characters?.[0]?.character.currentPhysicalHealth).toBe(
      undefined
    );

    const gmView = shapeGameForResponse(game as any, "gm-1");
    expect(gmView?.characters?.[0]?.character.healthStatus).toBe("DECEASED");
    expect(gmView?.characters?.[0]?.character.currentPhysicalHealth).toBe(0);
  });

  it("filters private enemy instances for non-GM and masks initiative names", () => {
    const game = {
      ...makeGameWithCharacters(),
      enemyInstances: [
        {
          id: "ei-public",
          name: "Goblin",
          isPublic: true,
          maxHealth: 10,
          currentHealth: 10,
          speed: 1,
          initiativeModifier: 0,
          reactionsPerRound: 1,
          reactionsRemaining: 1,
          status: "ACTIVE",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: "ei-private",
          name: "Stalker",
          isPublic: false,
          maxHealth: 20,
          currentHealth: 20,
          speed: 2,
          initiativeModifier: 1,
          reactionsPerRound: 1,
          reactionsRemaining: 1,
          status: "ACTIVE",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      initiativeOrder: [
        {
          combatantType: "ENEMY",
          combatantId: "ei-private",
          combatantName: "Stalker",
          rolledValue: 7,
          initiativeModifier: 1,
          submittedAt: new Date(),
        },
      ],
    };

    const gmView = shapeGameForResponse(game as any, "gm-1");
    expect(gmView?.enemyInstances?.map((e) => e.id)).toEqual([
      "ei-public",
      "ei-private",
    ]);
    expect(gmView?.initiativeOrder?.[0]?.displayName).toBe("Stalker");

    const playerView = shapeGameForResponse(game as any, "player-1");
    expect(playerView?.enemyInstances?.map((e) => e.id)).toEqual(["ei-public"]);
    expect(playerView?.initiativeOrder?.[0]?.displayName).toBe("Enemy");
    expect(playerView?.initiativeOrder?.[0]?.combatantName).toBe("Enemy");
  });

  it("shapes a live instance label onto enemy instances and initiative", () => {
    const game = {
      ...makeGameWithCharacters(),
      enemyInstances: [
        {
          id: "ei-1",
          name: "Scarface",
          sourceName: "NS Gang Member",
          instanceNumber: 1,
          renamed: true,
          isPublic: true,
          sourceOfficialEnemyId: "oe-1",
          maxHealth: 10,
          currentHealth: 10,
          speed: 1,
          initiativeModifier: 0,
          reactionsPerRound: 1,
          reactionsRemaining: 1,
          status: "ACTIVE",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      initiativeOrder: [
        {
          combatantType: "ENEMY",
          combatantId: "ei-1",
          combatantName: "NS Gang Member",
          rolledValue: 7,
          initiativeModifier: 0,
          submittedAt: new Date(),
        },
      ],
    };

    const gmView = shapeGameForResponse(game as any, "gm-1");
    expect(gmView?.enemyInstances?.[0]?.instanceLabel).toBe(
      "Scarface (NS Gang Member #1)"
    );
    expect(gmView?.initiativeOrder?.[0]?.displayName).toBe(
      "Scarface (NS Gang Member #1)"
    );
    expect(gmView?.initiativeOrder?.[0]?.combatantName).toBe(
      "Scarface (NS Gang Member #1)"
    );
  });

  it("keeps numbered public instance labels for players and Enemy for private ones", () => {
    const game = {
      ...makeGameWithCharacters(),
      enemyInstances: [
        {
          id: "ei-public",
          name: "Thugs",
          sourceName: "NS Gang Member",
          instanceNumber: 4,
          renamed: false,
          isPublic: true,
          sourceOfficialEnemyId: "oe-1",
          maxHealth: 10,
          currentHealth: 10,
          speed: 1,
          initiativeModifier: 0,
          reactionsPerRound: 1,
          reactionsRemaining: 1,
          status: "ACTIVE",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: "ei-private",
          name: "Scarface",
          sourceName: "NS Gang Member",
          instanceNumber: 1,
          renamed: true,
          isPublic: false,
          sourceOfficialEnemyId: "oe-1",
          maxHealth: 20,
          currentHealth: 20,
          speed: 2,
          initiativeModifier: 1,
          reactionsPerRound: 1,
          reactionsRemaining: 1,
          status: "ACTIVE",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      initiativeOrder: [
        {
          combatantType: "ENEMY",
          combatantId: "ei-public",
          combatantName: "NS Gang Member",
          rolledValue: 5,
          initiativeModifier: 0,
          submittedAt: new Date(),
        },
        {
          combatantType: "ENEMY",
          combatantId: "ei-private",
          combatantName: "Scarface",
          rolledValue: 7,
          initiativeModifier: 1,
          submittedAt: new Date(),
        },
      ],
    };

    const playerView = shapeGameForResponse(game as any, "player-1");
    expect(playerView?.enemyInstances?.map((e) => e.instanceLabel)).toEqual([
      "Thugs #4",
    ]);
    const publicInit = playerView?.initiativeOrder?.find(
      (entry) => entry.combatantId === "ei-public"
    );
    const privateInit = playerView?.initiativeOrder?.find(
      (entry) => entry.combatantId === "ei-private"
    );
    expect(publicInit?.displayName).toBe("Thugs #4");
    expect(publicInit?.combatantName).toBe("Thugs #4");
    expect(privateInit?.displayName).toBe("Enemy");
    expect(privateInit?.combatantName).toBe("Enemy");
  });

  it("includes a private granted NPC for the grantee and exposes grant identity", () => {
    const game = {
      ...makeGameWithCharacters(),
      characters: [
        {
          id: "gc-granted",
          gameId: "g-1",
          characterId: "char-granted",
          isPublic: false,
          playGrantUserId: "player-1",
          playGrantUser: { id: "player-1", name: "Player" },
          character: {
            id: "char-granted",
            generalInformation: {
              name: "Shopkeep",
              surname: "Npc",
              level: 1,
              avatarKey: null,
            },
            combatInformation: { initiativeMod: 0 },
            users: [{ userId: "gm-1" }],
          },
        },
      ],
    };

    const granteeView = shapeGameForResponse(game as any, "player-1");
    expect(granteeView?.characters?.map((c) => c.character.id)).toEqual([
      "char-granted",
    ]);
    expect(granteeView?.characters?.[0]?.playGrant).toEqual({
      userId: "player-1",
      name: "Player",
    });

    const gmView = shapeGameForResponse(game as any, "gm-1");
    expect(gmView?.characters?.[0]?.playGrant).toEqual({
      userId: "player-1",
      name: "Player",
    });

    const otherView = shapeGameForResponse(game as any, "player-2");
    expect(otherView?.characters?.map((c) => c.character.id)).toEqual([]);
  });

  it("omits grantee identity from another player on a public granted NPC", () => {
    const game = {
      ...makeGameWithCharacters(),
      characters: [
        {
          id: "gc-public-granted",
          gameId: "g-1",
          characterId: "char-public-granted",
          isPublic: true,
          playGrantUserId: "player-1",
          playGrantUser: { id: "player-1", name: "Player" },
          character: {
            id: "char-public-granted",
            generalInformation: {
              name: "Guard",
              surname: "Npc",
              level: 2,
              avatarKey: null,
            },
            combatInformation: { initiativeMod: 0 },
            users: [{ userId: "gm-1" }],
          },
        },
      ],
    };

    const otherView = shapeGameForResponse(game as any, "player-2");
    expect(otherView?.characters?.map((c) => c.character.id)).toEqual([
      "char-public-granted",
    ]);
    expect(otherView?.characters?.[0]?.playGrant).toBeUndefined();
    expect(
      (otherView?.characters?.[0] as { playGrantUserId?: string } | undefined)
        ?.playGrantUserId
    ).toBeUndefined();
  });

  it("includes an initiative image key only for combatants the viewer can already name", () => {
    const submittedAt = new Date("2026-01-01T00:00:00.000Z");
    const game = {
      ...makeGameWithCharacters(),
      characters: [
        {
          id: "gc-owned",
          gameId: "g-1",
          characterId: "char-owned",
          isPublic: false,
          character: {
            id: "char-owned",
            generalInformation: {
              name: "Owned",
              surname: "Hero",
              avatarKey: "characters/owned.png",
            },
            combatInformation: { initiativeMod: 0 },
            users: [{ userId: "player-1" }],
          },
        },
        {
          id: "gc-granted",
          gameId: "g-1",
          characterId: "char-granted",
          isPublic: false,
          playGrantUserId: "player-1",
          playGrantUser: { id: "player-1", name: "Player" },
          character: {
            id: "char-granted",
            generalInformation: {
              name: "Granted",
              surname: "Npc",
              avatarKey: "characters/granted.png",
            },
            combatInformation: { initiativeMod: 0 },
            users: [{ userId: "gm-1" }],
          },
        },
        {
          id: "gc-public",
          gameId: "g-1",
          characterId: "char-public",
          isPublic: true,
          character: {
            id: "char-public",
            generalInformation: {
              name: "Public",
              surname: "Pc",
              avatarKey: "characters/public.png",
            },
            combatInformation: { initiativeMod: 0 },
            users: [{ userId: "player-2" }],
          },
        },
        {
          id: "gc-hidden",
          gameId: "g-1",
          characterId: "char-hidden",
          isPublic: false,
          character: {
            id: "char-hidden",
            generalInformation: {
              name: "Hidden",
              surname: "Pc",
              avatarKey: "characters/hidden.png",
            },
            combatInformation: { initiativeMod: 0 },
            users: [{ userId: "player-2" }],
          },
        },
        {
          id: "gc-blank",
          gameId: "g-1",
          characterId: "char-blank",
          isPublic: true,
          character: {
            id: "char-blank",
            generalInformation: {
              name: "Blank",
              surname: "Pc",
              avatarKey: null,
            },
            combatInformation: { initiativeMod: 0 },
            users: [{ userId: "player-2" }],
          },
        },
      ],
      enemyInstances: [
        {
          id: "ei-public",
          name: "Goblin",
          isPublic: true,
          imageKey: "enemies/public.png",
          maxHealth: 10,
          currentHealth: 10,
          speed: 1,
          initiativeModifier: 0,
          reactionsPerRound: 1,
          reactionsRemaining: 1,
          status: "ACTIVE",
          createdAt: submittedAt,
          updatedAt: submittedAt,
        },
        {
          id: "ei-private",
          name: "Stalker",
          isPublic: false,
          imageKey: "enemies/private.png",
          maxHealth: 20,
          currentHealth: 20,
          speed: 2,
          initiativeModifier: 1,
          reactionsPerRound: 1,
          reactionsRemaining: 1,
          status: "ACTIVE",
          createdAt: submittedAt,
          updatedAt: submittedAt,
        },
      ],
      botInitiativePortraits: [
        {
          holdingId: "hold-override",
          imageKeyOverride: "bots/override.png",
          templateImageKey: "bots/template.png",
        },
        {
          holdingId: "hold-template",
          imageKeyOverride: null,
          templateImageKey: "bots/template.png",
        },
        {
          holdingId: "hold-blank",
          imageKeyOverride: null,
          templateImageKey: null,
        },
      ],
      initiativeOrder: [
        ...[
          "char-owned",
          "char-granted",
          "char-public",
          "char-hidden",
          "char-blank",
        ].map((combatantId) => ({
          combatantType: "CHARACTER" as const,
          combatantId,
          combatantName: combatantId,
          rolledValue: 5,
          initiativeModifier: 0,
          submittedAt,
        })),
        ...[
          {
            combatantType: "ENEMY" as const,
            combatantId: "ei-public",
            combatantName: "Goblin",
          },
          {
            combatantType: "ENEMY" as const,
            combatantId: "ei-private",
            combatantName: "Stalker",
          },
          {
            combatantType: "BOT" as const,
            combatantId: "hold-override",
            combatantName: "Scout",
          },
          {
            combatantType: "BOT" as const,
            combatantId: "hold-template",
            combatantName: "Frame",
          },
          {
            combatantType: "BOT" as const,
            combatantId: "hold-blank",
            combatantName: "Plain",
          },
        ].map((entry) => ({
          ...entry,
          rolledValue: 4,
          initiativeModifier: 0,
          submittedAt,
        })),
      ],
    };

    const initiativeEntry = (
      view: ReturnType<typeof shapeGameForResponse>,
      combatantId: string
    ) =>
      view?.initiativeOrder?.find((entry) => entry.combatantId === combatantId);

    const playerView = shapeGameForResponse(game as any, "player-1");
    expect(initiativeEntry(playerView, "char-owned")?.imageKey).toBe(
      "characters/owned.png"
    );
    expect(initiativeEntry(playerView, "char-granted")?.imageKey).toBe(
      "characters/granted.png"
    );
    expect(initiativeEntry(playerView, "char-public")?.imageKey).toBe(
      "characters/public.png"
    );
    expect(initiativeEntry(playerView, "char-blank")).toMatchObject({
      imageKey: null,
    });
    expect(initiativeEntry(playerView, "char-hidden")).toMatchObject({
      displayName: null,
    });
    expect(initiativeEntry(playerView, "char-hidden")).not.toHaveProperty(
      "imageKey"
    );
    expect(initiativeEntry(playerView, "ei-public")?.imageKey).toBe(
      "enemies/public.png"
    );
    expect(initiativeEntry(playerView, "ei-private")).toMatchObject({
      displayName: "Enemy",
      combatantName: "Enemy",
    });
    expect(initiativeEntry(playerView, "ei-private")).not.toHaveProperty(
      "imageKey"
    );
    expect(initiativeEntry(playerView, "hold-override")?.imageKey).toBe(
      "bots/override.png"
    );
    expect(initiativeEntry(playerView, "hold-template")?.imageKey).toBe(
      "bots/template.png"
    );
    expect(initiativeEntry(playerView, "hold-blank")).toMatchObject({
      imageKey: null,
    });
    expect(playerView).not.toHaveProperty("botInitiativePortraits");

    const gmView = shapeGameForResponse(game as any, "gm-1");
    expect(initiativeEntry(gmView, "hold-override")?.imageKey).toBe(
      "bots/override.png"
    );
    expect(initiativeEntry(gmView, "hold-template")?.imageKey).toBe(
      "bots/template.png"
    );
    expect(initiativeEntry(gmView, "ei-private")?.imageKey).toBe(
      "enemies/private.png"
    );
    expect(initiativeEntry(gmView, "char-hidden")?.imageKey).toBe(
      "characters/hidden.png"
    );
  });
});
