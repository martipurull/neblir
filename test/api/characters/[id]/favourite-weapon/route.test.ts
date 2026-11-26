import { PathName } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  invokeRoute,
  makeAuthedRequest,
  makeParams,
  makeUnauthedRequest,
} from "../../../helpers";

const characterBelongsToUserMock = vi.fn();
const listCharacterOwnerIdsMock = vi.fn();
const listCharacterGameIdsMock = vi.fn();
const getCharacterPathsMock = vi.fn();
const getItemMock = vi.fn();
const getResolvedUniqueItemMock = vi.fn();
const getCustomItemMock = vi.fn();
const updatePathCharacterMock = vi.fn();
const getCharacterMock = vi.fn();
const safeParseMock = vi.fn();

const prismaMock = {
  item: { findMany: vi.fn() },
  uniqueItem: { findMany: vi.fn() },
  customItem: { findMany: vi.fn() },
  characterUser: { findMany: vi.fn() },
  gameCharacter: { findMany: vi.fn() },
};

vi.mock("@/app/lib/prisma/client", () => ({
  prisma: prismaMock,
}));
vi.mock("@/app/lib/prisma/characterUser", () => ({
  characterBelongsToUser: characterBelongsToUserMock,
  listCharacterOwnerIds: listCharacterOwnerIdsMock,
}));
vi.mock("@/app/lib/prisma/gameCharacter", () => ({
  listCharacterGameIds: listCharacterGameIdsMock,
}));
vi.mock("@/app/lib/prisma/pathCharacter", () => ({
  getCharacterPaths: getCharacterPathsMock,
  updatePathCharacter: updatePathCharacterMock,
}));
vi.mock("@/app/lib/prisma/item", () => ({
  getItem: getItemMock,
}));
vi.mock("@/app/lib/prisma/uniqueItem", () => ({
  getResolvedUniqueItem: getResolvedUniqueItemMock,
}));
vi.mock("@/app/lib/prisma/customItem", () => ({
  getCustomItem: getCustomItemMock,
}));
vi.mock("@/app/lib/prisma/character", () => ({
  getCharacter: getCharacterMock,
}));
vi.mock("@/app/lib/types/path", () => ({
  soldierFavouriteWeaponUpdateSchema: { safeParse: safeParseMock },
}));

const savedCharacter = {
  id: "char-1",
  generalInformation: { name: "N", surname: "V", level: 1 },
  health: {},
  combatInformation: {},
  innateAttributes: {},
  learnedSkills: { generalSkills: {}, specialSkills: [] },
  wallet: [],
  inventory: [],
  notes: [],
  paths: [],
  features: [],
};

function soldierPaths() {
  return [
    {
      id: "pc-1",
      pathId: "path-1",
      path: { name: PathName.SOLDIER },
    },
  ];
}

function parseFavourite(
  favouriteWeapon: {
    sourceType: "GLOBAL_ITEM" | "CUSTOM_ITEM" | "UNIQUE_ITEM";
    recordId: string;
  } | null
) {
  safeParseMock.mockReturnValue({
    success: true,
    data: { pathId: "path-1", favouriteWeapon },
  });
}

