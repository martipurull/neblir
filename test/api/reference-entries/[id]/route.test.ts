import { beforeEach, describe, expect, it, vi } from "vitest";
import { touchStaffCatalogueDrift } from "@/app/lib/prisma/staffCatalogueDrift";
import {
  invokeRoute,
  makeAuthedRequest,
  makeParams,
  makeUnauthedRequest,
} from "../../helpers";

const getReferenceEntryMock = vi.fn();
const updateReferenceEntryMock = vi.fn();
const deleteReferenceEntryMock = vi.fn();
const getGameMock = vi.fn();
const userIsInGameMock = vi.fn();
const userIsSuperAdminMock = vi.fn();
const s3SendMock = vi.fn();

vi.mock("@/app/lib/authz/superAdmin", () => ({
  userIsSuperAdmin: userIsSuperAdminMock,
}));

vi.mock("@/app/lib/prisma/staffCatalogueDrift", () => ({
  touchStaffCatalogueDrift: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/app/lib/prisma/referenceEntry", () => ({
  getReferenceEntry: getReferenceEntryMock,
  updateReferenceEntry: updateReferenceEntryMock,
  deleteReferenceEntry: deleteReferenceEntryMock,
}));

vi.mock("@/app/lib/prisma/game", () => ({
  getGame: getGameMock,
  userIsInGame: userIsInGameMock,
}));

vi.mock("@aws-sdk/client-s3", () => ({
  DeleteObjectCommand: vi.fn().mockImplementation(function (args: unknown) {
    return args;
  }),
  S3Client: vi.fn(),
}));

vi.mock("@/app/lib/r2", () => ({
  getR2Config: vi.fn(() => ({
    bucketName: "bucket",
    s3Client: { send: s3SendMock },
  })),
  isDeletableUploadKey: vi.fn((key: string) => key.startsWith("lore-")),
}));

const playerEntry = { id: "r-1", gameId: null, access: "PLAYER" };
const gmEntry = { id: "r-1", gameId: "game-1", access: "GAME_MASTER" };

