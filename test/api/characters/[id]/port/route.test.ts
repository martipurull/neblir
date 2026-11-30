import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  invokeRoute,
  makeAuthedRequest,
  makeParams,
  makeUnauthedRequest,
} from "../../../helpers";
import { CharacterPortError } from "@/app/lib/characterPort";

const {
  userIsSuperAdminMock,
  userCanOpenCharacterSheetMock,
  exportCharacterPortMock,
  gateway,
} = vi.hoisted(() => ({
  userIsSuperAdminMock: vi.fn(),
  userCanOpenCharacterSheetMock: vi.fn(),
  exportCharacterPortMock: vi.fn(),
  gateway: { loadCharacter: vi.fn() },
}));

vi.mock("@/app/lib/authz/superAdmin", () => ({
  userIsSuperAdmin: userIsSuperAdminMock,
}));

vi.mock("@/app/lib/prisma/gameCharacter", () => ({
  userCanOpenCharacterSheet: userCanOpenCharacterSheetMock,
}));

vi.mock("@/app/lib/characterPortGateway", () => ({
  prismaCharacterPortGateway: () => gateway,
}));

vi.mock("@/app/lib/characterPort", async () => {
  const actual = await vi.importActual("@/app/lib/characterPort");
  return {
    ...actual,
    exportCharacterPort: exportCharacterPortMock,
  };
});

const portFile = {
  kind: "neblir.character-port",
  version: 1,
  character: { generalInformation: { name: "Ada Lovelace" } },
};

describe("GET /api/characters/[id]/port", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userIsSuperAdminMock.mockResolvedValue(true);
    userCanOpenCharacterSheetMock.mockResolvedValue(true);
    exportCharacterPortMock.mockResolvedValue(portFile);
  });

  it("returns 401 when unauthenticated", async () => {
    const { GET } = await import("@/app/api/characters/[id]/port/route");
    const response = await invokeRoute(
      GET,
      makeUnauthedRequest(),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(401);
    expect(exportCharacterPortMock).not.toHaveBeenCalled();
  });

  it("returns 403 when the viewer is not a super admin", async () => {
    userIsSuperAdminMock.mockResolvedValue(false);
    const { GET } = await import("@/app/api/characters/[id]/port/route");
    const response = await invokeRoute(
      GET,
      makeAuthedRequest(undefined, "user-1"),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(403);
    expect(exportCharacterPortMock).not.toHaveBeenCalled();
  });

  it("returns 403 when a super admin cannot open the character", async () => {
    userCanOpenCharacterSheetMock.mockResolvedValue(false);
    const { GET } = await import("@/app/api/characters/[id]/port/route");
    const response = await invokeRoute(
      GET,
      makeAuthedRequest(undefined, "super-1"),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(403);
    expect(exportCharacterPortMock).not.toHaveBeenCalled();
  });

  it("returns the port file for a super admin who can open the character", async () => {
    const { GET } = await import("@/app/api/characters/[id]/port/route");
    const response = await invokeRoute(
      GET,
      makeAuthedRequest(undefined, "super-1"),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(200);
    expect(exportCharacterPortMock).toHaveBeenCalledWith("char-1", gateway);
    expect(response.headers.get("Content-Disposition")).toContain(
      'filename="ada-lovelace-character-port.json"'
    );
    const body = await response.json();
    expect(body.character.generalInformation.name).toBe("Ada Lovelace");
  });

  it("returns 404 when the character is missing", async () => {
    exportCharacterPortMock.mockResolvedValue(null);
    const { GET } = await import("@/app/api/characters/[id]/port/route");
    const response = await invokeRoute(
      GET,
      makeAuthedRequest(undefined, "super-1"),
      makeParams({ id: "missing" })
    );
    expect(response.status).toBe(404);
  });

  it("returns 400 when the port cannot be built", async () => {
    exportCharacterPortMock.mockRejectedValue(
      new CharacterPortError("Could not read image characters-ada.png")
    );
    const { GET } = await import("@/app/api/characters/[id]/port/route");
    const response = await invokeRoute(
      GET,
      makeAuthedRequest(undefined, "super-1"),
      makeParams({ id: "char-1" })
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.message).toContain("characters-ada.png");
  });
});
