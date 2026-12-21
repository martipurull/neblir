import { vehicleCargoItemLocation } from "@/app/lib/constants/inventory";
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
const resolveVehicleMock = vi.fn();

vi.mock("@/app/lib/prisma/client", () => ({ prisma: store.prisma }));

vi.mock("@/app/lib/prisma/gameCharacter", () => ({
  userHasPlayControl: (...args: unknown[]) => playControlMock(...args),
}));

vi.mock("@/app/lib/prisma/vehicleCharacter", () => ({
  getCharacterVehicleRecord: async (characterId: string, id: string) => {
    const vehicle = store.state.vehicles.get(id);
    return vehicle?.characterId === characterId
      ? { ...vehicle, sourceType: "GLOBAL_VEHICLE", vehicleId: "rover" }
      : null;
  },
  resolveVehicle: (...args: unknown[]) => resolveVehicleMock(...args),
  getHydratedVehicleCharacter: async (id: string) => ({ id }),
}));

vi.mock("@/app/lib/prisma/character", () => ({
  getCharacter: vi.fn().mockResolvedValue(null),
  updateCharacter: vi.fn(),
}));

const CARGO = vehicleCargoItemLocation("vc-1");

function crate(
  id: string,
  extra: Partial<{ itemLocation: string; stashGameId: string | null }> = {}
) {
  return store.seedHolding({
    id,
    characterId: "char-1",
    sourceType: "GLOBAL_ITEM",
    itemId: "crate",
    itemLocation: extra.itemLocation ?? "carried",
    stashGameId: extra.stashGameId ?? null,
  });
}

function placeOf(id: string) {
  const row = store.state.holdings.find((holding) => holding.id === id);
  return row
    ? { itemLocation: row.itemLocation, stashGameId: row.stashGameId }
    : null;
}

function idsAt(itemLocation: string) {
  return store
    .holdingsOf("char-1")
    .filter((row) => row.itemLocation === itemLocation)
    .map((row) => row.id)
    .sort();
}

async function stow(body: unknown) {
  const { POST } =
    await import("@/app/api/characters/[id]/vehicles/[vehicleCharacterId]/cargo/route");
  return invokeRoute(
    POST,
    makeAuthedRequest(body, "user-1"),
    makeParams({ id: "char-1", vehicleCharacterId: "vc-1" })
  );
}

async function retrieve(itemCharacterId: string, body?: unknown) {
  const { DELETE } =
    await import("@/app/api/characters/[id]/vehicles/[vehicleCharacterId]/cargo/[itemCharacterId]/route");
  return invokeRoute(
    DELETE,
    makeAuthedRequest(body, "user-1"),
    makeParams({ id: "char-1", vehicleCharacterId: "vc-1", itemCharacterId })
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  store.reset();
  playControlMock.mockResolvedValue(true);
  resolveVehicleMock.mockResolvedValue({ maxCargoWeightKg: null });
  store.state.vehicles.set("vc-1", { id: "vc-1", characterId: "char-1" });
  store.state.items.set("crate", {
    id: "crate",
    maxUses: null,
    name: "Crate",
    weight: 10,
  });
});

describe("POST /api/characters/[id]/vehicles/[vehicleCharacterId]/cargo", () => {
  it("returns 401 when unauthenticated", async () => {
    const { POST } =
      await import("@/app/api/characters/[id]/vehicles/[vehicleCharacterId]/cargo/route");
    const response = await invokeRoute(
      POST,
      makeUnauthedRequest({ itemCharacterId: "ic-1" }),
      makeParams({ id: "char-1", vehicleCharacterId: "vc-1" })
    );
    expect(response.status).toBe(401);
  });

  it("returns 404 when the vehicle is missing and writes nothing", async () => {
    store.state.vehicles.clear();
    crate("ic-1");
    const response = await stow({ itemCharacterId: "ic-1" });
    expect(response.status).toBe(404);
    expect(placeOf("ic-1")?.itemLocation).toBe("carried");
  });

  it("stows 3 of 5 crates: the opened copy first, then the oldest in its Stack", async () => {
    for (const id of ["ic-1", "ic-2", "ic-3", "ic-4", "ic-5"]) crate(id);

    const response = await stow({ itemCharacterId: "ic-4", count: 3 });

    expect(response.status).toBe(201);
    expect(idsAt(CARGO)).toEqual(["ic-1", "ic-2", "ic-4"]);
    expect(idsAt("carried")).toEqual(["ic-3", "ic-5"]);
  });

  it("stows one copy when no count is sent", async () => {
    crate("ic-1");
    crate("ic-2");
    const response = await stow({ itemCharacterId: "ic-2" });
    expect(response.status).toBe(201);
    expect(idsAt(CARGO)).toEqual(["ic-2"]);
  });

  it("clears the recorded game of a stashed copy it stows", async () => {
    crate("ic-1", { itemLocation: "Indira's Flat", stashGameId: "game-1" });
    const response = await stow({ itemCharacterId: "ic-1" });
    expect(response.status).toBe(201);
    expect(placeOf("ic-1")).toEqual({ itemLocation: CARGO, stashGameId: null });
  });

  it("refuses copies whose total weight is past the cargo max and allows a count that fits", async () => {
    resolveVehicleMock.mockResolvedValue({ maxCargoWeightKg: 25 });
    crate("ic-0", { itemLocation: CARGO });
    for (const id of ["ic-1", "ic-2", "ic-3"]) crate(id);

    const refused = await stow({ itemCharacterId: "ic-1", count: 2 });
    expect(refused.status).toBe(409);
    expect((await refused.json()).message).toBe(
      "Stowing 2 copies would exceed cargo capacity (25 kg)"
    );
    expect(idsAt(CARGO)).toEqual(["ic-0"]);

    const allowed = await stow({ itemCharacterId: "ic-1", count: 1 });
    expect(allowed.status).toBe(201);
    expect(idsAt(CARGO)).toEqual(["ic-0", "ic-1"]);
  });

  it("returns 409 when the count is larger than the opened copy's Stack and writes nothing", async () => {
    crate("ic-1");
    crate("ic-2");
    const response = await stow({ itemCharacterId: "ic-1", count: 3 });
    expect(response.status).toBe(409);
    expect((await response.json()).message).toBe(
      "Count is larger than this Stack"
    );
    expect(idsAt(CARGO)).toEqual([]);
  });

  it("returns 400 for a count above 99 and writes nothing", async () => {
    crate("ic-1");
    const response = await stow({ itemCharacterId: "ic-1", count: 100 });
    expect(response.status).toBe(400);
    expect(idsAt(CARGO)).toEqual([]);
  });

  it("refuses to stow an item that is already on a bot", async () => {
    crate("ic-1", { itemLocation: "bot-installed:hold-1" });
    const response = await stow({ itemCharacterId: "ic-1" });
    expect(response.status).toBe(409);
    expect((await response.json()).message).toBe(
      "That item is already on a bot"
    );
    expect(placeOf("ic-1")?.itemLocation).toBe("bot-installed:hold-1");
  });
});

