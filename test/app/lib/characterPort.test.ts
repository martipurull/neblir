import { describe, expect, it } from "vitest";
import {
  CharacterPortError,
  exportCharacterPort,
  importCharacterPort,
  type CharacterPortGateway,
  type CharacterPortSheet,
  type CharacterPortSource,
  type ImportedCharacter,
  type OfficialIdRefs,
} from "@/app/lib/characterPort";

const PORTRAIT = Uint8Array.from([1, 2, 3, 4]);
const PACK_IMAGE = Uint8Array.from([5, 6]);
const HULL_IMAGE = Uint8Array.from([7, 8, 9]);
const BOT_IMAGE = Uint8Array.from([9, 8]);

function sheet(avatarKey: string | null): CharacterPortSheet {
  const skills = {
    GRID: 1,
    acrobatics: 0,
    aim: 2,
    driving: 0,
    generalKnowledge: 1,
    history: 0,
    manipulationNegotiation: 0,
    mechanics: 3,
    medicine: 0,
    melee: 1,
    performance: 0,
    research: 0,
    science: 2,
    software: 1,
    streetwise: 0,
    survival: 1,
  };
  return {
    generalInformation: {
      age: 34,
      avatarKey,
      birthplace: "Nord",
      backstory: "<p>Back</p>",
      summary: "<p>Sum</p>",
      level: 4,
      name: "Ada",
      surname: "Lovelace",
      profession: "Pilot",
      race: "HUMAN",
      specialAbility: { name: "TELEPATHY_DARKVISION", description: "Sees" },
      religion: "AGNOSTIC",
      height: 170,
      weight: 60,
    },
    combatInformation: {
      armourCurrentHP: 4,
      armourMaxHP: 8,
      armourMod: 1,
      initiativeMod: 2,
      meleeAttackMod: 0,
      meleeDefenceMod: 1,
      rangeAttackMod: 2,
      rangeDefenceMod: 1,
      throwAttackMod: 0,
      speed: 6,
      reactionsPerRound: 2,
      reactionsRemaining: 1,
      maxCarryWeight: 30,
    },
    health: {
      currentMentalHealth: 7,
      currentPhysicalHealth: 0,
      deathSaves: { failures: 1, successes: 2 },
      madnessSaves: { failures: 0, successes: 3 },
      innateMentalHealth: 8,
      innatePhysicalHealth: 9,
      maxMentalHealth: 10,
      maxPhysicalHealth: 12,
      rolledMentalHealth: 1,
      rolledPhysicalHealth: 2,
      seriousPhysicalInjuries: 1,
      seriousTrauma: 0,
      status: "DECEASED",
    },
    innateAttributes: {
      constitution: {
        resistanceExternal: 1,
        resistanceInternal: 2,
        stamina: 3,
      },
      dexterity: { agility: 1, manual: 2, stealth: 0 },
      intelligence: { deduction: 3, investigation: 2, memory: 1 },
      personality: { deception: 0, mentality: 2, persuasion: 1 },
      strength: { athletics: 1, bruteForce: 2, resilience: 3 },
      wisdom: { insight: 1, perception: 2, sense: 0 },
    },
    learnedSkills: { generalSkills: skills, specialSkills: ["Astrogation"] },
    notes: ["keep-this-note"],
  };
}