describe("/api/reference-entries/[id] route handlers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    userIsSuperAdminMock.mockResolvedValue(true);
  });

  describe("GET", () => {
    it("returns 401 when unauthenticated", async () => {
      const { GET } = await import("@/app/api/reference-entries/[id]/route");
      const response = await invokeRoute(
        GET,
        makeUnauthedRequest(),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(401);
    });

    it("returns 404 when entry is missing", async () => {
      getReferenceEntryMock.mockResolvedValue(null);
      const { GET } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        GET,
        makeAuthedRequest(),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(404);
    });

    it("returns 403 for global GM-only entries when not super admin", async () => {
      userIsSuperAdminMock.mockResolvedValue(false);
      getReferenceEntryMock.mockResolvedValue({
        id: "r-1",
        gameId: null,
        access: "GAME_MASTER",
      });
      const { GET } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        GET,
        makeAuthedRequest(),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(403);
    });

    it("returns 200 for global GM-only entries when super admin", async () => {
      const entry = {
        id: "r-1",
        gameId: null,
        access: "GAME_MASTER",
      };
      getReferenceEntryMock.mockResolvedValue(entry);
      const { GET } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        GET,
        makeAuthedRequest(),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual(entry);
    });

    it("returns 403 for game entries when the user is not in the game", async () => {
      getReferenceEntryMock.mockResolvedValue(playerEntry);
      getReferenceEntryMock.mockResolvedValue({
        ...playerEntry,
        gameId: "game-1",
      });
      userIsInGameMock.mockResolvedValue(false);
      const { GET } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        GET,
        makeAuthedRequest(),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(403);
    });

    it("returns 200 for global player entries", async () => {
      getReferenceEntryMock.mockResolvedValue(playerEntry);
      const { GET } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        GET,
        makeAuthedRequest(),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual(playerEntry);
    });

    it("returns 200 for game player entries when the user is in the game", async () => {
      const entry = { ...playerEntry, gameId: "game-1" };
      getReferenceEntryMock.mockResolvedValue(entry);
      userIsInGameMock.mockResolvedValue(true);
      const { GET } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        GET,
        makeAuthedRequest(),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(200);
    });

    it("returns 200 for game GM-only entries when the user is the GM", async () => {
      getReferenceEntryMock.mockResolvedValue(gmEntry);
      userIsInGameMock.mockResolvedValue(true);
      getGameMock.mockResolvedValue({ id: "game-1", gameMaster: "gm-1" });
      const { GET } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        GET,
        makeAuthedRequest(undefined, "gm-1"),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(200);
    });

    it("returns 500 when fetching throws", async () => {
      getReferenceEntryMock.mockRejectedValue(new Error("db down"));
      const { GET } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        GET,
        makeAuthedRequest(),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(500);
    });
  });

  describe("PATCH", () => {
    it("returns 401 when unauthenticated", async () => {
      const { PATCH } = await import("@/app/api/reference-entries/[id]/route");
      const response = await invokeRoute(
        PATCH,
        makeUnauthedRequest(),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(401);
    });

    it("returns 404 when entry is missing", async () => {
      getReferenceEntryMock.mockResolvedValue(null);
      const { PATCH } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        PATCH,
        makeAuthedRequest({ title: "Updated" }),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(404);
    });

    it("returns 403 when a non-GM updates a game entry", async () => {
      getReferenceEntryMock.mockResolvedValue({
        ...playerEntry,
        gameId: "game-1",
      });
      getGameMock.mockResolvedValue({ id: "game-1", gameMaster: "gm-1" });
      const { PATCH } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        PATCH,
        makeAuthedRequest({ title: "Updated" }, "player-1"),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(403);
    });

    it("returns 400 for invalid body", async () => {
      getReferenceEntryMock.mockResolvedValue(playerEntry);
      const { PATCH } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        PATCH,
        makeAuthedRequest({ access: "BAD" }),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(400);
    });

    it("returns 400 when changing to campaign lore without a gameId", async () => {
      getReferenceEntryMock.mockResolvedValue(playerEntry);
      const { PATCH } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        PATCH,
        makeAuthedRequest({ category: "CAMPAIGN_LORE" }),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(400);
    });

    it("returns 404 when moving to a missing game", async () => {
      getReferenceEntryMock.mockResolvedValue(playerEntry);
      getGameMock.mockResolvedValue(null);
      const { PATCH } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        PATCH,
        makeAuthedRequest({ gameId: "game-2" }),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(404);
    });

    it("returns 403 when moving to a game the user does not GM", async () => {
      getReferenceEntryMock.mockResolvedValue(playerEntry);
      getGameMock.mockResolvedValue({ id: "game-2", gameMaster: "gm-2" });
      const { PATCH } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        PATCH,
        makeAuthedRequest({ gameId: "game-2" }, "gm-1"),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(403);
    });

    it("returns 200 on success", async () => {
      getReferenceEntryMock.mockResolvedValue(playerEntry);
      updateReferenceEntryMock.mockResolvedValue({
        ...playerEntry,
        title: "Updated",
      });
      const { PATCH } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        PATCH,
        makeAuthedRequest({ title: "Updated" }),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(200);
      expect(updateReferenceEntryMock).toHaveBeenCalledWith(
        "r-1",
        expect.objectContaining({
          title: "Updated",
          protectedFromOfficialImport: true,
        })
      );
    });

    it("returns a lore summary's saved HTML unchanged and stores a blank summary blank", async () => {
      const summary = "<p>The vault fell before dawn.</p>";
      getReferenceEntryMock.mockResolvedValue({
        id: "r-1",
        gameId: "game-1",
        category: "CAMPAIGN_LORE",
        access: "PLAYER",
      });
      getGameMock.mockResolvedValue({ id: "game-1", gameMaster: "gm-1" });
      updateReferenceEntryMock.mockImplementation(
        async (_id: string, data: Record<string, unknown>) => ({
          id: "r-1",
          gameId: "game-1",
          ...data,
        })
      );
      const { PATCH } = await import("@/app/api/reference-entries/[id]/route");

      const saved = await invokeRoute(
        PATCH,
        makeAuthedRequest({ summary }, "gm-1"),
        makeParams({ id: "r-1" })
      );
      expect(saved.status).toBe(200);
      await expect(saved.json()).resolves.toMatchObject({ summary });
      expect(updateReferenceEntryMock).toHaveBeenCalledWith(
        "r-1",
        expect.objectContaining({ summary })
      );

      const blank = await invokeRoute(
        PATCH,
        makeAuthedRequest({ summary: null }, "gm-1"),
        makeParams({ id: "r-1" })
      );
      expect(blank.status).toBe(200);
      await expect(blank.json()).resolves.toMatchObject({ summary: null });
    });

    it("returns 500 when update throws", async () => {
      getReferenceEntryMock.mockResolvedValue(playerEntry);
      updateReferenceEntryMock.mockRejectedValue(new Error("db down"));
      const { PATCH } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        PATCH,
        makeAuthedRequest({ title: "Updated" }),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(500);
    });
  });

  describe("DELETE", () => {
    it("returns 401 when unauthenticated", async () => {
      const { DELETE } = await import("@/app/api/reference-entries/[id]/route");
      const response = await invokeRoute(
        DELETE,
        makeUnauthedRequest(),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(401);
    });

    it("returns 404 when entry is missing", async () => {
      getReferenceEntryMock.mockResolvedValue(null);
      const { DELETE } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        DELETE,
        makeAuthedRequest(),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(404);
    });

    it("returns 403 when a non-GM deletes a game entry", async () => {
      getReferenceEntryMock.mockResolvedValue({
        ...playerEntry,
        gameId: "game-1",
      });
      getGameMock.mockResolvedValue({ id: "game-1", gameMaster: "gm-1" });
      const { DELETE } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        DELETE,
        makeAuthedRequest(undefined, "player-1"),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(403);
    });

    it("returns 403 when a non-super-admin deletes an Official entry", async () => {
      userIsSuperAdminMock.mockResolvedValue(false);
      getReferenceEntryMock.mockResolvedValue(playerEntry);
      const { DELETE } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        DELETE,
        makeAuthedRequest(),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(403);
      expect(deleteReferenceEntryMock).not.toHaveBeenCalled();
    });

    it("returns 204 on success", async () => {
      getReferenceEntryMock.mockResolvedValue(playerEntry);
      deleteReferenceEntryMock.mockResolvedValue(playerEntry);
      const { DELETE } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        DELETE,
        makeAuthedRequest(),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(204);
      expect(deleteReferenceEntryMock).toHaveBeenCalledWith("r-1");
      expect(touchStaffCatalogueDrift).toHaveBeenCalledWith(["reference"]);
    });

    it("deletes lore attachment objects from storage before deleting the entry", async () => {
      getReferenceEntryMock.mockResolvedValue({
        ...playerEntry,
        gameId: "game-1",
        attachments: [
          { id: "a-1", fileKey: "lore-map.pdf" },
          { id: "a-2", fileKey: "lore-letter.pdf" },
        ],
      });
      getGameMock.mockResolvedValue({ id: "game-1", gameMaster: "user-1" });
      deleteReferenceEntryMock.mockResolvedValue({});
      const { DELETE } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        DELETE,
        makeAuthedRequest(undefined, "user-1"),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(204);
      expect(s3SendMock).toHaveBeenCalledWith({
        Bucket: "bucket",
        Key: "lore-map.pdf",
      });
      expect(s3SendMock).toHaveBeenCalledWith({
        Bucket: "bucket",
        Key: "lore-letter.pdf",
      });
      expect(deleteReferenceEntryMock).toHaveBeenCalledWith("r-1");
    });

    it("returns 500 when delete throws", async () => {
      getReferenceEntryMock.mockResolvedValue(playerEntry);
      deleteReferenceEntryMock.mockRejectedValue(new Error("db down"));
      const { DELETE } = await import("@/app/api/reference-entries/[id]/route");

      const response = await invokeRoute(
        DELETE,
        makeAuthedRequest(),
        makeParams({ id: "r-1" })
      );

      expect(response.status).toBe(500);
    });
  });
});
