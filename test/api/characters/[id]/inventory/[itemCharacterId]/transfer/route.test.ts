import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  invokeRoute,
  makeAuthedRequest,
  makeParams,
  makeUnauthedRequest,
} from "../../../../../helpers";
import { createItemHoldingStore } from "../../../../../itemHoldingStore";

const store = createItemHoldingStore();
const playControlMock = vi.fn();
const validateMock = vi.fn();

vi.mock("@/app/lib/prisma/client", () => ({ prisma: store.prisma }));

vi.mock("@/app/lib/prisma/gameCharacter", () => ({
  userHasPlayControl: (...args: unknown[]) => playControlMock(...args),
}));

vi.mock("@/app/lib/prisma/inventoryTransfer", async (importOriginal) => {
  const mod = (await importOriginal()) as Record<string, unknown>;
  return {
    ...mod,
    validateInventoryTransferParties: (...args: unknown[]) =>
      validateMock(...args),
  };
});

vi.mock("@/app/lib/prisma/character", () => ({
  getCharacter: vi.fn().mockResolvedValue(null),
  updateCharacter: vi.fn(),
}));

function siikeGun(
  id: string,
  extra: Partial<{
    characterId: string;
    currentUses: number;
    customName: string | null;
    status: string;
    itemLocation: string;
    stashGameId: string | null;
    isEquipped: boolean;
    equipSlots: string[];
    botEquipSlots: string[];
  }> = {}
) {
  return store.seedHolding({
    id,
    characterId: extra.characterId ?? "char-1",
    sourceType: "GLOBAL_ITEM",
    itemId: "siike-gun",
    currentUses: extra.currentUses ?? 0,
    customName: extra.customName ?? null,
    status: extra.status ?? "FUNCTIONAL",
    itemLocation: extra.itemLocation ?? "carried",
    stashGameId: extra.stashGameId ?? null,
    isEquipped: extra.isEquipped ?? false,
    equipSlots: extra.equipSlots ?? [],
    botEquipSlots: extra.botEquipSlots ?? [],
  });
}

async function give(
  body: unknown,
  itemCharacterId = "ic-1",
  characterId = "char-1"
) {
  const { POST } =
    await import("@/app/api/characters/[id]/inventory/[itemCharacterId]/transfer/route");
  return invokeRoute(
    POST,
    makeAuthedRequest(body, "user-1"),
    makeParams({ id: characterId, itemCharacterId })
  );
}

