import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  invokeRoute,
  makeAuthedRequest,
  makeParams,
  makeUnauthedRequest,
} from "../../../../helpers";
import type * as EquipCombatUtilsModule from "@/app/lib/equipCombatUtils";

const deleteItemCharactersMock = vi.fn();
const getCharacterInventoryMock = vi.fn();
const updateItemCharacterMock = vi.fn();
const characterBelongsToUserMock = vi.fn();
const characterIsInGameMock = vi.fn();
const getCharacterMock = vi.fn();
const updateCharacterMock = vi.fn();
const vehicleMountedItemDeleteManyMock = vi.fn();
const botInstalledItemDeleteManyMock = vi.fn();
const itemCharacterUpdateManyMock = vi.fn();
const itemCharacterFindManyMock = vi.fn();

vi.mock("@/app/lib/prisma/itemCharacter", () => ({
  deleteItemCharacters: deleteItemCharactersMock,
  getCharacterInventory: (...args: unknown[]) =>
    getCharacterInventoryMock(...args),
  updateItemCharacter: (...args: unknown[]) => updateItemCharacterMock(...args),
  getMaxUsesForItem: vi.fn(),
}));

vi.mock("@/app/lib/prisma/characterUser", () => ({
  characterBelongsToUser: characterBelongsToUserMock,
}));

vi.mock("@/app/lib/prisma/gameCharacter", () => ({
  userHasPlayControl: characterBelongsToUserMock,
  characterIsInGame: (...args: unknown[]) => characterIsInGameMock(...args),
}));

vi.mock("@/app/lib/prisma/character", () => ({
  getCharacter: getCharacterMock,
  updateCharacter: updateCharacterMock,
}));

vi.mock("@/app/lib/prisma/client", () => ({
  prisma: {
    itemCharacter: {
      findMany: (...args: unknown[]) => itemCharacterFindManyMock(...args),
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        vehicleMountedItem: {
          deleteMany: (...args: unknown[]) =>
            vehicleMountedItemDeleteManyMock(...args),
        },
        botInstalledItem: {
          deleteMany: (...args: unknown[]) =>
            botInstalledItemDeleteManyMock(...args),
        },
        itemCharacter: {
          updateMany: (...args: unknown[]) =>
            itemCharacterUpdateManyMock(...args),
        },
      }),
  },
}));

vi.mock("@/app/lib/equipCombatUtils", async (importOriginal) => {
  const actual = await importOriginal<typeof EquipCombatUtilsModule>();
  return {
    ...actual,
    computeCombatInfoUpdateForCharacter: () => ({}),
  };
});

function grenadeCopy(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    sourceType: "GLOBAL_ITEM",
    itemId: "grenade",
    status: "FUNCTIONAL",
    customName: null,
    equipSlots: [] as string[],
    itemLocation: "carried",
    ...extra,
  };
}

function grenadeCopies(count: number, extra: Record<string, unknown> = {}) {
  return Array.from({ length: count }, (_, index) =>
    grenadeCopy(`ic-${index + 1}`, extra)
  );
}

