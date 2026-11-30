import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  invokeRoute,
  makeAuthedRequest,
  makeUnauthedRequest,
} from "../../helpers";
import { CharacterPortError } from "@/app/lib/characterPort";

const { userIsSuperAdminMock, importCharacterPortMock, gateway } = vi.hoisted(
  () => ({
    userIsSuperAdminMock: vi.fn(),
    importCharacterPortMock: vi.fn(),
    gateway: { insertImportedCharacter: vi.fn() },
  })
);

vi.mock("@/app/lib/authz/superAdmin", () => ({
  userIsSuperAdmin: userIsSuperAdminMock,
}));

vi.mock("@/app/lib/characterPortGateway", () => ({
  prismaCharacterPortGateway: () => gateway,
}));

vi.mock("@/app/lib/characterPort", async () => {
  const actual = await vi.importActual("@/app/lib/characterPort");
  return {
    ...actual,
    importCharacterPort: importCharacterPortMock,
  };
});

describe("POST /api/characters/port", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userIsSuperAdminMock.mockResolvedValue(true);
    importCharacterPortMock.mockResolvedValue({ characterId: "char-new" });
  });

  it("returns 401 when unauthenticated", async () => {
    const { POST } = await import("@/app/api/characters/port/route");
    const response = await invokeRoute(
      POST,
      makeUnauthedRequest({ kind: "x" })
    );
    expect(response.status).toBe(401);
    expect(importCharacterPortMock).not.toHaveBeenCalled();
  });

  it("returns 403 when the viewer is not a super admin", async () => {
    userIsSuperAdminMock.mockResolvedValue(false);
    const { POST } = await import("@/app/api/characters/port/route");
    const response = await invokeRoute(
      POST,
      makeAuthedRequest({ kind: "x" }, "user-1")
    );
    expect(response.status).toBe(403);
    expect(importCharacterPortMock).not.toHaveBeenCalled();
  });

  it("creates a character for a super admin", async () => {
    const { POST } = await import("@/app/api/characters/port/route");
    const file = { kind: "neblir.character-port", version: 1 };
    const response = await invokeRoute(
      POST,
      makeAuthedRequest(file, "super-1")
    );
    expect(response.status).toBe(201);
    expect(importCharacterPortMock).toHaveBeenCalledWith(
      file,
      "super-1",
      gateway
    );
    const body = await response.json();
    expect(body).toEqual({ characterId: "char-new" });
  });

  it("returns 400 and names a missing Official id", async () => {
    importCharacterPortMock.mockRejectedValue(
      new CharacterPortError("Missing Official id: item-gone")
    );
    const { POST } = await import("@/app/api/characters/port/route");
    const response = await invokeRoute(
      POST,
      makeAuthedRequest({ kind: "neblir.character-port" }, "super-1")
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.message).toContain("item-gone");
  });
});
