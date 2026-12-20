type ItemSourceType = "GLOBAL_ITEM" | "CUSTOM_ITEM" | "UNIQUE_ITEM";

export type StoredItemHolding = {
  id: string;
  characterId: string;
  sourceType: ItemSourceType;
  itemId: string;
  quantity: number;
  currentUses: number;
  isEquipped: boolean;
  equipSlots: string[];
  botEquipSlots: string[];
  customName: string | null;
  status: string;
  itemLocation: string;
  stashGameId: string | null;
};

type StoredTemplate = { id: string; maxUses: number | null };

type StoredCustomItem = StoredTemplate & { gameId: string };

type StoredUniqueItem = {
  id: string;
  ownerUserId: string;
  gameId: string | null;
  sourceType: "GLOBAL_ITEM" | "CUSTOM_ITEM" | "STANDALONE";
  itemId: string | null;
  maxUsesOverride: number | null;
  holdingClaimedAt?: Date | null;
};

type HoldingCreate = Partial<Omit<StoredItemHolding, "id">> &
  Pick<StoredItemHolding, "characterId" | "sourceType" | "itemId">;

function matches(row: object, where: Record<string, unknown> = {}): boolean {
  return Object.entries(where).every(
    ([key, expected]) => (row as Record<string, unknown>)[key] === expected
  );
}

/**
 * In-memory item holdings and item templates behind `prisma`, for route
 * tests that check the holdings a call leaves behind.
 */
export function createItemHoldingStore() {
  const state = {
    holdings: [] as StoredItemHolding[],
    items: new Map<string, StoredTemplate>(),
    customItems: new Map<string, StoredCustomItem>(),
    uniqueItems: new Map<string, StoredUniqueItem>(),
  };
  let nextId = 1;
  let nextUniqueId = 1;

  function toHolding(data: HoldingCreate): StoredItemHolding {
    return {
      id: `ic-${nextId++}`,
      quantity: 1,
      currentUses: 0,
      isEquipped: false,
      equipSlots: [],
      botEquipSlots: [],
      customName: null,
      status: "FUNCTIONAL",
      itemLocation: "carried",
      stashGameId: null,
      ...data,
    };
  }

  const prisma = {
    itemCharacter: {
      findFirst: async (args: { where?: Record<string, unknown> }) =>
        state.holdings.find((row) => matches(row, args.where)) ?? null,
      findMany: async (args: { where?: Record<string, unknown> }) =>
        state.holdings.filter((row) => matches(row, args.where)),
      create: async (args: { data: HoldingCreate }) => {
        const row = toHolding(args.data);
        state.holdings.push(row);
        return row;
      },
      createMany: async (args: { data: HoldingCreate[] }) => {
        state.holdings.push(...args.data.map(toHolding));
        return { count: args.data.length };
      },
    },
    item: {
      findUnique: async (args: { where: { id: string } }) =>
        state.items.get(args.where.id) ?? null,
    },
    customItem: {
      findUnique: async (args: { where: { id: string } }) =>
        state.customItems.get(args.where.id) ?? null,
    },
    uniqueItem: {
      findUnique: async (args: { where: { id: string } }) =>
        state.uniqueItems.get(args.where.id) ?? null,
      create: async (args: {
        data: Partial<StoredUniqueItem> &
          Pick<StoredUniqueItem, "ownerUserId" | "sourceType">;
      }) => {
        const row: StoredUniqueItem = {
          id: `unique-${nextUniqueId++}`,
          gameId: null,
          itemId: null,
          maxUsesOverride: null,
          ...args.data,
        };
        state.uniqueItems.set(row.id, row);
        return row;
      },
      update: async (args: {
        where: { id: string };
        data: Partial<StoredUniqueItem>;
      }) => {
        const row = state.uniqueItems.get(args.where.id);
        if (!row) throw new Error(`Missing unique item ${args.where.id}`);
        const next = { ...row, ...args.data };
        state.uniqueItems.set(row.id, next);
        return next;
      },
    },
    /** Runs `fn` against this store and rolls its writes back when it throws. */
    $transaction: async <T>(fn: (tx: typeof prisma) => Promise<T>) => {
      const holdings = state.holdings.map((row) => ({ ...row }));
      const uniqueItems = new Map(state.uniqueItems);
      try {
        return await fn(prisma);
      } catch (error) {
        state.holdings = holdings;
        state.uniqueItems = uniqueItems;
        throw error;
      }
    },
  };

  return {
    state,
    prisma,
    reset() {
      state.holdings = [];
      state.items.clear();
      state.customItems.clear();
      state.uniqueItems.clear();
      nextId = 1;
      nextUniqueId = 1;
    },
    seedUniqueItem(
      data: Partial<StoredUniqueItem> & Pick<StoredUniqueItem, "id">
    ) {
      const row: StoredUniqueItem = {
        ownerUserId: "user-1",
        gameId: null,
        sourceType: "STANDALONE",
        itemId: null,
        maxUsesOverride: null,
        ...data,
      };
      state.uniqueItems.set(row.id, row);
      return row;
    },
    seedHolding(data: HoldingCreate) {
      const row = toHolding(data);
      state.holdings.push(row);
      return row;
    },
    holdingsOf(characterId: string) {
      return state.holdings.filter((row) => row.characterId === characterId);
    },
  };
}
