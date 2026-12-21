import type { ItemCharacter } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  botItemLocation,
  vehicleCargoItemLocation,
} from "@/app/lib/constants/inventory";

const characterFindUnique = vi.fn();
const characterFindMany = vi.fn();
const itemFindMany = vi.fn();
const itemFindUnique = vi.fn();
const customItemFindMany = vi.fn();
const uniqueItemFindMany = vi.fn();
const itemCharacterFindMany = vi.fn();
const vehicleMountedItemFindMany = vi.fn();
const vehicleFindUnique = vi.fn();
const botFindMany = vi.fn();

vi.mock("@/app/lib/prisma/client", () => ({
  prisma: {
    character: {
      findUnique: (...args: unknown[]) => characterFindUnique(...args),
      findMany: (...args: unknown[]) => characterFindMany(...args),
    },
    item: {
      findMany: (...args: unknown[]) => itemFindMany(...args),
      findUnique: (...args: unknown[]) => itemFindUnique(...args),
    },
    customItem: {
      findMany: (...args: unknown[]) => customItemFindMany(...args),
      findUnique: vi.fn(),
    },
    uniqueItem: {
      findMany: (...args: unknown[]) => uniqueItemFindMany(...args),
      findUnique: vi.fn(),
    },
    itemCharacter: {
      findMany: (...args: unknown[]) => itemCharacterFindMany(...args),
    },
    vehicleMountedItem: {
      findMany: (...args: unknown[]) => vehicleMountedItemFindMany(...args),
    },
    vehicle: {
      findUnique: (...args: unknown[]) => vehicleFindUnique(...args),
    },
    bot: {
      findMany: (...args: unknown[]) => botFindMany(...args),
    },
  },
}));

const GRENADE_ID = "grenade-1";
const CHAR_ID = "char-1";
const VEHICLE_HOLDING_ID = "veh-hold-1";
const BOT_HOLDING_ID = "bot-hold-1";

function holding(
  overrides: Pick<ItemCharacter, "id" | "itemLocation">
): ItemCharacter {
  return {
    characterId: CHAR_ID,
    sourceType: "GLOBAL_ITEM",
    itemId: GRENADE_ID,
    currentUses: 0,
    isEquipped: false,
    equipSlots: [],
    botEquipSlots: [],
    customName: null,
    status: "FUNCTIONAL",
    stashGameId: null,
    ...overrides,
  };
}

function idsFromFindMany(findMany: ReturnType<typeof vi.fn>): string[] {
  const ids: string[] = [];
  for (const [args] of findMany.mock.calls) {
    const listed = (args as { where?: { id?: { in?: string[] } } } | undefined)
      ?.where?.id?.in;
    if (Array.isArray(listed)) ids.push(...listed);
  }
  return ids;
}

