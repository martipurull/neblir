import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  invokeRoute,
  makeAuthedRequest,
  makeParams,
  makeUnauthedRequest,
} from "../../../helpers";
import { createItemHoldingStore } from "../../../itemHoldingStore";

const store = createItemHoldingStore();
const getGameMock = vi.fn();
const characterIsInGameMock = vi.fn();

vi.mock("@/app/lib/prisma/game", () => ({
  getGame: getGameMock,
}));

vi.mock("@/app/lib/prisma/gameCharacter", () => ({
  characterIsInGame: characterIsInGameMock,
}));

vi.mock("@/app/lib/prisma/client", () => ({ prisma: store.prisma }));

async function giveItem(body: unknown, userId = "user-1") {
  const { POST } = await import("@/app/api/games/[id]/give-item/route");
  return invokeRoute(
    POST,
    makeAuthedRequest(body, userId),
    makeParams({ id: "g-1" })
  );
}

function asGameMasterOfGameWithCharacter() {
  getGameMock.mockResolvedValue({ id: "g-1", gameMaster: "user-1" });
  characterIsInGameMock.mockResolvedValue(true);
}

describe("POST /api/games/[id]/give-item", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.reset();
    store.state.items.set("i-1", { id: "i-1", maxUses: 4 });
  });

  it("returns 401 when unauthenticated", async () => {
    const { POST } = await import("@/app/api/games/[id]/give-item/route");
    const response = await invokeRoute(
      POST,
      makeUnauthedRequest({
        characterId: "c-1",
        sourceType: "GLOBAL_ITEM",
        itemId: "i-1",
      }),
      makeParams({ id: "g-1" })
    );
    expect(response.status).toBe(401);
  });

  it("returns 404 when game does not exist", async () => {
    getGameMock.mockResolvedValue(null);
    const response = await giveItem({
      characterId: "c-1",
      sourceType: "GLOBAL_ITEM",
      itemId: "i-1",
    });
    expect(response.status).toBe(404);
    expect(store.state.holdings).toEqual([]);
  });

  it("returns 403 when user is not game master", async () => {
    getGameMock.mockResolvedValue({ id: "g-1", gameMaster: "other-gm" });
    const response = await giveItem({
      characterId: "c-1",
      sourceType: "GLOBAL_ITEM",
      itemId: "i-1",
    });
    expect(response.status).toBe(403);
    expect(store.state.holdings).toEqual([]);
  });

  it("returns 400 on invalid body", async () => {
    getGameMock.mockResolvedValue({ id: "g-1", gameMaster: "user-1" });
    const response = await giveItem({
      characterId: "",
      sourceType: "GLOBAL_ITEM",
      itemId: "i-1",
    });
    expect(response.status).toBe(400);
  });

  it("returns 400 for a quantity of 0 or 100 and writes nothing", async () => {
    asGameMasterOfGameWithCharacter();
    for (const quantity of [0, 100]) {
      const response = await giveItem({
        characterId: "c-1",
        sourceType: "GLOBAL_ITEM",
        itemId: "i-1",
        quantity,
      });
      expect(response.status).toBe(400);
    }
    expect(store.state.holdings).toEqual([]);
  });

  it("returns 403 when character is not in game", async () => {
    getGameMock.mockResolvedValue({ id: "g-1", gameMaster: "user-1" });
    characterIsInGameMock.mockResolvedValue(false);
    const response = await giveItem({
      characterId: "c-1",
      sourceType: "GLOBAL_ITEM",
      itemId: "i-1",
    });
    expect(response.status).toBe(403);
    expect(store.state.holdings).toEqual([]);
  });

  it("returns 403 when custom item does not belong to game", async () => {
    asGameMasterOfGameWithCharacter();
    store.state.customItems.set("custom-1", {
      id: "custom-1",
      gameId: "other-game",
      maxUses: null,
    });
    const response = await giveItem({
      characterId: "c-1",
      sourceType: "CUSTOM_ITEM",
      itemId: "custom-1",
    });
    expect(response.status).toBe(403);
    expect(store.state.holdings).toEqual([]);
  });

  it("returns 403 when unique item does not belong to game", async () => {
    asGameMasterOfGameWithCharacter();
    store.seedUniqueItem({ id: "unique-1", gameId: "other-game" });
    const response = await giveItem({
      characterId: "c-1",
      sourceType: "UNIQUE_ITEM",
      itemId: "unique-1",
    });
    expect(response.status).toBe(403);
    expect(store.state.holdings).toEqual([]);
  });

  it("returns 201 and gives one fresh GLOBAL_ITEM copy", async () => {
    asGameMasterOfGameWithCharacter();
    const response = await giveItem({
      characterId: "c-1",
      sourceType: "GLOBAL_ITEM",
      itemId: "i-1",
    });
    expect(response.status).toBe(201);
    expect(store.holdingsOf("c-1")).toEqual([
      expect.objectContaining({
        sourceType: "GLOBAL_ITEM",
        itemId: "i-1",
        quantity: 1,
        currentUses: 4,
        status: "FUNCTIONAL",
        customName: null,
        itemLocation: "carried",
      }),
    ]);
  });

  it("returns 201 and passes quantity as that many fresh copies", async () => {
    asGameMasterOfGameWithCharacter();
    const existing = store.seedHolding({
      characterId: "c-1",
      sourceType: "GLOBAL_ITEM",
      itemId: "i-1",
      itemLocation: "Bunker",
      currentUses: 1,
    });
    const before = { ...existing };

    const response = await giveItem({
      characterId: "c-1",
      sourceType: "GLOBAL_ITEM",
      itemId: "i-1",
      quantity: 5,
    });
    expect(response.status).toBe(201);
    const holdings = store.holdingsOf("c-1");
    expect(holdings).toHaveLength(6);
    expect(holdings.find((row) => row.id === existing.id)).toEqual(before);
    const fresh = holdings.filter((row) => row.id !== existing.id);
    for (const copy of fresh) {
      expect(copy).toMatchObject({
        quantity: 1,
        currentUses: 4,
        status: "FUNCTIONAL",
        customName: null,
        itemLocation: "carried",
      });
    }
  });

  it("returns 201 and gives CUSTOM_ITEM when item belongs to game", async () => {
    asGameMasterOfGameWithCharacter();
    store.state.customItems.set("custom-1", {
      id: "custom-1",
      gameId: "g-1",
      maxUses: null,
    });
    const response = await giveItem({
      characterId: "c-1",
      sourceType: "CUSTOM_ITEM",
      itemId: "custom-1",
      quantity: 2,
    });
    expect(response.status).toBe(201);
    expect(
      store.holdingsOf("c-1").map((row) => [row.itemId, row.currentUses])
    ).toEqual([
      ["custom-1", 0],
      ["custom-1", 0],
    ]);
  });

  it("returns 201 and gives UNIQUE_ITEM when item belongs to game", async () => {
    asGameMasterOfGameWithCharacter();
    store.seedUniqueItem({ id: "unique-1", gameId: "g-1" });
    const response = await giveItem({
      characterId: "c-1",
      sourceType: "UNIQUE_ITEM",
      itemId: "unique-1",
    });
    expect(response.status).toBe(201);
    expect(store.holdingsOf("c-1")).toEqual([
      expect.objectContaining({
        sourceType: "UNIQUE_ITEM",
        itemId: "unique-1",
      }),
    ]);
  });

  it("returns 409 for a unique item that already has a holding and writes nothing", async () => {
    asGameMasterOfGameWithCharacter();
    store.seedUniqueItem({ id: "unique-1", gameId: "g-1" });
    store.seedHolding({
      characterId: "c-1",
      sourceType: "UNIQUE_ITEM",
      itemId: "unique-1",
    });
    const response = await giveItem({
      characterId: "c-1",
      sourceType: "UNIQUE_ITEM",
      itemId: "unique-1",
    });
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      message: "That unique item is already in an inventory.",
    });
    expect(store.state.holdings).toHaveLength(1);
  });

  it("returns 400 for more than one copy of a unique item and writes nothing", async () => {
    asGameMasterOfGameWithCharacter();
    store.seedUniqueItem({ id: "unique-1", gameId: "g-1" });
    const response = await giveItem({
      characterId: "c-1",
      sourceType: "UNIQUE_ITEM",
      itemId: "unique-1",
      quantity: 3,
    });
    expect(response.status).toBe(400);
    expect(store.state.holdings).toEqual([]);
  });
});