describe("/api/characters/[id]/favourite-weapon PATCH", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    characterBelongsToUserMock.mockResolvedValue(true);
    listCharacterOwnerIdsMock.mockResolvedValue(["user-1"]);
    listCharacterGameIdsMock.mockResolvedValue(["game-1"]);
    getCharacterPathsMock.mockResolvedValue(soldierPaths());
    updatePathCharacterMock.mockResolvedValue({});
    getCharacterMock.mockResolvedValue(savedCharacter);
    prismaMock.item.findMany.mockResolvedValue([]);
    prismaMock.uniqueItem.findMany.mockResolvedValue([]);
    prismaMock.customItem.findMany.mockResolvedValue([]);
    prismaMock.characterUser.findMany.mockResolvedValue([]);
    prismaMock.gameCharacter.findMany.mockResolvedValue([]);
  });

  it("returns 400 on invalid body", async () => {
    safeParseMock.mockReturnValue({
      success: false,
      error: { issues: [{ message: "invalid" }] },
    });
    const { PATCH } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({}),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(400);
  });

  it("returns 400 when path is not Soldier", async () => {
    parseFavourite({ sourceType: "GLOBAL_ITEM", recordId: "item-1" });
    getCharacterPathsMock.mockResolvedValue([
      {
        id: "pc-1",
        pathId: "path-1",
        path: { name: PathName.SLEUTH },
      },
    ]);
    const { PATCH } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({}),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(400);
    expect(updatePathCharacterMock).not.toHaveBeenCalled();
  });

  it("returns 404 when the Official weapon is missing", async () => {
    parseFavourite({ sourceType: "GLOBAL_ITEM", recordId: "missing" });
    getItemMock.mockResolvedValue(null);
    const { PATCH } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({}),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(404);
    const body = (await response.json()) as { message: string };
    expect(body.message).toBe("Weapon not found in catalogue");
    expect(updatePathCharacterMock).not.toHaveBeenCalled();
  });

  it("returns 404 when the unique weapon is missing", async () => {
    parseFavourite({ sourceType: "UNIQUE_ITEM", recordId: "missing" });
    getResolvedUniqueItemMock.mockResolvedValue(null);
    const { PATCH } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({}),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(404);
    expect(updatePathCharacterMock).not.toHaveBeenCalled();
  });

  it("returns 404 when the custom weapon is missing", async () => {
    parseFavourite({ sourceType: "CUSTOM_ITEM", recordId: "missing" });
    getCustomItemMock.mockResolvedValue(null);
    const { PATCH } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({}),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(404);
    expect(updatePathCharacterMock).not.toHaveBeenCalled();
  });

  it("clears the favourite weapon", async () => {
    parseFavourite(null);
    const { PATCH } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({}),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(200);
    expect(updatePathCharacterMock).toHaveBeenCalledWith("pc-1", {
      favouriteWeaponSourceType: null,
      favouriteWeaponItemId: null,
    });
  });

  it("returns 400 when the Official item is not a weapon", async () => {
    parseFavourite({ sourceType: "GLOBAL_ITEM", recordId: "item-1" });
    getItemMock.mockResolvedValue({ id: "item-1", type: "GENERAL_ITEM" });
    const { PATCH } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({}),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(400);
    expect(updatePathCharacterMock).not.toHaveBeenCalled();
  });

  it("returns 400 when a unique item owned by an Owner is not a weapon", async () => {
    parseFavourite({ sourceType: "UNIQUE_ITEM", recordId: "unique-1" });
    getResolvedUniqueItemMock.mockResolvedValue({
      ownerUserId: "user-1",
      resolvedItem: { type: "GENERAL_ITEM" },
    });
    const { PATCH } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({}),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(400);
    const body = (await response.json()) as { message: string };
    expect(body.message).toBe("Selected catalogue item is not a weapon");
    expect(updatePathCharacterMock).not.toHaveBeenCalled();
  });

  it("returns 400 when the unique weapon is owned by someone else", async () => {
    parseFavourite({ sourceType: "UNIQUE_ITEM", recordId: "unique-1" });
    listCharacterOwnerIdsMock.mockResolvedValue(["user-1", "user-2"]);
    getResolvedUniqueItemMock.mockResolvedValue({
      ownerUserId: "user-9",
      resolvedItem: { type: "WEAPON" },
    });
    const { PATCH } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({}),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(400);
    const body = (await response.json()) as { message: string };
    expect(body.message).toBe("That unique weapon is owned by someone else");
    expect(updatePathCharacterMock).not.toHaveBeenCalled();
  });

  it("returns 400 when the custom weapon is from a game the character is not linked to", async () => {
    parseFavourite({ sourceType: "CUSTOM_ITEM", recordId: "custom-1" });
    listCharacterGameIdsMock.mockResolvedValue(["game-1"]);
    getCustomItemMock.mockResolvedValue({
      id: "custom-1",
      type: "WEAPON",
      gameId: "game-2",
    });
    const { PATCH } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({}),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(400);
    const body = (await response.json()) as { message: string };
    expect(body.message).toBe(
      "That custom weapon is from a game this character is not linked to"
    );
    expect(updatePathCharacterMock).not.toHaveBeenCalled();
  });

  it("accepts an Official weapon that is not in inventory", async () => {
    parseFavourite({ sourceType: "GLOBAL_ITEM", recordId: "item-1" });
    getItemMock.mockResolvedValue({ id: "item-1", type: "WEAPON" });
    const { PATCH } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({}),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(200);
    expect(updatePathCharacterMock).toHaveBeenCalledWith("pc-1", {
      favouriteWeaponSourceType: "GLOBAL_ITEM",
      favouriteWeaponItemId: "item-1",
    });
  });

  it("accepts a unique weapon owned by an Owner when it is not in inventory", async () => {
    parseFavourite({ sourceType: "UNIQUE_ITEM", recordId: "unique-1" });
    listCharacterOwnerIdsMock.mockResolvedValue(["user-1", "user-2"]);
    getResolvedUniqueItemMock.mockResolvedValue({
      ownerUserId: "user-2",
      resolvedItem: { type: "WEAPON" },
    });
    const { PATCH } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({}),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(200);
    expect(updatePathCharacterMock).toHaveBeenCalledWith("pc-1", {
      favouriteWeaponSourceType: "UNIQUE_ITEM",
      favouriteWeaponItemId: "unique-1",
    });
  });

  it("accepts a custom weapon from a linked game when it is not in inventory", async () => {
    parseFavourite({ sourceType: "CUSTOM_ITEM", recordId: "custom-1" });
    getCustomItemMock.mockResolvedValue({
      id: "custom-1",
      type: "WEAPON",
      gameId: "game-1",
    });
    const { PATCH } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({}),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(200);
    expect(updatePathCharacterMock).toHaveBeenCalledWith("pc-1", {
      favouriteWeaponSourceType: "CUSTOM_ITEM",
      favouriteWeaponItemId: "custom-1",
    });
  });
});

