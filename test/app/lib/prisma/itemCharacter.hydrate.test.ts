import type { ItemCharacter, UniqueItem } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const itemFindUnique = vi.fn();
const itemFindMany = vi.fn();
const customItemFindUnique = vi.fn();
const customItemFindMany = vi.fn();
const uniqueItemFindUnique = vi.fn();
const uniqueItemFindMany = vi.fn();

vi.mock("@/app/lib/prisma/client", () => ({
  prisma: {
    item: {
      findUnique: (...args: unknown[]) => itemFindUnique(...args),
      findMany: (...args: unknown[]) => itemFindMany(...args),
    },
    customItem: {
      findUnique: (...args: unknown[]) => customItemFindUnique(...args),
      findMany: (...args: unknown[]) => customItemFindMany(...args),
    },
    uniqueItem: {
      findUnique: (...args: unknown[]) => uniqueItemFindUnique(...args),
      findMany: (...args: unknown[]) => uniqueItemFindMany(...args),
    },
  },
}));

const GRENADE_ID = "grenade-1";
const UNIQUE_ID = "unique-1";
const UNIQUE_TEMPLATE_ID = "rifle-1";

function holding(
  overrides: Pick<ItemCharacter, "id" | "sourceType" | "itemId">
): ItemCharacter {
  return {
    characterId: "char-1",
    quantity: 1,
    currentUses: 0,
    isEquipped: false,
    equipSlots: [],
    botEquipSlots: [],
    customName: null,
    status: "FUNCTIONAL",
    itemLocation: "carried",
    stashGameId: null,
    ...overrides,
  };
}

function officialItem(id: string, name: string) {
  return {
    id,
    name,
    type: "GENERAL_ITEM",
    accessType: "PLAYER",
    weight: 0.4,
    description: "",
    confCost: 10,
    modifiesAttribute: null,
    modifiesSkill: null,
  };
}

function uniqueRifle(): UniqueItem {
  return {
    id: UNIQUE_ID,
    ownerUserId: "owner-1",
    gameId: null,
    sourceType: "GLOBAL_ITEM",
    itemId: UNIQUE_TEMPLATE_ID,
    itemType: null,
    attackRollOverride: [],
    attackMeleeBonusOverride: null,
    attackRangeBonusOverride: null,
    attackThrowBonusOverride: null,
    defenceMeleeBonusOverride: null,
    defenceRangeBonusOverride: null,
    gridAttackBonusOverride: null,
    gridDefenceBonusOverride: null,
    effectiveRangeOverride: null,
    maxRangeOverride: null,
    confCostOverride: null,
    costInfoOverride: null,
    damageOverride: null,
    descriptionOverride: null,
    imageKeyOverride: null,
    nameOverride: "Lucky rifle",
    usageOverride: null,
    weightOverride: null,
    notesOverride: null,
    specialTag: null,
    equippableOverride: null,
    equipSlotTypesOverride: null,
    equipSlotCostOverride: null,
    vehicleMountableOverride: null,
    botInstallableOverride: null,
    botActionsOverride: null,
    maxUsesOverride: null,
    modifiesAttributeOverride: null,
    modifiesSkillOverride: null,
    attributeModOverride: null,
    skillModOverride: null,
    isSpeedAlteredOverride: null,
  } as UniqueItem;
}

function idsRequested(
  findUnique: ReturnType<typeof vi.fn>,
  findMany: ReturnType<typeof vi.fn>
): string[] {
  const ids: string[] = [];
  for (const [args] of findUnique.mock.calls) {
    const id = (args as { where?: { id?: string } } | undefined)?.where?.id;
    if (typeof id === "string") ids.push(id);
  }
  for (const [args] of findMany.mock.calls) {
    const listed = (args as { where?: { id?: { in?: string[] } } } | undefined)
      ?.where?.id?.in;
    if (Array.isArray(listed)) ids.push(...listed);
  }
  return ids;
}

function lookupCount(ids: string[], id: string): number {
  return ids.filter((requested) => requested === id).length;
}