describe("/api/characters/[id]/inventory/[itemCharacterId] DELETE", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    characterBelongsToUserMock.mockResolvedValue(true);
    deleteItemCharactersMock.mockResolvedValue(undefined);
    getCharacterMock.mockResolvedValue(null);
    getCharacterInventoryMock.mockReset();
    getCharacterInventoryMock.mockResolvedValue([grenadeCopy("ic-1")]);
  });

  async function discard(body: unknown, itemCharacterId = "ic-1") {
    const { DELETE } =
      await import("@/app/api/characters/[id]/inventory/[itemCharacterId]/route");
    return invokeRoute(
      DELETE,
      makeAuthedRequest(body, "user-1"),
      makeParams({ id: "char-1", itemCharacterId })
    );
  }

  it("returns 401 when unauthenticated", async () => {
    const { DELETE } =
      await import("@/app/api/characters/[id]/inventory/[itemCharacterId]/route");
    const response = await invokeRoute(
      DELETE,
      makeUnauthedRequest(),
      makeParams({ id: "char-1", itemCharacterId: "ic-1" })
    );
    expect(response.status).toBe(401);
    expect(deleteItemCharactersMock).not.toHaveBeenCalled();
  });

  it("returns 403 when character does not belong to user", async () => {
    characterBelongsToUserMock.mockResolvedValue(false);
    const response = await discard(undefined);
    expect(response.status).toBe(403);
    expect(deleteItemCharactersMock).not.toHaveBeenCalled();
  });

  it("returns 404 when the copy is not in this inventory", async () => {
    const response = await discard({ count: 1 }, "ic-gone");
    expect(response.status).toBe(404);
    expect(deleteItemCharactersMock).not.toHaveBeenCalled();
  });

  it("returns 500 when deleting the copies rejects", async () => {
    deleteItemCharactersMock.mockRejectedValue(new Error("db fail"));
    const response = await discard(undefined);
    expect(response.status).toBe(500);
  });

  it("discards the opened copy when no count is sent", async () => {
    getCharacterInventoryMock.mockResolvedValue(grenadeCopies(3));
    const response = await discard(undefined, "ic-2");
    expect(response.status).toBe(204);
    expect(deleteItemCharactersMock).toHaveBeenCalledWith(["ic-2"]);
  });

  it("discards 2 of 5: the opened copy, then the oldest in its Stack", async () => {
    getCharacterInventoryMock.mockResolvedValue(grenadeCopies(5));
    const response = await discard({ count: 2 }, "ic-3");
    expect(response.status).toBe(204);
    expect(deleteItemCharactersMock).toHaveBeenCalledTimes(1);
    expect(deleteItemCharactersMock).toHaveBeenCalledWith(["ic-3", "ic-1"]);
  });

  it("discards the last copy and recomputes combat information", async () => {
    getCharacterMock.mockResolvedValue({
      id: "char-1",
      combatInformation: { armourMod: 0 },
    });
    const response = await discard({ count: 1 });
    expect(response.status).toBe(204);
    expect(deleteItemCharactersMock).toHaveBeenCalledWith(["ic-1"]);
    expect(updateCharacterMock).toHaveBeenCalledWith("char-1", {
      combatInformation: { armourMod: 0 },
    });
  });

  it("returns 409 for a count over the Stack and discards nothing", async () => {
    getCharacterInventoryMock.mockResolvedValue([
      ...grenadeCopies(2),
      grenadeCopy("ic-stashed", { itemLocation: "Locker" }),
    ]);
    const response = await discard({ count: 3 });
    expect(response.status).toBe(409);
    expect((await response.json()).message).toBe(
      "Count is larger than this Stack"
    );
    expect(deleteItemCharactersMock).not.toHaveBeenCalled();
  });

  it("returns 400 for a count above 99 and discards nothing", async () => {
    getCharacterInventoryMock.mockResolvedValue(grenadeCopies(5));
    const response = await discard({ count: 100 });
    expect(response.status).toBe(400);
    expect(deleteItemCharactersMock).not.toHaveBeenCalled();
  });
});

