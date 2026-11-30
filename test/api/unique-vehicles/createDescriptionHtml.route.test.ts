import { beforeEach, describe, expect, it, vi } from "vitest";
import { invokeRoute, makeAuthedRequest } from "../helpers";

const createUniqueVehicleMock = vi.fn();
const getGameMock = vi.fn();

vi.mock("@/app/lib/prisma/uniqueVehicle", async (importOriginal) => {
  const mod = (await importOriginal()) as Record<string, unknown>;
  return {
    ...mod,
    createUniqueVehicle: (...args: unknown[]) =>
      createUniqueVehicleMock(...args),
  };
});

vi.mock("@/app/lib/prisma/game", () => ({
  getGame: (...args: unknown[]) => getGameMock(...args),
}));

vi.mock("@/app/lib/prisma/vehicle", () => ({
  getCustomVehicle: vi.fn(),
  getVehicle: vi.fn(),
}));

const standaloneVehicle = {
  gameId: "g-1",
  sourceType: "STANDALONE" as const,
  nameOverride: "Hauler",
  confCostOverride: 40,
  maxHpOverride: 12,
  travelSpeedKmhOverride: 80,
  combatSpeedMetresOverride: 10,
  manoeuvrabilityOverride: 1,
  accelerationOverride: 1,
  maxPassengersOverride: 2,
  locomotionModesOverride: ["LAND"],
  vehicleSizeCategoryOverride: "STANDARD",
};

describe("POST /api/unique-vehicles description", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getGameMock.mockResolvedValue({ id: "g-1", gameMaster: "gm-1" });
    createUniqueVehicleMock.mockResolvedValue({ id: "u-1" });
  });

  it("stores a unique vehicle description's saved HTML unchanged", async () => {
    const description = "<p>Armoured hull with a welded seam.</p>";
    const { POST } = await import("@/app/api/unique-vehicles/route");
    const response = await invokeRoute(
      POST,
      makeAuthedRequest(
        { ...standaloneVehicle, descriptionOverride: description },
        "gm-1"
      )
    );
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ id: "u-1" });
    expect(createUniqueVehicleMock).toHaveBeenCalledWith(
      expect.objectContaining({ descriptionOverride: description })
    );
  });

  it("stores a unique vehicle description that was saved as plain text", async () => {
    const { POST } = await import("@/app/api/unique-vehicles/route");
    const response = await invokeRoute(
      POST,
      makeAuthedRequest(
        { ...standaloneVehicle, descriptionOverride: "Riveted hull." },
        "gm-1"
      )
    );
    expect(response.status).toBe(201);
    expect(createUniqueVehicleMock).toHaveBeenCalledWith(
      expect.objectContaining({ descriptionOverride: "Riveted hull." })
    );
  });

  it("stores a blank unique vehicle description as blank", async () => {
    const { POST } = await import("@/app/api/unique-vehicles/route");
    const response = await invokeRoute(
      POST,
      makeAuthedRequest(
        { ...standaloneVehicle, descriptionOverride: "" },
        "gm-1"
      )
    );
    expect(response.status).toBe(201);
    expect(createUniqueVehicleMock).toHaveBeenCalledWith(
      expect.objectContaining({ descriptionOverride: "" })
    );
  });
});