describe("/api/characters/[id]/favourite-weapon GET", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    characterBelongsToUserMock.mockResolvedValue(true);
    prismaMock.characterUser.findMany.mockResolvedValue([
      { userId: "user-1" },
      { userId: "user-2" },
    ]);
    prismaMock.gameCharacter.findMany.mockResolvedValue([{ gameId: "game-1" }]);
    prismaMock.item.findMany.mockResolvedValue([
      { id: "rifle", name: "Rifle", type: "WEAPON" },
      { id: "pack", name: "Pack", type: "GENERAL_ITEM" },
    ]);
    prismaMock.customItem.findMany.mockResolvedValue([
      { id: "spear", name: "Spear", type: "WEAPON", gameId: "game-1" },
      { id: "rope", name: "Rope", type: "GENERAL_ITEM", gameId: "game-1" },
      {
        id: "other-spear",
        name: "Other spear",
        type: "WEAPON",
        gameId: "game-2",
      },
    ]);
    prismaMock.uniqueItem.findMany.mockResolvedValue([
      {
        id: "unique-rifle",
        ownerUserId: "user-2",
        sourceType: "GLOBAL_ITEM",
        itemId: "rifle",
        nameOverride: "Old Rifle",
      },
      {
        id: "unique-other",
        ownerUserId: "user-9",
        sourceType: "GLOBAL_ITEM",
        itemId: "rifle",
        nameOverride: null,
      },
      {
        id: "unique-pack",
        ownerUserId: "user-1",
        sourceType: "GLOBAL_ITEM",
        itemId: "pack",
        nameOverride: null,
      },
      {
        id: "unique-spear",
        ownerUserId: "user-1",
        sourceType: "CUSTOM_ITEM",
        itemId: "spear",
        nameOverride: null,
      },
    ]);
  });

  it("returns 401 when unauthenticated", async () => {
    const { GET } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      GET,
      makeUnauthedRequest(),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(401);
  });

  it("returns 403 when the character is not yours", async () => {
    characterBelongsToUserMock.mockResolvedValue(false);
    const { GET } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      GET,
      makeAuthedRequest(),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(403);
  });

  it("offers Official weapons, unique weapons owned by an Owner, and custom weapons from linked games", async () => {
    const { GET } =
      await import("@/app/api/characters/[id]/favourite-weapon/route");
    const response = await invokeRoute(
      GET,
      makeAuthedRequest(),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      weapons: { sourceType: string; id: string; name: string }[];
    };
    expect(body.weapons).toEqual([
      { sourceType: "GLOBAL_ITEM", id: "rifle", name: "Rifle" },
      { sourceType: "UNIQUE_ITEM", id: "unique-rifle", name: "Old Rifle" },
      { sourceType: "UNIQUE_ITEM", id: "unique-spear", name: "Spear" },
      { sourceType: "CUSTOM_ITEM", id: "spear", name: "Spear" },
    ]);
  });
});
