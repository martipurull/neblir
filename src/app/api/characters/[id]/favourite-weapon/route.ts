import { getCharacter } from "@/app/lib/prisma/character";
import {
  characterBelongsToUser,
  listCharacterOwnerIds,
} from "@/app/lib/prisma/characterUser";
import { getCustomItem } from "@/app/lib/prisma/customItem";
import { listCharacterGameIds } from "@/app/lib/prisma/gameCharacter";
import { getItem } from "@/app/lib/prisma/item";
import {
  getCharacterPaths,
  updatePathCharacter,
} from "@/app/lib/prisma/pathCharacter";
import { listSoldierFavouriteWeaponChoices } from "@/app/lib/prisma/soldierFavouriteWeapon";
import { getResolvedUniqueItem } from "@/app/lib/prisma/uniqueItem";
import {
  readResolvedWeapon,
  soldierFavouriteWeaponRejection,
  type FavouriteWeaponSourceType,
} from "@/app/lib/soldierFavouriteWeapon";
import type { AuthNextRequest } from "@/app/lib/types/api";
import { soldierFavouriteWeaponUpdateSchema } from "@/app/lib/types/path";
import { auth } from "@/auth";
import { logger } from "@/logger";
import { PathName } from "@prisma/client";
import { NextResponse } from "next/server";
import { serializeError } from "../../../shared/errors";
import { errorResponse } from "../../../shared/responses";

async function rejectUnlessOwner(
  request: AuthNextRequest,
  id: string | undefined,
  method: "GET" | "PATCH"
) {
  if (!request.auth?.user) {
    logger.error({
      method,
      route: "/api/characters/[id]/favourite-weapon",
      message: "Unauthorised access attempt",
    });
    return { error: errorResponse("Unauthorised", 401) } as const;
  }
  if (!id || typeof id !== "string") {
    return { error: errorResponse("Invalid character ID", 400) } as const;
  }
  if (!(await characterBelongsToUser(id, request.auth.user.id))) {
    return {
      error: errorResponse("This is not one of your characters.", 403),
    } as const;
  }
  return { userId: request.auth.user.id } as const;
}

export const GET = auth(async (request: AuthNextRequest, { params }) => {
  try {
    const { id } = (await params) as { id: string };
    const gate = await rejectUnlessOwner(request, id, "GET");
    if ("error" in gate) return gate.error;
    const weapons = await listSoldierFavouriteWeaponChoices(id);
    return NextResponse.json({ weapons }, { status: 200 });
  } catch (error) {
    logger.error({
      method: "GET",
      route: "/api/characters/[id]/favourite-weapon",
      message: "Error listing favourite weapons",
      error,
    });
    return errorResponse(
      "Error listing favourite weapons",
      500,
      serializeError(error)
    );
  }
});

async function loadedFavouriteWeapon(
  sourceType: FavouriteWeaponSourceType,
  recordId: string
) {
  if (sourceType === "GLOBAL_ITEM") {
    const item = await getItem(recordId);
    if (!item) {
      return { error: errorResponse("Weapon not found in catalogue", 404) };
    }
    return { itemType: item.type };
  }
  if (sourceType === "UNIQUE_ITEM") {
    const unique = await getResolvedUniqueItem(recordId);
    if (!unique) {
      return { error: errorResponse("Weapon not found in catalogue", 404) };
    }
    const resolved = readResolvedWeapon(unique.resolvedItem);
    return {
      itemType: resolved?.type ?? null,
      ownerUserId: unique.ownerUserId,
    };
  }
  const custom = await getCustomItem(recordId);
  if (!custom) {
    return { error: errorResponse("Weapon not found in catalogue", 404) };
  }
  return { itemType: custom.type, gameId: custom.gameId };
}

export const PATCH = auth(async (request: AuthNextRequest, { params }) => {
  try {
    const { id } = (await params) as { id: string };
    const gate = await rejectUnlessOwner(request, id, "PATCH");
    if ("error" in gate) return gate.error;

    const requestBody: unknown = await request.json();
    const parseResult =
      soldierFavouriteWeaponUpdateSchema.safeParse(requestBody);
    if (!parseResult.success) {
      return errorResponse(
        "Error parsing favourite weapon update request",
        400,
        parseResult.error.issues.map((issue) => issue.message).join(". ")
      );
    }

    const { pathId, favouriteWeapon } = parseResult.data;
    const pathCharacters = await getCharacterPaths(id);
    const pathCharacter = pathCharacters.find((pc) => pc.pathId === pathId);
    if (!pathCharacter) {
      return errorResponse("Path not found on this character", 404);
    }
    if (pathCharacter.path.name !== PathName.SOLDIER) {
      return errorResponse(
        "Favourite weapon can only be set for the Soldier path",
        400
      );
    }

    if (favouriteWeapon != null) {
      const loaded = await loadedFavouriteWeapon(
        favouriteWeapon.sourceType,
        favouriteWeapon.recordId
      );
      if ("error" in loaded) return loaded.error;
      const rejection = soldierFavouriteWeaponRejection({
        sourceType: favouriteWeapon.sourceType,
        itemType: loaded.itemType,
        ownerUserId: "ownerUserId" in loaded ? loaded.ownerUserId : null,
        gameId: "gameId" in loaded ? loaded.gameId : null,
        characterOwnerIds:
          favouriteWeapon.sourceType === "UNIQUE_ITEM"
            ? await listCharacterOwnerIds(id)
            : [],
        characterGameIds:
          favouriteWeapon.sourceType === "CUSTOM_ITEM"
            ? await listCharacterGameIds(id)
            : [],
      });
      if (rejection != null) {
        return errorResponse(rejection, 400);
      }
    }

    await updatePathCharacter(pathCharacter.id, {
      favouriteWeaponSourceType: favouriteWeapon?.sourceType ?? null,
      favouriteWeaponItemId: favouriteWeapon?.recordId ?? null,
    });

    const fullCharacter = await getCharacter(id);
    if (!fullCharacter) {
      return errorResponse("Character not found after update", 500);
    }

    return NextResponse.json(fullCharacter, { status: 200 });
  } catch (error) {
    logger.error({
      method: "PATCH",
      route: "/api/characters/[id]/favourite-weapon",
      message: "Error updating favourite weapon",
      error,
    });
    return errorResponse(
      "Error updating favourite weapon",
      500,
      serializeError(error)
    );
  }
});
