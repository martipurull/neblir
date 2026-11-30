import { beforeEach, describe, expect, it, vi } from "vitest";
import { invokeRoute, makeAuthedRequest, makeParams } from "../helpers";

const getUniqueVehicleMock = vi.fn();
const updateUniqueVehicleMock = vi.fn();
const getGameMock = vi.fn();

vi.mock("@/app/lib/prisma/uniqueVehicle", () => ({
  getResolvedUniqueVehicle: vi.fn(),
  getUniqueVehicle: (...args: unknown[]) => getUniqueVehicleMock(...args),
  updateUniqueVehicle: (...args: unknown[]) => updateUniqueVehicleMock(...args),
  deleteUniqueVehicle: vi.fn(),
}));

vi.mock("@/app/lib/prisma/vehicleCharacter", () => ({
  deleteLiveInstancesForUniqueVehicle: vi.fn(),
}));

vi.mock("@/app/lib/prisma/game", () => ({
  getGame: (...args: unknown[]) => getGameMock(...args),
  userIsInGame: vi.fn(),
}));

describe("PATCH /api/unique-vehicles/[id] description", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUniqueVehicleMock.mockResolvedValue({
      id: "u-1",
      ownerUserId: "user-1",
      gameId: "g-1",
    });
    getGameMock.mockResolvedValue({ id: "g-1", gameMaster: "gm-1" });
    updateUniqueVehicleMock.mockImplementation(
      async (_id: string, data: Record<string, unknown>) => ({
        id: "u-1",
        ...data,
      })
    );
  });

  it("returns a unique vehicle description's saved HTML unchanged", async () => {
    const description = "<p>Armoured hull with a welded seam.</p>";
    const { PATCH } = await import("@/app/api/unique-vehicles/[id]/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({ descriptionOverride: description }, "user-1"),
      makeParams({ id: "u-1" })
    );
    expect(response.status).toBe(200);
    expect(updateUniqueVehicleMock).toHaveBeenCalledWith("u-1", {
      descriptionOverride: description,
    });
    await expect(response.json()).resolves.toMatchObject({
      descriptionOverride: description,
    });
  });

  it("returns a unique vehicle description that was saved as plain text", async () => {
    const { PATCH } = await import("@/app/api/unique-vehicles/[id]/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({ descriptionOverride: "Riveted hull." }, "user-1"),
      makeParams({ id: "u-1" })
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      descriptionOverride: "Riveted hull.",
    });
  });

  it("stores a blank unique vehicle description as blank", async () => {
    const { PATCH } = await import("@/app/api/unique-vehicles/[id]/route");
    const response = await invokeRoute(
      PATCH,
      makeAuthedRequest({ descriptionOverride: "" }, "user-1"),
      makeParams({ id: "u-1" })
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      descriptionOverride: "",
    });
  });
});