describe("/api/characters/[id]/inventory/[itemCharacterId] PATCH", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCharacterMock.mockResolvedValue(null);
    characterIsInGameMock.mockResolvedValue(true);
    itemCharacterFindManyMock.mockResolvedValue([]);
    getCharacterInventoryMock
      .mockResolvedValueOnce([
        { id: "ic-1", equipSlots: [], itemLocation: "vehicle-mounted:vc-1" },
      ])
      .mockResolvedValueOnce([
        { id: "ic-1", equipSlots: [], itemLocation: "locker" },
      ]);
  });

  it("returns 401 when unauthenticated", async () => {
    const { PATCH } =
      await import("@/app/api/characters/[id]/inventory/[itemCharacterId]/route");
    const response = await invokeRoute(
      PATCH,
      makeUnauthedRequest({ action: "leave", placeName: "locker" }),
      makeParams({ id: "char-1", itemCharacterId: "ic-1" })
    );
    expect(response.status).toBe(401);
  });

  it("returns 400 on invalid body", async () => {
    characterBelongsToUserMock.mockResolvedValue(true);
    const { PATCH } =
      await import("@/app/api/characters/[id]/inventory/[itemCharacterId]/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest(
        { action: "setLocation", itemLocation: "locker" },
        "user-1"
      ),
      makeParams({ id: "char-1", itemCharacterId: "ic-1" })
    );
    expect(response.status).toBe(400);
  });

  it("clears vehicle mounts when an item is left", async () => {
    characterBelongsToUserMock.mockResolvedValue(true);
    getCharacterInventoryMock.mockResolvedValue([
      { id: "ic-1", quantity: 1, equipSlots: [], itemLocation: "carried" },
    ]);
    vehicleMountedItemDeleteManyMock.mockResolvedValue({ count: 1 });
    botInstalledItemDeleteManyMock.mockResolvedValue({ count: 0 });
    itemCharacterUpdateManyMock.mockResolvedValue({});
    const { PATCH } =
      await import("@/app/api/characters/[id]/inventory/[itemCharacterId]/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({ action: "leave", placeName: "locker" }, "user-1"),
      makeParams({ id: "char-1", itemCharacterId: "ic-1" })
    );
    expect(response.status).toBe(200);
    expect(vehicleMountedItemDeleteManyMock).toHaveBeenCalledWith({
      where: { itemCharacterId: { in: ["ic-1"] } },
    });
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledWith({
      where: { id: { in: ["ic-1"] } },
      data: { itemLocation: "locker", stashGameId: null },
    });
    expect(botInstalledItemDeleteManyMock).toHaveBeenCalledWith({
      where: { itemCharacterId: { in: ["ic-1"] } },
    });
  });

  it("refuses a bot placement location from the inventory row", async () => {
    characterBelongsToUserMock.mockResolvedValue(true);
    getCharacterInventoryMock.mockResolvedValue([
      { id: "ic-1", quantity: 1, equipSlots: [], itemLocation: "carried" },
    ]);
    const { PATCH } =
      await import("@/app/api/characters/[id]/inventory/[itemCharacterId]/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest(
        { action: "leave", placeName: "bot-cargo:hold-1" },
        "user-1"
      ),
      makeParams({ id: "char-1", itemCharacterId: "ic-1" })
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(
      expect.objectContaining({
        message: "Place items on a bot from the bot holding.",
      })
    );
    expect(itemCharacterUpdateManyMock).not.toHaveBeenCalled();
  });

  function mockInventory(rows: Record<string, unknown>[]) {
    characterBelongsToUserMock.mockResolvedValue(true);
    vehicleMountedItemDeleteManyMock.mockResolvedValue({ count: 0 });
    botInstalledItemDeleteManyMock.mockResolvedValue({ count: 0 });
    itemCharacterUpdateManyMock.mockResolvedValue({ count: rows.length });
    updateItemCharacterMock.mockResolvedValue({});
    getCharacterInventoryMock.mockReset();
    getCharacterInventoryMock.mockResolvedValue(rows);
  }

  async function patchCopy(body: unknown, itemCharacterId: string) {
    const { PATCH } =
      await import("@/app/api/characters/[id]/inventory/[itemCharacterId]/route");
    return invokeRoute(
      PATCH,
      makeAuthedRequest(body, "user-1"),
      makeParams({ id: "char-1", itemCharacterId })
    );
  }

  it("leaves 3 of 5 carried copies in one write: the opened copy, then the oldest", async () => {
    mockInventory(grenadeCopies(5));
    const response = await patchCopy(
      { action: "leave", placeName: "Locker", count: 3 },
      "ic-4"
    );
    expect(response.status).toBe(200);
    const ids = ["ic-4", "ic-1", "ic-2"];
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledTimes(1);
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledWith({
      where: { id: { in: ids } },
      data: { itemLocation: "Locker", stashGameId: null },
    });
    expect(vehicleMountedItemDeleteManyMock).toHaveBeenCalledWith({
      where: { itemCharacterId: { in: ids } },
    });
    expect(botInstalledItemDeleteManyMock).toHaveBeenCalledWith({
      where: { itemCharacterId: { in: ids } },
    });
  });

  it("refuses to leave more copies than the Stack holds and writes nothing", async () => {
    mockInventory([
      ...grenadeCopies(2),
      grenadeCopy("ic-damaged", { status: "DAMAGED" }),
    ]);
    const response = await patchCopy(
      { action: "leave", placeName: "Locker", count: 3 },
      "ic-1"
    );
    expect(response.status).toBe(409);
    expect((await response.json()).message).toBe(
      "Count is larger than this Stack"
    );
    expect(itemCharacterUpdateManyMock).not.toHaveBeenCalled();
    expect(vehicleMountedItemDeleteManyMock).not.toHaveBeenCalled();
  });

  it("refuses to leave a count above 99 and writes nothing", async () => {
    mockInventory(grenadeCopies(5));
    const response = await patchCopy(
      { action: "leave", placeName: "Locker", count: 100 },
      "ic-1"
    );
    expect(response.status).toBe(400);
    expect(itemCharacterUpdateManyMock).not.toHaveBeenCalled();
  });

  it("takes 1 of 3 stashed copies with you and leaves the rest stashed", async () => {
    mockInventory(
      grenadeCopies(3, { itemLocation: "Locker", stashGameId: "game-1" })
    );
    const response = await patchCopy({ action: "take", count: 1 }, "ic-2");
    expect(response.status).toBe(200);
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledTimes(1);
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledWith({
      where: { id: { in: ["ic-2"] } },
      data: { itemLocation: "carried", stashGameId: null },
    });
  });

  it("takes 2 of 3 stashed copies with you in one write", async () => {
    mockInventory(
      grenadeCopies(3, { itemLocation: "Locker", stashGameId: "game-1" })
    );
    const response = await patchCopy({ action: "take", count: 2 }, "ic-3");
    expect(response.status).toBe(200);
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledWith({
      where: { id: { in: ["ic-3", "ic-1"] } },
      data: { itemLocation: "carried", stashGameId: null },
    });
  });

  it("refuses to take more copies than the Stack holds and writes nothing", async () => {
    mockInventory([
      ...grenadeCopies(2, { itemLocation: "Locker" }),
      grenadeCopy("ic-carried"),
    ]);
    const response = await patchCopy({ action: "take", count: 3 }, "ic-1");
    expect(response.status).toBe(409);
    expect((await response.json()).message).toBe(
      "Count is larger than this Stack"
    );
    expect(itemCharacterUpdateManyMock).not.toHaveBeenCalled();
  });

  it("refuses to take a count above 99 and writes nothing", async () => {
    mockInventory(grenadeCopies(3, { itemLocation: "Locker" }));
    const response = await patchCopy({ action: "take", count: 100 }, "ic-1");
    expect(response.status).toBe(400);
    expect(itemCharacterUpdateManyMock).not.toHaveBeenCalled();
  });

  it("nicknames the opened copy only", async () => {
    mockInventory(grenadeCopies(3));
    const response = await patchCopy(
      { action: "setCustomName", customName: "Lucky" },
      "ic-2"
    );
    expect(response.status).toBe(200);
    expect(updateItemCharacterMock).toHaveBeenCalledTimes(1);
    expect(updateItemCharacterMock).toHaveBeenCalledWith("ic-2", {
      customName: "Lucky",
    });
  });

  it("sets charges on the opened copy only", async () => {
    mockInventory(grenadeCopies(3));
    const response = await patchCopy(
      { action: "setCurrentUses", currentUses: 1 },
      "ic-3"
    );
    expect(response.status).toBe(200);
    expect(updateItemCharacterMock).toHaveBeenCalledTimes(1);
    expect(updateItemCharacterMock).toHaveBeenCalledWith("ic-3", {
      currentUses: 1,
    });
  });

  it("unequips the opened copy only", async () => {
    mockInventory([
      grenadeCopy("ic-1", { equipSlots: ["HAND"], isEquipped: true }),
      grenadeCopy("ic-2", { equipSlots: ["HAND"], isEquipped: true }),
    ]);
    const response = await patchCopy({ action: "unequipAll" }, "ic-1");
    expect(response.status).toBe(200);
    expect(updateItemCharacterMock).toHaveBeenCalledTimes(1);
    expect(updateItemCharacterMock).toHaveBeenCalledWith("ic-1", {
      equipSlots: [],
      isEquipped: false,
    });
  });

  it("changes the status of the opened copy only", async () => {
    mockInventory(grenadeCopies(3));
    const response = await patchCopy(
      { action: "setStatus", status: "BROKEN" },
      "ic-2"
    );
    expect(response.status).toBe(200);
    expect(updateItemCharacterMock).toHaveBeenCalledTimes(1);
    expect(updateItemCharacterMock).toHaveBeenCalledWith("ic-2", {
      status: "BROKEN",
      currentUses: 0,
      equipSlots: [],
      isEquipped: false,
    });
  });

  it("no longer accepts a stack quantity", async () => {
    mockInventory(grenadeCopies(1));
    const response = await patchCopy(
      { action: "setQuantity", quantity: 3 },
      "ic-1"
    );
    expect(response.status).toBe(400);
    expect(updateItemCharacterMock).not.toHaveBeenCalled();
  });

  it("sets and clears a nickname on the holding", async () => {
    characterBelongsToUserMock.mockResolvedValue(true);
    getCharacterInventoryMock.mockReset();
    getCharacterInventoryMock
      .mockResolvedValueOnce([{ id: "ic-1", quantity: 1, equipSlots: [] }])
      .mockResolvedValueOnce([
        { id: "ic-1", quantity: 1, equipSlots: [], customName: "Lucky blade" },
      ]);
    updateItemCharacterMock.mockResolvedValue({});
    const { PATCH } =
      await import("@/app/api/characters/[id]/inventory/[itemCharacterId]/route");
    const setResponse = await invokeRoute(
      PATCH,
      makeAuthedRequest(
        { action: "setCustomName", customName: "Lucky blade" },
        "user-1"
      ),
      makeParams({ id: "char-1", itemCharacterId: "ic-1" })
    );
    expect(setResponse.status).toBe(200);
    expect(updateItemCharacterMock).toHaveBeenCalledWith("ic-1", {
      customName: "Lucky blade",
    });

    getCharacterInventoryMock
      .mockResolvedValueOnce([{ id: "ic-1", quantity: 1, equipSlots: [] }])
      .mockResolvedValueOnce([{ id: "ic-1", quantity: 1, equipSlots: [] }]);
    const clearResponse = await invokeRoute(
      PATCH,
      makeAuthedRequest(
        { action: "setCustomName", customName: "  " },
        "user-1"
      ),
      makeParams({ id: "char-1", itemCharacterId: "ic-1" })
    );
    expect(clearResponse.status).toBe(200);
    expect(updateItemCharacterMock).toHaveBeenCalledWith("ic-1", {
      customName: null,
    });
  });

  async function patchInventory(body: unknown, authed = true) {
    const { PATCH } =
      await import("@/app/api/characters/[id]/inventory/[itemCharacterId]/route");
    return invokeRoute(
      PATCH,
      authed ? makeAuthedRequest(body, "user-1") : makeUnauthedRequest(body),
      makeParams({ id: "char-1", itemCharacterId: "ic-1" })
    );
  }

  function mockHolding(entry: Record<string, unknown> = {}) {
    characterBelongsToUserMock.mockResolvedValue(true);
    vehicleMountedItemDeleteManyMock.mockResolvedValue({ count: 0 });
    itemCharacterUpdateManyMock.mockResolvedValue({});
    updateItemCharacterMock.mockResolvedValue({});
    getCharacterInventoryMock.mockReset();
    const row = {
      id: "ic-1",
      equipSlots: [] as string[],
      itemLocation: "carried",
      ...entry,
    };
    getCharacterInventoryMock
      .mockResolvedValueOnce([row])
      .mockResolvedValueOnce([row]);
  }

  function expectLocationUnchanged() {
    expect(itemCharacterUpdateManyMock).not.toHaveBeenCalled();
    expect(vehicleMountedItemDeleteManyMock).not.toHaveBeenCalled();
  }

  it("records the active game on the item being left and leaves other items at that spelling unshared", async () => {
    characterBelongsToUserMock.mockResolvedValue(true);
    vehicleMountedItemDeleteManyMock.mockResolvedValue({ count: 0 });
    itemCharacterUpdateManyMock.mockResolvedValue({});
    getCharacterInventoryMock.mockReset();
    getCharacterInventoryMock.mockResolvedValue([
      { id: "ic-1", equipSlots: [], itemLocation: "carried" },
      {
        id: "ic-2",
        equipSlots: [],
        itemLocation: "Locker",
        stashGameId: null,
      },
    ]);
    itemCharacterFindManyMock.mockResolvedValue([]);
    const response = await patchInventory({
      action: "leave",
      placeName: "Locker",
      gameId: "game-1",
    });
    expect(response.status).toBe(200);
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledTimes(1);
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledWith({
      where: { id: { in: ["ic-1"] } },
      data: { itemLocation: "Locker", stashGameId: "game-1" },
    });
  });

  it("records the active game and keeps the spelling already stored", async () => {
    mockHolding();
    itemCharacterFindManyMock.mockResolvedValue([
      { itemLocation: "Indira's Flat" },
    ]);
    const response = await patchInventory({
      action: "leave",
      placeName: "indira flat",
      gameId: "game-1",
    });
    expect(response.status).toBe(200);
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledWith({
      where: { id: { in: ["ic-1"] } },
      data: { itemLocation: "Indira's Flat", stashGameId: "game-1" },
    });
  });

  it("writes the spelling that sorts first when several matches are stored", async () => {
    mockHolding();
    itemCharacterFindManyMock.mockResolvedValue([
      { itemLocation: "Indira's Flat" },
      { itemLocation: "indira flat" },
      { itemLocation: "Indira's flat" },
    ]);
    const response = await patchInventory({
      action: "leave",
      placeName: "Indira's Flat",
      gameId: "game-1",
    });
    expect(response.status).toBe(200);
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledWith({
      where: { id: { in: ["ic-1"] } },
      data: { itemLocation: "indira flat", stashGameId: "game-1" },
    });
  });

  it("keeps Guns and Gun as different places", async () => {
    mockHolding();
    itemCharacterFindManyMock.mockResolvedValue([{ itemLocation: "Guns" }]);
    const response = await patchInventory({
      action: "leave",
      placeName: "Gun",
      gameId: "game-1",
    });
    expect(response.status).toBe(200);
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledWith({
      where: { id: { in: ["ic-1"] } },
      data: { itemLocation: "Gun", stashGameId: "game-1" },
    });
  });

  it("keeps this character's stored spelling when no game is active", async () => {
    characterBelongsToUserMock.mockResolvedValue(true);
    vehicleMountedItemDeleteManyMock.mockResolvedValue({ count: 0 });
    itemCharacterUpdateManyMock.mockResolvedValue({});
    getCharacterInventoryMock.mockReset();
    getCharacterInventoryMock.mockResolvedValue([
      { id: "ic-1", equipSlots: [], itemLocation: "carried" },
      {
        id: "ic-2",
        equipSlots: [],
        itemLocation: "Indira's Flat",
        stashGameId: null,
      },
    ]);
    const response = await patchInventory({
      action: "leave",
      placeName: "indira flat",
    });
    expect(response.status).toBe(200);
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledWith({
      where: { id: { in: ["ic-1"] } },
      data: { itemLocation: "Indira's Flat", stashGameId: null },
    });
    expect(itemCharacterFindManyMock).not.toHaveBeenCalled();
  });

  it("stores the place and leaves the game empty when no game is active", async () => {
    mockHolding();
    itemCharacterFindManyMock.mockResolvedValue([
      { itemLocation: "Indira's Flat" },
    ]);
    const response = await patchInventory({
      action: "leave",
      placeName: "  indira flat  ",
    });
    expect(response.status).toBe(200);
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledWith({
      where: { id: { in: ["ic-1"] } },
      data: { itemLocation: "indira flat", stashGameId: null },
    });
    expect(characterIsInGameMock).not.toHaveBeenCalled();
  });

  it("sets the item carried and clears the recorded game on take with you", async () => {
    mockHolding({
      itemLocation: "Indira's Flat",
      stashGameId: "game-1",
    });
    const response = await patchInventory({ action: "take" });
    expect(response.status).toBe(200);
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledWith({
      where: { id: { in: ["ic-1"] } },
      data: { itemLocation: "carried", stashGameId: null },
    });
  });

  it("clears bot slots when taking a bot-equipped copy with you", async () => {
    mockHolding({
      itemLocation: "bot-carried:bot-1",
      botEquipSlots: ["HAND"],
    });
    const response = await patchInventory({ action: "take" });
    expect(response.status).toBe(200);
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledWith({
      where: { id: { in: ["ic-1"] } },
      data: {
        itemLocation: "carried",
        stashGameId: null,
        botEquipSlots: [],
      },
    });
  });

  it("unequips a worn item when it is left at a place", async () => {
    mockHolding({ equipSlots: ["HAND"], isEquipped: true });
    const response = await patchInventory({
      action: "leave",
      placeName: "Locker",
    });
    expect(response.status).toBe(200);
    expect(itemCharacterUpdateManyMock).toHaveBeenCalledWith({
      where: { id: { in: ["ic-1"] } },
      data: {
        itemLocation: "Locker",
        stashGameId: null,
        equipSlots: [],
        isEquipped: false,
      },
    });
  });

  it("rejects an empty place name and does not write", async () => {
    mockHolding();
    const response = await patchInventory({
      action: "leave",
      placeName: "   ",
    });
    expect(response.status).toBe(400);
    expect((await response.json()).message).toBe("Enter a place name.");
    expectLocationUnchanged();
  });

  it("rejects a punctuation-only place name and does not write", async () => {
    mockHolding();
    const response = await patchInventory({
      action: "leave",
      placeName: "!!!",
    });
    expect(response.status).toBe(400);
    expect((await response.json()).message).toBe("Enter a place name.");
    expectLocationUnchanged();
  });

  it("rejects a name that folds to carried and does not write", async () => {
    mockHolding();
    const response = await patchInventory({
      action: "leave",
      placeName: "carried",
    });
    expect(response.status).toBe(400);
    expect((await response.json()).message).toBe(
      "That word is reserved for items the character is carrying. Choose a place name."
    );
    expectLocationUnchanged();
  });

  it("rejects a vehicle cargo or mounted location and does not write", async () => {
    mockHolding();
    const cargo = await patchInventory({
      action: "leave",
      placeName: "vehicle:vc-1",
    });
    expect(cargo.status).toBe(400);
    expect((await cargo.json()).message).toBe(
      "That name is reserved for items in or on a vehicle. Use the vehicle's cargo or mount controls, or choose a place name."
    );
    expectLocationUnchanged();

    mockHolding();
    const mounted = await patchInventory({
      action: "leave",
      placeName: "  vehicle-mounted:vc-1  ",
    });
    expect(mounted.status).toBe(400);
    expect((await mounted.json()).message).toBe(
      "That name is reserved for items in or on a vehicle. Use the vehicle's cargo or mount controls, or choose a place name."
    );
    expectLocationUnchanged();
  });

  it("equips one copy into a full set of that item's slot types", async () => {
    mockHolding({
      status: "FUNCTIONAL",
      item: {
        equippable: true,
        equipSlotTypes: ["BODY", "HEAD"],
        equipSlotCost: 1,
      },
    });
    const response = await patchInventory({ action: "equip" });
    expect(response.status).toBe(200);
    expect(updateItemCharacterMock).toHaveBeenCalledWith("ic-1", {
      equipSlots: ["BODY", "HEAD"],
      isEquipped: true,
    });
  });

  it("refuses to equip a copy that is already equipped", async () => {
    mockHolding({
      status: "FUNCTIONAL",
      equipSlots: ["HAND"],
      isEquipped: true,
      item: {
        equippable: true,
        equipSlotTypes: ["HAND"],
        equipSlotCost: 1,
      },
    });
    const response = await patchInventory({ action: "equip" });
    expect(response.status).toBe(400);
    expect((await response.json()).message).toBe(
      "This copy is already equipped"
    );
    expect(updateItemCharacterMock).not.toHaveBeenCalled();
  });

  it("does not leave the item when the caller is not signed in", async () => {
    mockHolding();
    const response = await patchInventory(
      { action: "leave", placeName: "Locker", gameId: "game-1" },
      false
    );
    expect(response.status).toBe(401);
    expectLocationUnchanged();
  });

  it("does not leave the item when the caller lacks play control", async () => {
    mockHolding();
    characterBelongsToUserMock.mockResolvedValue(false);
    const response = await patchInventory({
      action: "leave",
      placeName: "Locker",
      gameId: "game-1",
    });
    expect(response.status).toBe(403);
    expectLocationUnchanged();
  });

  it("rejects a game the character is not linked to and does not write", async () => {
    mockHolding();
    characterIsInGameMock.mockResolvedValue(false);
    const response = await patchInventory({
      action: "leave",
      placeName: "Locker",
      gameId: "game-1",
    });
    expect(response.status).toBe(400);
    expect((await response.json()).message).toBe(
      "Character is not linked to the supplied game."
    );
    expectLocationUnchanged();
  });
});
