import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as ItemCharacterPrisma from "@/app/lib/prisma/itemCharacter";
import {
  invokeRoute,
  makeAuthedRequest,
  makeParams,
  makeUnauthedRequest,
} from "../../../helpers";
import { createItemHoldingStore } from "../../../itemHoldingStore";

const store = createItemHoldingStore();
const userHasPlayControlMock = vi.fn();
const getCharacterInventoryMock = vi.fn();

vi.mock("@/app/lib/prisma/client", () => ({ prisma: store.prisma }));

vi.mock("@/app/lib/prisma/gameCharacter", () => ({
  userHasPlayControl: userHasPlayControlMock,
}));

vi.mock("@/app/lib/prisma/itemCharacter", async (importOriginal) => ({
  ...(await importOriginal<typeof ItemCharacterPrisma>()),
  getCharacterInventory: getCharacterInventoryMock,
}));

async function postInventory(body: unknown, userId = "user-1") {
  const { POST } = await import("@/app/api/characters/[id]/inventory/route");
  return invokeRoute(
    POST,
    makeAuthedRequest(body, userId),
    makeParams({ id: "char-1" })
  );
}

describe("/api/characters/[id]/inventory handlers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.reset();
    store.state.items.set("grenade", { id: "grenade", maxUses: 3 });
  });

  it("GET returns 401 when unauthenticated", async () => {
    const { GET } = await import("@/app/api/characters/[id]/inventory/route");
    const response = await invokeRoute(
      GET,
      makeUnauthedRequest(),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(401);
  });

  it("GET returns 403 when character is not owned", async () => {
    userHasPlayControlMock.mockResolvedValue(false);
    const { GET } = await import("@/app/api/characters/[id]/inventory/route");
    const response = await invokeRoute(
      GET,
      makeAuthedRequest(undefined, "user-1"),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(403);
  });

  it("GET returns 200 with inventory on success", async () => {
    userHasPlayControlMock.mockResolvedValue(true);
    getCharacterInventoryMock.mockResolvedValue([{ id: "ic-1" }]);
    const { GET } = await import("@/app/api/characters/[id]/inventory/route");

    const response = await invokeRoute(
      GET,
      makeAuthedRequest(undefined, "user-1"),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual([{ id: "ic-1" }]);
  });

  it("POST returns 401 when unauthenticated", async () => {
    const { POST } = await import("@/app/api/characters/[id]/inventory/route");
    const response = await invokeRoute(
      POST,
      makeUnauthedRequest({ sourceType: "GLOBAL_ITEM", itemId: "grenade" }),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(401);
    expect(store.state.holdings).toEqual([]);
  });

  it("POST returns 403 without play control and writes nothing", async () => {
    userHasPlayControlMock.mockResolvedValue(false);
    const response = await postInventory({
      sourceType: "GLOBAL_ITEM",
      itemId: "grenade",
    });
    expect(response.status).toBe(403);
    expect(store.state.holdings).toEqual([]);
  });

  it("POST returns 400 on invalid body", async () => {
    userHasPlayControlMock.mockResolvedValue(true);
    const response = await postInventory({ bad: true });
    expect(response.status).toBe(400);
    expect(store.state.holdings).toEqual([]);
  });

  it("POST rejects a quantity of 0 or 100 and writes nothing", async () => {
    userHasPlayControlMock.mockResolvedValue(true);
    for (const quantity of [0, 100]) {
      const response = await postInventory({
        sourceType: "GLOBAL_ITEM",
        itemId: "grenade",
        quantity,
      });
      expect(response.status).toBe(400);
    }
    expect(store.state.holdings).toEqual([]);
  });

  it("POST creates one carried, Functional copy with full charges by default", async () => {
    userHasPlayControlMock.mockResolvedValue(true);
    const response = await postInventory({
      sourceType: "GLOBAL_ITEM",
      itemId: "grenade",
    });
    expect(response.status).toBe(201);
    expect(store.holdingsOf("char-1")).toEqual([
      expect.objectContaining({
        sourceType: "GLOBAL_ITEM",
        itemId: "grenade",
        quantity: 1,
        currentUses: 3,
        status: "FUNCTIONAL",
        customName: null,
        itemLocation: "carried",
        stashGameId: null,
        isEquipped: false,
        equipSlots: [],
      }),
    ]);
  });

  it("POST passes quantity as that many fresh carried copies", async () => {
    userHasPlayControlMock.mockResolvedValue(true);
    const response = await postInventory({
      sourceType: "GLOBAL_ITEM",
      itemId: "grenade",
      quantity: 5,
    });
    expect(response.status).toBe(201);
    const copies = store.holdingsOf("char-1");
    expect(copies).toHaveLength(5);
    expect(new Set(copies.map((copy) => copy.id)).size).toBe(5);
    for (const copy of copies) {
      expect(copy).toMatchObject({
        quantity: 1,
        currentUses: 3,
        status: "FUNCTIONAL",
        customName: null,
        itemLocation: "carried",
      });
    }
  });

  it("POST accepts 99 copies", async () => {
    userHasPlayControlMock.mockResolvedValue(true);
    const response = await postInventory({
      sourceType: "GLOBAL_ITEM",
      itemId: "grenade",
      quantity: 99,
    });
    expect(response.status).toBe(201);
    expect(store.holdingsOf("char-1")).toHaveLength(99);
  });

  it("POST leaves an existing stashed, damaged, nicknamed copy as it was", async () => {
    userHasPlayControlMock.mockResolvedValue(true);
    const stashed = store.seedHolding({
      characterId: "char-1",
      sourceType: "GLOBAL_ITEM",
      itemId: "grenade",
      itemLocation: "Indira's Flat",
      stashGameId: "game-1",
      status: "DAMAGED",
      customName: "Dud",
      currentUses: 0,
    });
    const before = { ...stashed };

    const response = await postInventory({
      sourceType: "GLOBAL_ITEM",
      itemId: "grenade",
      quantity: 2,
    });
    expect(response.status).toBe(201);
    const holdings = store.holdingsOf("char-1");
    expect(holdings).toHaveLength(3);
    expect(holdings.find((row) => row.id === stashed.id)).toEqual(before);
    expect(
      holdings
        .filter((row) => row.id !== stashed.id)
        .map((row) => row.itemLocation)
    ).toEqual(["carried", "carried"]);
  });

  it("POST returns 403 for someone else's unique item and writes nothing", async () => {
    userHasPlayControlMock.mockResolvedValue(true);
    store.seedUniqueItem({ id: "unique-1", ownerUserId: "someone-else" });
    const response = await postInventory({
      sourceType: "UNIQUE_ITEM",
      itemId: "unique-1",
    });
    expect(response.status).toBe(403);
    expect(store.state.holdings).toEqual([]);
  });

  it("POST adds one copy of an own unique item that has no holding", async () => {
    userHasPlayControlMock.mockResolvedValue(true);
    store.seedUniqueItem({ id: "unique-1", maxUsesOverride: 2 });
    const response = await postInventory({
      sourceType: "UNIQUE_ITEM",
      itemId: "unique-1",
    });
    expect(response.status).toBe(201);
    expect(store.holdingsOf("char-1")).toEqual([
      expect.objectContaining({
        sourceType: "UNIQUE_ITEM",
        itemId: "unique-1",
        currentUses: 2,
      }),
    ]);
  });

  it("POST refuses a unique item that already has a holding and writes nothing", async () => {
    userHasPlayControlMock.mockResolvedValue(true);
    store.seedUniqueItem({ id: "unique-1" });
    store.seedHolding({
      characterId: "char-1",
      sourceType: "UNIQUE_ITEM",
      itemId: "unique-1",
    });

    const response = await postInventory({
      sourceType: "UNIQUE_ITEM",
      itemId: "unique-1",
    });
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      message: "That unique item is already in an inventory.",
    });
    expect(store.state.holdings).toHaveLength(1);
  });

  it("POST refuses more than one copy of a unique item and writes nothing", async () => {
    userHasPlayControlMock.mockResolvedValue(true);
    store.seedUniqueItem({ id: "unique-1" });

    const response = await postInventory({
      sourceType: "UNIQUE_ITEM",
      itemId: "unique-1",
      quantity: 2,
    });
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      message: "A unique item can only be added once.",
    });
    expect(store.state.holdings).toEqual([]);
  });

  describe("two requests adding the same unique item at once", () => {
    function writeConflict() {
      return new Prisma.PrismaClientKnownRequestError(
        "Transaction failed due to a write conflict or a deadlock.",
        { code: "P2034", clientVersion: "test" }
      );
    }

    beforeEach(() => {
      userHasPlayControlMock.mockResolvedValue(true);
      store.seedUniqueItem({ id: "unique-1" });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("claims the unique item in the same transaction as the holding", async () => {
      const response = await postInventory({
        sourceType: "UNIQUE_ITEM",
        itemId: "unique-1",
      });

      expect(response.status).toBe(201);
      expect(
        store.state.uniqueItems.get("unique-1")?.holdingClaimedAt
      ).toBeInstanceOf(Date);
    });

    it("lets the other request win and refuses this one with one holding left", async () => {
      vi.spyOn(store.prisma, "$transaction").mockImplementationOnce(() => {
        store.seedHolding({
          characterId: "char-2",
          sourceType: "UNIQUE_ITEM",
          itemId: "unique-1",
        });
        throw writeConflict();
      });

      const response = await postInventory({
        sourceType: "UNIQUE_ITEM",
        itemId: "unique-1",
      });

      expect(response.status).toBe(409);
      await expect(response.json()).resolves.toMatchObject({
        message: "That unique item is already in an inventory.",
      });
      expect(
        store.state.holdings.map((row) => [row.characterId, row.itemId])
      ).toEqual([["char-2", "unique-1"]]);
    });

    it("retries and adds the one copy when the conflicting request wrote no holding", async () => {
      vi.spyOn(store.prisma, "$transaction").mockRejectedValueOnce(
        writeConflict()
      );

      const response = await postInventory({
        sourceType: "UNIQUE_ITEM",
        itemId: "unique-1",
      });

      expect(response.status).toBe(201);
      expect(
        store.state.holdings.map((row) => [row.characterId, row.itemId])
      ).toEqual([["char-1", "unique-1"]]);
    });

    it("gives up with a plain message after repeated conflicts and writes nothing", async () => {
      vi.spyOn(store.prisma.uniqueItem, "update").mockRejectedValue(
        writeConflict()
      );
      store.seedHolding({
        characterId: "char-1",
        sourceType: "GLOBAL_ITEM",
        itemId: "grenade",
      });

      const response = await postInventory({
        sourceType: "UNIQUE_ITEM",
        itemId: "unique-1",
      });

      expect(response.status).toBe(409);
      await expect(response.json()).resolves.toMatchObject({
        message:
          "Someone else is adding that unique item right now. Try again.",
      });
      expect(store.state.holdings.map((row) => row.itemId)).toEqual([
        "grenade",
      ]);
    });
  });
});