function officialSource(): CharacterPortSource {
  return {
    sheet: sheet("characters-ada.png"),
    activeVehicleCharacterId: "veh-hold",
    wallet: [{ currencyId: "currency-conf", quantity: 12 }],
    paths: [
      {
        pathId: "path-soldier",
        rank: 3,
        favouriteWeaponSourceType: "GLOBAL_ITEM",
        favouriteWeaponItemId: "item-rifle",
      },
    ],
    features: [{ featureId: "feature-aim", grade: 2 }],
    inventory: [
      {
        id: "hold-carried",
        sourceType: "GLOBAL_ITEM",
        itemId: "item-pack",
        isEquipped: true,
        equipSlots: ["BODY"],
        status: "FUNCTIONAL",
        itemLocation: "Dock seven",
        stashGameId: "stash-game-left-behind",
      },
      {
        id: "hold-carried-2",
        sourceType: "GLOBAL_ITEM",
        itemId: "item-pack",
        isEquipped: false,
        equipSlots: [],
        status: "FUNCTIONAL",
        itemLocation: "Dock seven",
        stashGameId: "stash-game-left-behind",
      },
      {
        id: "hold-cargo",
        sourceType: "GLOBAL_ITEM",
        itemId: "item-ration",
        itemLocation: "vehicle:veh-hold",
      },
      {
        id: "hold-mounted",
        sourceType: "GLOBAL_ITEM",
        itemId: "item-cannon",
        itemLocation: "vehicle-mounted:veh-hold",
      },
      {
        id: "hold-installed",
        sourceType: "GLOBAL_ITEM",
        itemId: "item-sensor",
        itemLocation: "bot-installed:bot-hold",
      },
    ],
    vehicles: [
      {
        id: "veh-hold",
        sourceType: "GLOBAL_VEHICLE",
        vehicleId: "vehicle-skiff",
        currentHp: 18,
        maxHpBonus: 2,
        notes: "Parked notes",
        passengerCharacterIds: ["passenger-left-behind"],
      },
    ],
    bots: [
      {
        id: "bot-hold",
        sourceType: "OFFICIAL",
        botId: "bot-scout",
        currentHp: 6,
        reactionsRemaining: 1,
        notes: "Bot note",
      },
    ],
    mounts: [
      {
        vehicleCharacterId: "veh-hold",
        itemCharacterId: "hold-mounted",
        mountSlot: "hood",
      },
    ],
    installs: [
      { botCharacterId: "bot-hold", itemCharacterId: "hold-installed" },
    ],
    leftBehind: {
      games: [
        {
          gameId: "game-left-behind",
          npcGroup: "npc-left-behind",
          playGrantUserId: "grant-left-behind",
        },
      ],
      ownerUserIds: ["owner-left-behind"],
      rollEventIds: ["roll-left-behind"],
      initiative: [{ combatantName: "initiative-left-behind" }],
    },
  };
}

const OFFICIAL_SLOT_TYPES = new Map<string, string[]>([
  ["item-pack", ["BODY"]],
  ["item-grenade", ["HAND"]],
  ["item-cannon", []],
  ["item-harness", ["HAND", "BODY"]],
]);

function createGateway(
  source: CharacterPortSource,
  options?: {
    missing?: string[];
    failWrite?: boolean;
    failWriteAfter?: number;
    failInsert?: boolean;
  }
) {
  const inserts: ImportedCharacter[] = [];
  const imageWrites: { kind: string; bytes: Uint8Array }[] = [];
  const deletedImages: string[] = [];
  const stored = new Map<string, { mediaType: string; bytes: Uint8Array }>([
    ["characters-ada.png", { mediaType: "image/png", bytes: PORTRAIT }],
    ["custom_items-pack.png", { mediaType: "image/png", bytes: PACK_IMAGE }],
    ["custom_items-rifle.png", { mediaType: "image/png", bytes: PORTRAIT }],
    ["unique_vehicles-hull.png", { mediaType: "image/png", bytes: HULL_IMAGE }],
    ["unique_bots-face.png", { mediaType: "image/png", bytes: BOT_IMAGE }],
    [
      "unique_items-bracelet.png",
      { mediaType: "image/png", bytes: PACK_IMAGE },
    ],
  ]);
  const missing = new Set(options?.missing ?? []);
  const gateway: CharacterPortGateway = {
    loadCharacter: async (id) => (id === "char-1" ? source : null),
    missingOfficialIds: async (refs: OfficialIdRefs) => {
      const requested = [
        ...refs.itemIds,
        ...refs.vehicleIds,
        ...refs.botIds,
        ...refs.pathIds,
        ...refs.featureIds,
        ...refs.currencyIds,
      ];
      return requested.filter((id) => missing.has(id));
    },
    officialItemSlotTypes: async (itemIds) =>
      new Map(
        itemIds.flatMap((id) => {
          const types = OFFICIAL_SLOT_TYPES.get(id);
          return types ? [[id, types] as const] : [];
        })
      ),
    readImage: async (key) => stored.get(key) ?? null,
    writeImage: async (input) => {
      if (options?.failWrite) throw new Error("upload failed");
      if (
        options?.failWriteAfter != null &&
        imageWrites.length >= options.failWriteAfter
      ) {
        throw new Error("upload failed");
      }
      imageWrites.push({ kind: input.kind, bytes: input.bytes });
      return `${input.kind}-ported-${imageWrites.length}.png`;
    },
    deleteImage: async (key) => {
      deletedImages.push(key);
    },
    insertImportedCharacter: async (draft) => {
      if (options?.failInsert) throw new Error("insert failed");
      inserts.push(structuredClone(draft));
    },
  };
  return { gateway, inserts, imageWrites, deletedImages };
}