describe("hydrateItemCharacters", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const grenade = officialItem(GRENADE_ID, "Grenade");
    const rifle = officialItem(UNIQUE_TEMPLATE_ID, "Rifle");
    const unique = uniqueRifle();

    itemFindUnique.mockImplementation(
      async (args: { where: { id: string } }) => {
        if (args.where.id === GRENADE_ID) return grenade;
        if (args.where.id === UNIQUE_TEMPLATE_ID) return rifle;
        return null;
      }
    );
    itemFindMany.mockImplementation(
      async (args: { where?: { id?: { in?: string[] } } }) => {
        const ids = args.where?.id?.in ?? [];
        return [grenade, rifle].filter((row) => ids.includes(row.id));
      }
    );
    uniqueItemFindUnique.mockImplementation(
      async (args: { where: { id: string } }) =>
        args.where.id === UNIQUE_ID ? unique : null
    );
    uniqueItemFindMany.mockImplementation(
      async (args: { where?: { id?: { in?: string[] } } }) => {
        const ids = args.where?.id?.in ?? [];
        return ids.includes(UNIQUE_ID) ? [unique] : [];
      }
    );
    customItemFindUnique.mockResolvedValue(null);
    customItemFindMany.mockResolvedValue([]);
  });

  it("resolves each copy of one item and a unique item, looking up each distinct item once", async () => {
    const { hydrateItemCharacters } =
      await import("@/app/lib/prisma/itemCharacter");

    const hydrated = await hydrateItemCharacters([
      holding({ id: "h-1", sourceType: "GLOBAL_ITEM", itemId: GRENADE_ID }),
      holding({ id: "h-2", sourceType: "GLOBAL_ITEM", itemId: GRENADE_ID }),
      holding({ id: "h-3", sourceType: "GLOBAL_ITEM", itemId: GRENADE_ID }),
      holding({ id: "h-u", sourceType: "UNIQUE_ITEM", itemId: UNIQUE_ID }),
    ]);

    expect(hydrated.map((row) => row.item?.name)).toEqual([
      "Grenade",
      "Grenade",
      "Grenade",
      "Lucky rifle",
    ]);
    expect(hydrated[3]?.item).toMatchObject({
      name: "Lucky rifle",
      _resolvedFrom: "UNIQUE_ITEM",
      _uniqueItemId: UNIQUE_ID,
    });

    const officialLookups = idsRequested(itemFindUnique, itemFindMany);
    const uniqueLookups = idsRequested(
      uniqueItemFindUnique,
      uniqueItemFindMany
    );
    expect(lookupCount(officialLookups, GRENADE_ID)).toBe(1);
    expect(lookupCount(uniqueLookups, UNIQUE_ID)).toBe(1);
    expect(lookupCount(officialLookups, UNIQUE_TEMPLATE_ID)).toBe(1);
  });

  it("resolves a unique holding from its overrides when the template is missing", async () => {
    uniqueItemFindMany.mockResolvedValue([uniqueRifle()]);
    itemFindMany.mockResolvedValue([]);

    const { hydrateItemCharacters } =
      await import("@/app/lib/prisma/itemCharacter");

    const hydrated = await hydrateItemCharacters([
      holding({ id: "h-u", sourceType: "UNIQUE_ITEM", itemId: UNIQUE_ID }),
    ]);

    expect(hydrated[0]?.item).toMatchObject({
      id: UNIQUE_ID,
      name: "Lucky rifle",
      _resolvedFrom: "UNIQUE_ITEM",
      _uniqueItemId: UNIQUE_ID,
    });
  });

  it("keeps unresolved holdings with a null item", async () => {
    itemFindUnique.mockResolvedValue(null);
    itemFindMany.mockResolvedValue([]);
    uniqueItemFindUnique.mockResolvedValue(null);
    uniqueItemFindMany.mockResolvedValue([]);

    const { hydrateItemCharacters } =
      await import("@/app/lib/prisma/itemCharacter");

    const hydrated = await hydrateItemCharacters([
      holding({ id: "h-missing", sourceType: "GLOBAL_ITEM", itemId: "gone" }),
      holding({
        id: "h-missing-2",
        sourceType: "GLOBAL_ITEM",
        itemId: "gone",
      }),
    ]);

    expect(hydrated.map((row) => row.item)).toEqual([null, null]);
    expect(
      lookupCount(idsRequested(itemFindUnique, itemFindMany), "gone")
    ).toBe(1);
  });
});