describe("POST /api/characters/[id]/inventory/[itemCharacterId]/transfer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.reset();
    playControlMock.mockResolvedValue(true);
    validateMock.mockResolvedValue(null);
    store.state.items.set("siike-gun", { id: "siike-gun", maxUses: 6 });
  });

  it("returns 401 when unauthenticated", async () => {
    const { POST } =
      await import("@/app/api/characters/[id]/inventory/[itemCharacterId]/transfer/route");
    const response = await invokeRoute(
      POST,
      makeUnauthedRequest(),
      makeParams({ id: "char-1", itemCharacterId: "ic-1" })
    );
    expect(response.status).toBe(401);
  });

  it("returns 403 when character does not belong to user", async () => {
    playControlMock.mockResolvedValue(false);
    siikeGun("ic-1");
    const response = await give({ toCharacterId: "char-2", count: 1 });
    expect(response.status).toBe(403);
    expect(store.holdingsOf("char-1")).toHaveLength(1);
  });

  it("returns 409 when the count is larger than the opened copy's Stack and writes nothing", async () => {
    siikeGun("ic-1", { itemLocation: "Locker", stashGameId: "game-1" });
    siikeGun("ic-2", { itemLocation: "Locker", stashGameId: "game-1" });
    siikeGun("ic-3");
    const response = await give({ toCharacterId: "char-2", count: 3 }, "ic-1");
    expect(response.status).toBe(409);
    expect((await response.json()).message).toBe(
      "Count is larger than this Stack"
    );
    expect(store.holdingsOf("char-1").map((row) => row.id)).toEqual([
      "ic-1",
      "ic-2",
      "ic-3",
    ]);
    expect(store.holdingsOf("char-2")).toEqual([]);
  });

  it("returns 400 for a count above 99 and writes nothing", async () => {
    siikeGun("ic-1");
    const response = await give({ toCharacterId: "char-2", count: 100 });
    expect(response.status).toBe(400);
    expect(store.holdingsOf("char-1")).toHaveLength(1);
    expect(store.holdingsOf("char-2")).toEqual([]);
  });

  it("returns 404 when inventory row missing", async () => {
    const response = await give({ toCharacterId: "char-2", count: 1 });
    expect(response.status).toBe(404);
  });

  it("returns 403 when validateInventoryTransferParties fails", async () => {
    siikeGun("ic-1");
    validateMock.mockResolvedValue({ message: "nope", status: 403 });
    const response = await give({ toCharacterId: "char-2", count: 1 });
    expect(response.status).toBe(403);
    expect(store.holdingsOf("char-1")).toHaveLength(1);
    expect(store.holdingsOf("char-2")).toEqual([]);
  });

  it("gives 1 of 3 stashed copies: the gifted copy arrives carried and the other two stay stashed", async () => {
    siikeGun("ic-1", {
      itemLocation: "Indira's Flat",
      stashGameId: "game-1",
      currentUses: 4,
    });
    siikeGun("ic-2", {
      itemLocation: "Indira's Flat",
      stashGameId: "game-1",
      currentUses: 2,
    });
    siikeGun("ic-3", {
      itemLocation: "Indira's Flat",
      stashGameId: "game-1",
      currentUses: 6,
    });
    siikeGun("ic-recipient-a", {
      characterId: "char-2",
      itemLocation: "Indira's Flat",
      stashGameId: "game-1",
      currentUses: 2,
    });
    siikeGun("ic-recipient-b", {
      characterId: "char-2",
      itemLocation: "Indira's Flat",
      stashGameId: "game-1",
      currentUses: 5,
    });

    const response = await give({ toCharacterId: "char-2", count: 1 }, "ic-1");
    expect(response.status).toBe(200);

    expect(store.state.holdings.find((row) => row.id === "ic-1")).toEqual(
      expect.objectContaining({
        characterId: "char-2",
        currentUses: 4,
        customName: null,
        status: "FUNCTIONAL",
        itemLocation: "carried",
        stashGameId: null,
        isEquipped: false,
        equipSlots: [],
        botEquipSlots: [],
      })
    );
    expect(
      store.holdingsOf("char-1").map((row) => ({
        id: row.id,
        itemLocation: row.itemLocation,
        stashGameId: row.stashGameId,
      }))
    ).toEqual([
      {
        id: "ic-2",
        itemLocation: "Indira's Flat",
        stashGameId: "game-1",
      },
      {
        id: "ic-3",
        itemLocation: "Indira's Flat",
        stashGameId: "game-1",
      },
    ]);
    expect(
      store
        .holdingsOf("char-2")
        .filter((row) => row.id !== "ic-1")
        .map((row) => ({
          id: row.id,
          currentUses: row.currentUses,
          itemLocation: row.itemLocation,
          stashGameId: row.stashGameId,
        }))
    ).toEqual([
      {
        id: "ic-recipient-a",
        currentUses: 2,
        itemLocation: "Indira's Flat",
        stashGameId: "game-1",
      },
      {
        id: "ic-recipient-b",
        currentUses: 5,
        itemLocation: "Indira's Flat",
        stashGameId: "game-1",
      },
    ]);
  });

  it("keeps a gifted copy's charges, status, and nickname", async () => {
    siikeGun("ic-1", {
      itemLocation: "Indira's Flat",
      stashGameId: "game-1",
      currentUses: 4,
      customName: "Lucky",
      status: "DAMAGED",
    });

    const response = await give({ toCharacterId: "char-2", count: 1 }, "ic-1");
    expect(response.status).toBe(200);
    expect(store.state.holdings.find((row) => row.id === "ic-1")).toEqual(
      expect.objectContaining({
        characterId: "char-2",
        currentUses: 4,
        customName: "Lucky",
        status: "DAMAGED",
        itemLocation: "carried",
        stashGameId: null,
      })
    );
  });

  it("gives 2 of 5: the opened copy first, then the oldest in its Stack", async () => {
    for (const id of ["ic-1", "ic-2", "ic-3", "ic-4", "ic-5"]) {
      siikeGun(id);
    }
    const response = await give({ toCharacterId: "char-2", count: 2 }, "ic-3");
    expect(response.status).toBe(200);
    expect(
      store
        .holdingsOf("char-2")
        .map((row) => row.id)
        .sort()
    ).toEqual(["ic-1", "ic-3"]);
    expect(store.holdingsOf("char-1").map((row) => row.id)).toEqual([
      "ic-2",
      "ic-4",
      "ic-5",
    ]);
  });

  it("leaves the recipient's placed copy in place and delivers the gift carried", async () => {
    siikeGun("ic-1", {
      itemLocation: "bot-installed:hold-1",
      isEquipped: true,
      equipSlots: ["HAND"],
      botEquipSlots: ["HAND"],
    });
    store.state.installLinks.push({ itemCharacterId: "ic-1" });
    siikeGun("ic-recipient", {
      characterId: "char-2",
      itemLocation: "bot-installed:hold-2",
      botEquipSlots: ["HAND"],
    });
    store.state.installLinks.push({ itemCharacterId: "ic-recipient" });

    const response = await give({ toCharacterId: "char-2", count: 1 }, "ic-1");
    expect(response.status).toBe(200);

    expect(store.state.holdings.find((row) => row.id === "ic-1")).toEqual(
      expect.objectContaining({
        characterId: "char-2",
        itemLocation: "carried",
        stashGameId: null,
        isEquipped: false,
        equipSlots: [],
        botEquipSlots: [],
      })
    );
    expect(
      store.state.holdings.find((row) => row.id === "ic-recipient")
    ).toEqual(
      expect.objectContaining({
        characterId: "char-2",
        itemLocation: "bot-installed:hold-2",
        botEquipSlots: ["HAND"],
      })
    );
    expect(store.state.installLinks).toEqual([
      { itemCharacterId: "ic-recipient" },
    ]);
  });
});
