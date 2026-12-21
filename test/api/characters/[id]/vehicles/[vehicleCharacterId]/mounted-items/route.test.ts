import { vehicleMountedItemLocation } from "@/app/lib/constants/inventory";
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
const getCharacterMock = vi.fn();
const updateCharacterMock = vi.fn();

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
  getCharacter: (...args: unknown[]) => getCharacterMock(...args),
  updateCharacter: (...args: unknown[]) => updateCharacterMock(...args),
}));

vi.mock("@/app/lib/equipCombatUtils", () => ({
  computeCombatInfoUpdateForCharacter: () => ({ armourMod: 0 }),
}));

const MOUNTED = vehicleMountedItemLocation("vc-1");

function turret(
  id: string,
  extra: Partial<{ itemLocation: string; equipSlots: string[] }> = {}
) {
  return store.seedHolding({
    id,
    characterId: "char-1",
    sourceType: "GLOBAL_ITEM",
    itemId: "turret",
    itemLocation: extra.itemLocation ?? "carried",
    equipSlots: extra.equipSlots ?? [],
    isEquipped: (extra.equipSlots?.length ?? 0) > 0,
  });
}

function mountedTurret(id: string) {
  turret(id, { itemLocation: MOUNTED });
  store.state.mountLinks.push({
    id: `mount-${id}`,
    vehicleCharacterId: "vc-1",
    itemCharacterId: id,
    mountSlot: null,
    createdAt: new Date(0),
  });
}

function idsAt(itemLocation: string) {
  return store
    .holdingsOf("char-1")
    .filter((row) => row.itemLocation === itemLocation)
    .map((row) => row.id)
    .sort();
}

async function mount(body: unknown) {
  const { POST } =
    await import("@/app/api/characters/[id]/vehicles/[vehicleCharacterId]/mounted-items/route");
  return invokeRoute(
    POST,
    makeAuthedRequest(body, "user-1"),
    makeParams({ id: "char-1", vehicleCharacterId: "vc-1" })
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  store.reset();
  playControlMock.mockResolvedValue(true);
  resolveVehicleMock.mockResolvedValue({ maxMountedItems: 2 });
  getCharacterMock.mockResolvedValue(null);
  store.state.vehicles.set("vc-1", { id: "vc-1", characterId: "char-1" });
  store.state.items.set("turret", {
    id: "turret",
    maxUses: null,
    name: "Turret",
    weight: 20,
    vehicleMountable: true,
  });
});

describe("GET /api/characters/[id]/vehicles/[vehicleCharacterId]/mounted-items", () => {
  it("returns 401 when unauthenticated", async () => {
    const { GET } =
      await import("@/app/api/characters/[id]/vehicles/[vehicleCharacterId]/mounted-items/route");
    const response = await invokeRoute(
      GET,
      makeUnauthedRequest(),
      makeParams({ id: "char-1", vehicleCharacterId: "vc-1" })
    );
    expect(response.status).toBe(401);
  });

  it("lists one row per mounted copy", async () => {
    mountedTurret("ic-1");
    mountedTurret("ic-2");
    const { GET } =
      await import("@/app/api/characters/[id]/vehicles/[vehicleCharacterId]/mounted-items/route");
    const response = await invokeRoute(
      GET,
      makeAuthedRequest(undefined, "user-1"),
      makeParams({ id: "char-1", vehicleCharacterId: "vc-1" })
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as Array<{
      itemCharacterId: string;
      itemCharacter: { item: { name: string } };
    }>;
    expect(
      body.map((row) => [row.itemCharacterId, row.itemCharacter.item.name])
    ).toEqual([
      ["ic-1", "Turret"],
      ["ic-2", "Turret"],
    ]);
  });
});

describe("POST /api/characters/[id]/vehicles/[vehicleCharacterId]/mounted-items", () => {
  it("returns 404 when the vehicle is missing and writes nothing", async () => {
    store.state.vehicles.clear();
    turret("ic-1");
    const response = await mount({ itemCharacterId: "ic-1" });
    expect(response.status).toBe(404);
    expect(store.state.mountLinks).toEqual([]);
  });

  it("mounts one copy of a Stack of 3 and leaves the other two carried", async () => {
    for (const id of ["ic-1", "ic-2", "ic-3"]) turret(id);

    const response = await mount({ itemCharacterId: "ic-1" });

    expect(response.status).toBe(201);
    expect(idsAt(MOUNTED)).toEqual(["ic-1"]);
    expect(idsAt("carried")).toEqual(["ic-2", "ic-3"]);
    expect(
      store.state.mountLinks.map((link) => [
        link.vehicleCharacterId,
        link.itemCharacterId,
      ])
    ).toEqual([["vc-1", "ic-1"]]);
    expect(updateCharacterMock).not.toHaveBeenCalled();
  });

  it("counts each mounted copy against the cap", async () => {
    mountedTurret("ic-1");
    mountedTurret("ic-2");
    turret("ic-3");

    const response = await mount({ itemCharacterId: "ic-3" });

    expect(response.status).toBe(409);
    expect((await response.json()).message).toBe(
      "This vehicle can only mount 2 items"
    );
    expect(idsAt("carried")).toEqual(["ic-3"]);
    expect(store.state.mountLinks).toHaveLength(2);
  });

  it("refuses another mount while over the cap and writes nothing", async () => {
    mountedTurret("ic-1");
    mountedTurret("ic-2");
    mountedTurret("ic-3");
    turret("ic-4");

    const response = await mount({ itemCharacterId: "ic-4" });

    expect(response.status).toBe(409);
    expect((await response.json()).message).toBe(
      "This vehicle has 3 mounted items, over its cap of 2. Detach items before mounting another."
    );
    expect(idsAt("carried")).toEqual(["ic-4"]);
    expect(store.state.mountLinks).toHaveLength(3);
  });

  it("unequips the copy it mounts and recomputes combat information", async () => {
    turret("ic-1", { equipSlots: ["HAND"] });
    getCharacterMock.mockResolvedValue({ combatInformation: { armourMod: 1 } });

    const response = await mount({ itemCharacterId: "ic-1" });

    expect(response.status).toBe(201);
    expect(store.state.holdings.find((row) => row.id === "ic-1")).toMatchObject(
      {
        itemLocation: MOUNTED,
        isEquipped: false,
        equipSlots: [],
      }
    );
    expect(updateCharacterMock).toHaveBeenCalledWith("char-1", {
      combatInformation: { armourMod: 0 },
    });
  });
});