describe("getCharacter", () => {
  const inventory = [
    holding({ id: "h-1", itemLocation: "carried" }),
    holding({ id: "h-2", itemLocation: "carried" }),
    holding({ id: "h-3", itemLocation: "carried" }),
    holding({
      id: "h-cargo",
      itemLocation: vehicleCargoItemLocation(VEHICLE_HOLDING_ID),
    }),
    holding({
      id: "h-bot",
      itemLocation: botItemLocation("cargo", BOT_HOLDING_ID),
    }),
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    const grenade = {
      id: GRENADE_ID,
      name: "Grenade",
      type: "GENERAL_ITEM",
      accessType: "PLAYER",
      weight: 0.4,
      description: "",
      confCost: 10,
      modifiesAttribute: null,
      modifiesSkill: null,
    };

    characterFindUnique.mockResolvedValue({
      id: CHAR_ID,
      activeVehicleCharacterId: null,
      wallet: [],
      inventory,
      vehicles: [
        {
          id: VEHICLE_HOLDING_ID,
          characterId: CHAR_ID,
          sourceType: "GLOBAL_VEHICLE",
          vehicleId: "veh-1",
          customName: null,
          currentHp: 10,
          maxHpBonus: 0,
          isBeyondRepair: false,
          parkedAt: null,
          notes: null,
          passengerCharacterIds: [],
          createdAt: new Date("2026-01-01"),
          updatedAt: new Date("2026-01-01"),
        },
      ],
      bots: [
        {
          id: BOT_HOLDING_ID,
          characterId: CHAR_ID,
          botId: "bot-1",
          sourceType: "OFFICIAL",
          customName: null,
          currentHp: 8,
          maxHpBonus: 0,
          notes: null,
        },
      ],
      games: [],
      paths: [],
      features: [],
      notes: [],
    });
    characterFindMany.mockResolvedValue([
      { id: CHAR_ID, activeVehicleCharacterId: null },
    ]);
    itemFindMany.mockImplementation(
      async (args: { where?: { id?: { in?: string[] } } }) => {
        const ids = args.where?.id?.in ?? [];
        return ids.includes(GRENADE_ID) ? [grenade] : [];
      }
    );
    itemFindUnique.mockImplementation(
      async (args: { where: { id: string } }) =>
        args.where.id === GRENADE_ID ? grenade : null
    );
    customItemFindMany.mockResolvedValue([]);
    uniqueItemFindMany.mockResolvedValue([]);
    itemCharacterFindMany.mockImplementation(
      async (args: {
        where?: {
          id?: { in?: string[] };
          characterId?: string | { in?: string[] };
          itemLocation?: string;
        };
      }) => {
        const where = args.where ?? {};
        return inventory.filter((row) => {
          if (where.id?.in && !where.id.in.includes(row.id)) return false;
          if (typeof where.characterId === "string") {
            if (row.characterId !== where.characterId) return false;
          }
          if (
            where.characterId &&
            typeof where.characterId === "object" &&
            where.characterId.in &&
            !where.characterId.in.includes(row.characterId)
          ) {
            return false;
          }
          if (where.itemLocation && row.itemLocation !== where.itemLocation) {
            return false;
          }
          return true;
        });
      }
    );
    vehicleMountedItemFindMany.mockResolvedValue([]);
    vehicleFindUnique.mockResolvedValue({
      id: "veh-1",
      accessType: "PLAYER",
      name: "Hauler",
      brand: null,
      year: null,
      imageKey: null,
      confCost: 1000,
      costInfo: null,
      description: "A truck",
      notes: null,
      maxHp: 12,
      travelSpeedKmh: 80,
      combatSpeedMetres: 12,
      manoeuvrability: 1,
      acceleration: 1,
      weight: null,
      heightMetres: null,
      maxCargoWeightKg: null,
      maxMountedItems: null,
      maxPassengers: 1,
      locomotionModes: ["LAND"],
      vehicleSizeCategory: "LIGHT",
    });
    botFindMany.mockResolvedValue([
      {
        id: "bot-1",
        accessType: "PLAYER",
        name: "Loader",
        imageKey: null,
        description: "A hauler frame.",
        confCost: 40,
        usage: null,
        notes: null,
        maxHp: 12,
        maxCargoWeightKg: null,
        maxInstalledItems: null,
        speed: 8,
        maxCarryWeight: 100,
        heightMetres: null,
        weight: null,
      },
    ]);
  });

  it("resolves each distinct item once across inventory, vehicle cargo, and bot placements", async () => {
    const { getCharacter } = await import("@/app/lib/prisma/character");
    const character = await getCharacter(CHAR_ID);

    expect(character?.inventory.map((row) => row.item?.name)).toEqual([
      "Grenade",
      "Grenade",
      "Grenade",
      "Grenade",
      "Grenade",
    ]);
    expect(character?.vehicles[0]?.cargoItems[0]?.item?.name).toBe("Grenade");
    expect(character?.vehicles[0]?.cargoItems[0]?.weightKg).toBe(0.4);
    expect(character?.vehicles[0]?.cargoItems).toHaveLength(1);
    expect(character?.bots[0]?.cargoItems[0]?.item?.name).toBe("Grenade");
    expect(character?.bots[0]?.cargoItems[0]?.weightKg).toBe(0.4);
    expect(character?.bots[0]?.cargoItems).toHaveLength(1);

    const grenadeLookups = [
      ...idsFromFindMany(itemFindMany),
      ...itemFindUnique.mock.calls
        .map(([args]) => (args as { where?: { id?: string } }).where?.id)
        .filter((id): id is string => typeof id === "string"),
    ].filter((id) => id === GRENADE_ID);

    expect(grenadeLookups).toHaveLength(1);
  });
});