describe("character port", () => {
  it("round-trips the sheet, official ids, holdings, and leaves game state behind", async () => {
    const { gateway, inserts, imageWrites } = createGateway(officialSource());
    const file = await exportCharacterPort("char-1", gateway);
    expect(file).not.toBeNull();
    expect(file?.version).toBe(2);
    expect(file?.inventory.some((row) => "quantity" in row)).toBe(false);
    const exportedPacks = file?.inventory.filter(
      (row) => row.recordId === "item-pack"
    );
    expect(exportedPacks?.map((row) => row.equipSlots)).toEqual([["BODY"], []]);
    expect(exportedPacks?.[0]?.localId).toBe("hold-carried");
    expect(new Set(file?.inventory.map((row) => row.localId)).size).toBe(
      file?.inventory.length
    );
    const encoded = JSON.stringify(file);
    expect(encoded).not.toContain("game-left-behind");
    expect(encoded).not.toContain("npc-left-behind");
    expect(encoded).not.toContain("grant-left-behind");
    expect(encoded).not.toContain("owner-left-behind");
    expect(encoded).not.toContain("roll-left-behind");
    expect(encoded).not.toContain("initiative-left-behind");
    expect(encoded).not.toContain("stash-game-left-behind");
    expect(encoded).not.toContain("passenger-left-behind");
    expect(file?.paths[0]?.favouriteWeapon).toEqual({
      sourceType: "GLOBAL_ITEM",
      recordId: "item-rifle",
    });
    expect(file?.inventory.map((row) => row.recordId)).not.toContain(
      "item-rifle"
    );

    const imported = await importCharacterPort(file, "super-1", gateway);
    expect(inserts).toHaveLength(1);
    const draft = inserts[0];
    expect(draft?.characterId).toBe(imported.characterId);
    expect(draft?.ownerUserId).toBe("super-1");
    expect(draft?.sheet.generalInformation.name).toBe("Ada");
    expect(draft?.sheet.generalInformation.surname).toBe("Lovelace");
    expect(draft?.sheet.notes).toEqual(["keep-this-note"]);
    expect(draft?.sheet.health.status).toBe("DECEASED");
    expect(draft?.sheet.health.deathSaves).toEqual({
      failures: 1,
      successes: 2,
    });
    expect(draft?.sheet.learnedSkills.specialSkills).toEqual(["Astrogation"]);
    expect(draft?.sheet.combatInformation.reactionsRemaining).toBe(1);
    expect(draft?.wallet).toEqual([
      { currencyId: "currency-conf", quantity: 12 },
    ]);
    expect(draft?.paths).toEqual([
      {
        pathId: "path-soldier",
        rank: 3,
        favouriteWeaponSourceType: "GLOBAL_ITEM",
        favouriteWeaponItemId: "item-rifle",
      },
    ]);
    expect(draft?.features).toEqual([{ featureId: "feature-aim", grade: 2 }]);
    expect(draft?.sheet.generalInformation.avatarKey).toMatch(
      /^characters-ported-/
    );
    expect(draft?.sheet.generalInformation.avatarKey).not.toBe(
      "characters-ada.png"
    );
    expect(imageWrites[0]).toEqual({ kind: "characters", bytes: PORTRAIT });

    const packs = draft?.inventory.filter(
      (row) => row.recordId === "item-pack"
    );
    expect(packs).toHaveLength(2);
    expect(packs?.[0]).toMatchObject({
      sourceType: "GLOBAL_ITEM",
      isEquipped: true,
      equipSlots: ["BODY"],
      itemLocation: "Dock seven",
    });
    expect(packs?.[1]).toMatchObject({
      sourceType: "GLOBAL_ITEM",
      isEquipped: false,
      equipSlots: [],
      itemLocation: "Dock seven",
    });
    expect(packs?.[0]?.id).not.toBe(packs?.[1]?.id);
    expect(draft?.inventory.some((row) => "quantity" in row)).toBe(false);
    const vehicle = draft?.vehicles[0];
    const cargo = draft?.inventory.find(
      (row) => row.recordId === "item-ration"
    );
    const mounted = draft?.inventory.find(
      (row) => row.recordId === "item-cannon"
    );
    const installed = draft?.inventory.find(
      (row) => row.recordId === "item-sensor"
    );
    expect(vehicle?.recordId).toBe("vehicle-skiff");
    expect(vehicle?.currentHp).toBe(18);
    expect(draft?.activeVehicleCharacterId).toBe(vehicle?.id);
    expect(cargo?.itemLocation).toBe(`vehicle:${vehicle?.id}`);
    expect(mounted?.itemLocation).toBe(`vehicle-mounted:${vehicle?.id}`);
    expect(draft?.mounts).toEqual([
      {
        vehicleCharacterId: vehicle?.id,
        itemCharacterId: mounted?.id,
        mountSlot: "hood",
      },
    ]);
    const bot = draft?.bots[0];
    expect(bot?.recordId).toBe("bot-scout");
    expect(bot?.reactionsRemaining).toBe(1);
    expect(installed?.itemLocation).toBe(`bot-installed:${bot?.id}`);
    expect(draft?.installs).toEqual([
      { botCharacterId: bot?.id, itemCharacterId: installed?.id },
    ]);
    expect(JSON.stringify(draft)).not.toContain("game-left-behind");
    expect(JSON.stringify(draft)).not.toContain("owner-left-behind");
  });

  it("names every missing Official id and writes nothing", async () => {
    const source = officialSource();
    source.wallet = [{ currencyId: "currency-gone", quantity: 4 }];
    source.inventory = [
      {
        id: "hold-missing",
        sourceType: "GLOBAL_ITEM",
        itemId: "item-gone",
      },
    ];
    source.vehicles = [];
    source.bots = [];
    source.mounts = [];
    source.installs = [];
    source.activeVehicleCharacterId = null;
    const { gateway, inserts, imageWrites } = createGateway(source, {
      missing: ["currency-gone", "item-gone"],
    });
    const file = await exportCharacterPort("char-1", gateway);
    await expect(importCharacterPort(file, "super-1", gateway)).rejects.toThrow(
      CharacterPortError
    );
    await expect(importCharacterPort(file, "super-1", gateway)).rejects.toThrow(
      /currency-gone/
    );
    await expect(importCharacterPort(file, "super-1", gateway)).rejects.toThrow(
      /item-gone/
    );
    expect(inserts).toHaveLength(0);
    expect(imageWrites).toHaveLength(0);
  });

  it("recreates unique items, vehicles, and bots for the importer, including a favourite that is not held", async () => {
    const source: CharacterPortSource = {
      sheet: sheet(null),
      paths: [
        {
          pathId: "path-soldier",
          rank: 2,
          favouriteWeaponSourceType: "UNIQUE_ITEM",
          favouriteWeaponItemId: "unique-sidearm",
        },
      ],
      inventory: [
        {
          id: "hold-blade",
          sourceType: "UNIQUE_ITEM",
          itemId: "unique-blade",
        },
      ],
      vehicles: [
        {
          id: "hold-hull",
          sourceType: "UNIQUE_VEHICLE",
          vehicleId: "unique-hull",
          currentHp: 10,
        },
      ],
      bots: [
        {
          id: "hold-bot",
          sourceType: "UNIQUE",
          botId: "unique-bot",
          currentHp: 4,
        },
      ],
      uniqueItems: [
        {
          id: "unique-blade",
          sourceType: "GLOBAL_ITEM",
          itemId: "item-sword",
          nameOverride: "Ada's blade",
          imageKeyOverride: "items-sword.png",
        },
        {
          id: "unique-sidearm",
          sourceType: "GLOBAL_ITEM",
          itemId: "item-pistol",
          nameOverride: "Pocket pistol",
          imageKeyOverride: "items-pistol.png",
        },
      ],
      uniqueVehicles: [
        {
          id: "unique-hull",
          sourceType: "GLOBAL_VEHICLE",
          vehicleId: "vehicle-skiff",
          nameOverride: "Ada's skiff",
          imageKeyOverride: "unique_vehicles-hull.png",
        },
      ],
      uniqueBots: [
        {
          id: "unique-bot",
          sourceType: "OFFICIAL",
          botId: "bot-scout",
          nameOverride: "Ada's scout",
          imageKeyOverride: "unique_bots-face.png",
        },
      ],
    };
    const { gateway, inserts } = createGateway(source);
    const file = await exportCharacterPort("char-1", gateway);
    await importCharacterPort(file, "super-1", gateway);
    const draft = inserts[0];
    const blade = draft?.uniqueItems.find(
      (item) => item.nameOverride === "Ada's blade"
    );
    const sidearm = draft?.uniqueItems.find(
      (item) => item.nameOverride === "Pocket pistol"
    );
    const hull = draft?.uniqueVehicles[0];
    const bot = draft?.uniqueBots[0];
    expect(blade).toMatchObject({
      sourceType: "GLOBAL_ITEM",
      itemId: "item-sword",
      imageKeyOverride: "items-sword.png",
      ownerUserId: "super-1",
      gameId: null,
    });
    expect(blade?.id).not.toBe("unique-blade");
    expect(sidearm).toMatchObject({
      sourceType: "GLOBAL_ITEM",
      itemId: "item-pistol",
      ownerUserId: "super-1",
      gameId: null,
    });
    expect(draft?.inventory.map((row) => row.recordId)).toEqual([blade?.id]);
    expect(draft?.inventory.map((row) => row.recordId)).not.toContain(
      sidearm?.id
    );
    expect(draft?.paths[0]).toMatchObject({
      favouriteWeaponSourceType: "UNIQUE_ITEM",
      favouriteWeaponItemId: sidearm?.id,
    });
    expect(hull).toMatchObject({
      sourceType: "GLOBAL_VEHICLE",
      vehicleId: "vehicle-skiff",
      nameOverride: "Ada's skiff",
      ownerUserId: "super-1",
      gameId: null,
    });
    expect(hull?.imageKeyOverride).toMatch(/^unique_vehicles-ported-/);
    expect(hull?.id).not.toBe("unique-hull");
    expect(draft?.vehicles[0]?.recordId).toBe(hull?.id);
    expect(bot).toMatchObject({
      sourceType: "OFFICIAL",
      botId: "bot-scout",
      nameOverride: "Ada's scout",
      ownerUserId: "super-1",
      gameId: null,
    });
    expect(bot?.imageKeyOverride).toMatch(/^unique_bots-ported-/);
    expect(draft?.bots[0]?.recordId).toBe(bot?.id);
  });

  it("recreates a custom holding and a custom favourite weapon as unique standalones with no game", async () => {
    const source: CharacterPortSource = {
      sheet: sheet(null),
      paths: [
        {
          pathId: "path-soldier",
          rank: 1,
          favouriteWeaponSourceType: "CUSTOM_ITEM",
          favouriteWeaponItemId: "custom-rifle",
        },
      ],
      inventory: [
        {
          id: "hold-pack",
          sourceType: "CUSTOM_ITEM",
          itemId: "custom-pack",
        },
      ],
      vehicles: [
        {
          id: "hold-van",
          sourceType: "CUSTOM_VEHICLE",
          vehicleId: "custom-van",
          currentHp: 20,
        },
      ],
      bots: [
        {
          id: "hold-drone",
          sourceType: "CUSTOM",
          botId: "custom-drone",
          currentHp: 5,
        },
      ],
      customItems: [
        {
          id: "custom-pack",
          name: "Field pack",
          type: "GENERAL_ITEM",
          weight: 2,
          imageKey: "custom_items-pack.png",
          description: "Canvas pack",
        },
        {
          id: "custom-rifle",
          name: "Campaign rifle",
          type: "WEAPON",
          weight: 4,
          imageKey: "custom_items-rifle.png",
          description: "A long gun",
          attackRoll: ["RANGE"],
          damage: { damageType: ["BULLET"], diceType: 10, numberOfDice: 2 },
        },
      ],
      customVehicles: [
        {
          id: "custom-van",
          name: "Campaign van",
          maxHp: 40,
          imageKey: null,
        },
      ],
      customBots: [
        {
          id: "custom-drone",
          name: "Campaign drone",
          maxHp: 9,
          description: "A flyer",
        },
      ],
    };
    const { gateway, inserts } = createGateway(source);
    const file = await exportCharacterPort("char-1", gateway);
    await importCharacterPort(file, "super-1", gateway);
    const draft = inserts[0];
    const pack = draft?.uniqueItems.find(
      (item) => item.nameOverride === "Field pack"
    );
    const rifle = draft?.uniqueItems.find(
      (item) => item.nameOverride === "Campaign rifle"
    );
    expect(pack).toMatchObject({
      sourceType: "STANDALONE",
      itemId: null,
      itemType: "GENERAL_ITEM",
      weightOverride: 2,
      descriptionOverride: "Canvas pack",
      ownerUserId: "super-1",
      gameId: null,
    });
    expect(pack?.imageKeyOverride).toMatch(/^unique_items-ported-/);
    expect(rifle).toMatchObject({
      sourceType: "STANDALONE",
      itemId: null,
      itemType: "WEAPON",
      weightOverride: 4,
      descriptionOverride: "A long gun",
      attackRollOverride: ["RANGE"],
      damageOverride: { damageType: ["BULLET"], diceType: 10, numberOfDice: 2 },
      ownerUserId: "super-1",
      gameId: null,
    });
    expect(draft?.inventory.map((row) => row.recordId)).toEqual([pack?.id]);
    expect(draft?.paths[0]?.favouriteWeaponItemId).toBe(rifle?.id);
    expect(draft?.paths[0]?.favouriteWeaponSourceType).toBe("UNIQUE_ITEM");
    expect(draft?.uniqueVehicles[0]).toMatchObject({
      sourceType: "STANDALONE",
      vehicleId: null,
      nameOverride: "Campaign van",
      maxHpOverride: 40,
      ownerUserId: "super-1",
      gameId: null,
    });
    expect(draft?.vehicles[0]?.recordId).toBe(draft?.uniqueVehicles[0]?.id);
    expect(draft?.uniqueBots[0]).toMatchObject({
      sourceType: "STANDALONE",
      botId: null,
      nameOverride: "Campaign drone",
      maxHpOverride: 9,
      descriptionOverride: "A flyer",
      ownerUserId: "super-1",
      gameId: null,
    });
    expect(draft?.bots[0]?.recordId).toBe(draft?.uniqueBots[0]?.id);
    expect(JSON.stringify(draft)).not.toContain("custom-pack");
    expect(JSON.stringify(draft)).not.toContain("custom-rifle");
  });

  it("writes no character when an image cannot be stored", async () => {
    const { gateway, inserts, deletedImages } = createGateway(
      officialSource(),
      {
        failWrite: true,
      }
    );
    const file = await exportCharacterPort("char-1", gateway);
    await expect(importCharacterPort(file, "super-1", gateway)).rejects.toThrow(
      /Could not store a character image/
    );
    expect(inserts).toHaveLength(0);
    expect(deletedImages).toEqual([]);
  });

  it("removes images already stored when a later image cannot be stored", async () => {
    const source = officialSource();
    source.uniqueItems = [
      {
        id: "unique-bracelet",
        sourceType: "STANDALONE",
        nameOverride: "Bracelet",
        imageKeyOverride: "unique_items-bracelet.png",
      },
    ];
    source.inventory = [
      ...(source.inventory ?? []),
      {
        id: "hold-bracelet",
        sourceType: "STANDALONE",
        itemId: "unique-bracelet",
      },
    ];
    const { gateway, inserts, deletedImages } = createGateway(source, {
      failWriteAfter: 1,
    });
    const file = await exportCharacterPort("char-1", gateway);
    await expect(importCharacterPort(file, "super-1", gateway)).rejects.toThrow(
      /Could not store a character image/
    );
    expect(inserts).toHaveLength(0);
    expect(deletedImages).toEqual(["characters-ported-1.png"]);
  });

  it("removes stored images when the character cannot be saved", async () => {
    const { gateway, inserts, deletedImages } = createGateway(
      officialSource(),
      {
        failInsert: true,
      }
    );
    const file = await exportCharacterPort("char-1", gateway);
    await expect(importCharacterPort(file, "super-1", gateway)).rejects.toThrow(
      /insert failed/
    );
    expect(inserts).toHaveLength(0);
    expect(deletedImages).toEqual(["characters-ported-1.png"]);
  });

  it("creates another character on a second import and leaves the first unchanged", async () => {
    const { gateway, inserts } = createGateway(officialSource());
    const file = await exportCharacterPort("char-1", gateway);
    const first = await importCharacterPort(file, "super-1", gateway);
    const firstDraft = structuredClone(inserts[0]);
    const second = await importCharacterPort(file, "super-1", gateway);
    expect(second.characterId).not.toBe(first.characterId);
    expect(inserts[0]).toEqual(firstDraft);
    expect(inserts[1]?.characterId).toBe(second.characterId);
    expect(inserts[1]?.ownerUserId).toBe("super-1");
  });

  it("imports a version 1 stack as one holding per copy, sharing charges, slots, and mounts", async () => {
    const source: CharacterPortSource = {
      sheet: sheet(null),
      inventory: [
        {
          id: "hold-grenades",
          sourceType: "GLOBAL_ITEM",
          itemId: "item-grenade",
        },
        {
          id: "hold-cannons",
          sourceType: "GLOBAL_ITEM",
          itemId: "item-cannon",
          itemLocation: "vehicle-mounted:veh-hold",
        },
        { id: "hold-rigs", sourceType: "STANDALONE", itemId: "unique-rig" },
        {
          id: "hold-harnesses",
          sourceType: "UNIQUE_ITEM",
          itemId: "unique-harness",
          itemLocation: "bot-installed:bot-hold",
        },
      ],
      vehicles: [
        {
          id: "veh-hold",
          sourceType: "GLOBAL_VEHICLE",
          vehicleId: "vehicle-skiff",
          currentHp: 18,
        },
      ],
      bots: [
        {
          id: "bot-hold",
          sourceType: "OFFICIAL",
          botId: "bot-scout",
          currentHp: 6,
        },
      ],
      mounts: [
        {
          vehicleCharacterId: "veh-hold",
          itemCharacterId: "hold-cannons",
          mountSlot: "hood",
        },
      ],
      installs: [
        { botCharacterId: "bot-hold", itemCharacterId: "hold-harnesses" },
      ],
      uniqueItems: [
        {
          id: "unique-rig",
          sourceType: "STANDALONE",
          nameOverride: "Rig",
          equipSlotTypesOverride: ["HAND", "BODY"],
        },
        {
          id: "unique-harness",
          sourceType: "GLOBAL_ITEM",
          itemId: "item-harness",
          nameOverride: "Harness",
        },
      ],
    };
    const { gateway, inserts } = createGateway(source);
    const exported = await exportCharacterPort("char-1", gateway);
    const versionOne = {
      ...exported,
      version: 1,
      inventory: exported?.inventory.map((row) => {
        if (row.recordId === "item-grenade") {
          return {
            ...row,
            quantity: 3,
            currentUses: 7,
            isEquipped: true,
            equipSlots: ["HAND", "HAND"],
          };
        }
        if (row.localId === "hold-rigs" || row.localId === "hold-harnesses") {
          return {
            ...row,
            quantity: 2,
            isEquipped: true,
            equipSlots: ["HAND", "BODY", "HAND", "BODY"],
          };
        }
        return { ...row, quantity: row.recordId === "item-cannon" ? 2 : 1 };
      }),
    };

    await importCharacterPort(versionOne, "super-1", gateway);
    const draft = inserts[0];
    const grenades = draft?.inventory.filter(
      (row) => row.recordId === "item-grenade"
    );
    expect(grenades?.map((row) => row.currentUses)).toEqual([3, 2, 2]);
    expect(grenades?.map((row) => row.equipSlots)).toEqual([
      ["HAND"],
      ["HAND"],
      [],
    ]);
    expect(grenades?.map((row) => row.isEquipped)).toEqual([true, true, false]);
    expect(new Set(grenades?.map((row) => row.id)).size).toBe(3);

    const vehicleId = draft?.vehicles[0]?.id;
    const cannons = draft?.inventory.filter(
      (row) => row.recordId === "item-cannon"
    );
    expect(cannons?.map((row) => row.itemLocation)).toEqual([
      `vehicle-mounted:${vehicleId}`,
      `vehicle-mounted:${vehicleId}`,
    ]);
    expect(draft?.mounts).toEqual(
      cannons?.map((cannon) => ({
        vehicleCharacterId: vehicleId,
        itemCharacterId: cannon.id,
        mountSlot: "hood",
      }))
    );

    const holdingsOf = (name: string) => {
      const unique = draft?.uniqueItems.find(
        (item) => item.nameOverride === name
      );
      return draft?.inventory.filter((row) => row.recordId === unique?.id);
    };
    const rigs = holdingsOf("Rig");
    expect(rigs?.map((row) => row.equipSlots)).toEqual([
      ["HAND", "BODY"],
      ["HAND", "BODY"],
    ]);
    const harnesses = holdingsOf("Harness");
    expect(harnesses?.map((row) => row.equipSlots)).toEqual([
      ["HAND", "BODY"],
      ["HAND", "BODY"],
    ]);
    const botId = draft?.bots[0]?.id;
    expect(draft?.installs).toEqual(
      harnesses?.map((harness) => ({
        botCharacterId: botId,
        itemCharacterId: harness.id,
      }))
    );
  });

  it("rejects a character port version it does not know and writes nothing", async () => {
    const { gateway, inserts } = createGateway(officialSource());
    const file = await exportCharacterPort("char-1", gateway);
    await expect(
      importCharacterPort({ ...file, version: 3 }, "super-1", gateway)
    ).rejects.toThrow(/Character port file is not valid\. version:/);
    expect(inserts).toHaveLength(0);
  });

  it("rejects a file that is not a character port and writes nothing", async () => {
    const { gateway, inserts } = createGateway(officialSource());
    await expect(
      importCharacterPort({ kind: "nope" }, "super-1", gateway)
    ).rejects.toThrow(/Character port file is not valid\. kind:/);
    expect(inserts).toHaveLength(0);
  });
});
