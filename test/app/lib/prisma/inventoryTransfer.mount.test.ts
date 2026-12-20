import { beforeEach, describe, expect, it, vi } from "vitest";
import { createItemHoldingStore } from "../../../api/itemHoldingStore";

const store = createItemHoldingStore();

vi.mock("@/app/lib/prisma/client", () => ({ prisma: store.prisma }));

describe("performInventoryItemTransfer", () => {
  beforeEach(() => {
    store.reset();
    store.state.items.set("item-1", { id: "item-1", maxUses: null });
  });

  it("clears a vehicle mount when giving that copy", async () => {
    store.seedHolding({
      id: "ic-1",
      characterId: "from-char",
      sourceType: "GLOBAL_ITEM",
      itemId: "item-1",
      itemLocation: "vehicle-mounted:vc-1",
    });
    store.state.mountLinks.push({ itemCharacterId: "ic-1" });

    const { performInventoryItemTransfer } =
      await import("@/app/lib/prisma/inventoryTransfer");
    await performInventoryItemTransfer({
      fromCharacterId: "from-char",
      toCharacterId: "to-char",
      itemCharacterId: "ic-1",
      count: 1,
    });

    expect(store.state.holdings.find((row) => row.id === "ic-1")).toEqual(
      expect.objectContaining({
        characterId: "to-char",
        itemLocation: "carried",
        stashGameId: null,
      })
    );
    expect(store.state.mountLinks).toEqual([]);
  });

  it("gives 1 of 3 stashed copies and leaves the other two in the Stash", async () => {
    for (const id of ["ic-1", "ic-2", "ic-3"]) {
      store.seedHolding({
        id,
        characterId: "from-char",
        sourceType: "GLOBAL_ITEM",
        itemId: "item-1",
        itemLocation: "Indira's Flat",
        stashGameId: "game-1",
      });
    }

    const { performInventoryItemTransfer } =
      await import("@/app/lib/prisma/inventoryTransfer");
    await performInventoryItemTransfer({
      fromCharacterId: "from-char",
      toCharacterId: "to-char",
      itemCharacterId: "ic-1",
      count: 1,
    });

    expect(store.state.holdings.find((row) => row.id === "ic-1")).toEqual(
      expect.objectContaining({
        characterId: "to-char",
        itemLocation: "carried",
        stashGameId: null,
      })
    );
    expect(
      store.holdingsOf("from-char").map((row) => ({
        id: row.id,
        itemLocation: row.itemLocation,
      }))
    ).toEqual([
      { id: "ic-2", itemLocation: "Indira's Flat" },
      { id: "ic-3", itemLocation: "Indira's Flat" },
    ]);
  });

  it("delivers a gift as a new carried copy and leaves the recipient's stashed copy in the Stash", async () => {
    store.seedHolding({
      id: "ic-1",
      characterId: "from-char",
      sourceType: "GLOBAL_ITEM",
      itemId: "item-1",
    });
    store.seedHolding({
      id: "ic-2",
      characterId: "to-char",
      sourceType: "GLOBAL_ITEM",
      itemId: "item-1",
      itemLocation: "Indira's Flat",
      stashGameId: "game-1",
    });

    const { performInventoryItemTransfer } =
      await import("@/app/lib/prisma/inventoryTransfer");
    await performInventoryItemTransfer({
      fromCharacterId: "from-char",
      toCharacterId: "to-char",
      itemCharacterId: "ic-1",
      count: 1,
    });

    expect(store.state.holdings.find((row) => row.id === "ic-1")).toEqual(
      expect.objectContaining({
        characterId: "to-char",
        itemLocation: "carried",
        stashGameId: null,
      })
    );
    expect(store.state.holdings.find((row) => row.id === "ic-2")).toEqual(
      expect.objectContaining({
        characterId: "to-char",
        itemLocation: "Indira's Flat",
        stashGameId: "game-1",
      })
    );
  });
});