describe("DELETE /api/characters/[id]/vehicles/[vehicleCharacterId]/cargo/[itemCharacterId]", () => {
  it("returns 401 when unauthenticated", async () => {
    const { DELETE } =
      await import("@/app/api/characters/[id]/vehicles/[vehicleCharacterId]/cargo/[itemCharacterId]/route");
    const response = await invokeRoute(
      DELETE,
      makeUnauthedRequest(),
      makeParams({
        id: "char-1",
        vehicleCharacterId: "vc-1",
        itemCharacterId: "ic-1",
      })
    );
    expect(response.status).toBe(401);
  });

  it("returns 403 without play control and writes nothing", async () => {
    playControlMock.mockResolvedValue(false);
    crate("ic-1", { itemLocation: CARGO });
    const response = await retrieve("ic-1");
    expect(response.status).toBe(403);
    expect(idsAt(CARGO)).toEqual(["ic-1"]);
  });

  it("returns 404 when the vehicle is missing", async () => {
    store.state.vehicles.clear();
    crate("ic-1", { itemLocation: CARGO });
    const response = await retrieve("ic-1");
    expect(response.status).toBe(404);
    expect(idsAt(CARGO)).toEqual(["ic-1"]);
  });

  it("returns 404 when the copy is not in this vehicle's cargo", async () => {
    crate("ic-1");
    const response = await retrieve("ic-1");
    expect(response.status).toBe(404);
  });

  it("retrieves one copy carried, with no recorded game, when no body is sent", async () => {
    crate("ic-1", { itemLocation: CARGO, stashGameId: "game-1" });
    crate("ic-2", { itemLocation: CARGO });
    const response = await retrieve("ic-1");
    expect(response.status).toBe(200);
    expect(placeOf("ic-1")).toEqual({
      itemLocation: "carried",
      stashGameId: null,
    });
    expect(idsAt(CARGO)).toEqual(["ic-2"]);
  });

  it("retrieves 2 of 3: the opened copy first, then the oldest in its Stack", async () => {
    for (const id of ["ic-1", "ic-2", "ic-3"]) {
      crate(id, { itemLocation: CARGO });
    }
    const response = await retrieve("ic-3", { count: 2 });
    expect(response.status).toBe(200);
    expect(idsAt("carried")).toEqual(["ic-1", "ic-3"]);
    expect(idsAt(CARGO)).toEqual(["ic-2"]);
  });

  it("returns 409 when the count is larger than the opened copy's Stack and writes nothing", async () => {
    crate("ic-1", { itemLocation: CARGO });
    crate("ic-2", { itemLocation: CARGO });
    const response = await retrieve("ic-1", { count: 3 });
    expect(response.status).toBe(409);
    expect((await response.json()).message).toBe(
      "Count is larger than this Stack"
    );
    expect(idsAt(CARGO)).toEqual(["ic-1", "ic-2"]);
  });

  it("returns 400 for a count below 1 and writes nothing", async () => {
    crate("ic-1", { itemLocation: CARGO });
    const response = await retrieve("ic-1", { count: 0 });
    expect(response.status).toBe(400);
    expect(idsAt(CARGO)).toEqual(["ic-1"]);
  });
});
