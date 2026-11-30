import { userIsSuperAdmin } from "@/app/lib/authz/superAdmin";
import {
  CharacterPortError,
  importCharacterPort,
} from "@/app/lib/characterPort";
import { prismaCharacterPortGateway } from "@/app/lib/characterPortGateway";
import type { AuthNextRequest } from "@/app/lib/types/api";
import { auth } from "@/auth";
import { logger } from "@/logger";
import { NextResponse } from "next/server";
import { serializeError } from "../../shared/errors";
import { errorResponse } from "../../shared/responses";

export const POST = auth(async (request: AuthNextRequest) => {
  try {
    const userId = request.auth?.user?.id;
    if (!userId) {
      return errorResponse("Unauthorised", 401);
    }
    if (!(await userIsSuperAdmin(userId))) {
      return errorResponse("Forbidden", 403);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse("Character port file is not valid", 400);
    }

    const imported = await importCharacterPort(
      body,
      userId,
      prismaCharacterPortGateway()
    );
    return NextResponse.json(
      { characterId: imported.characterId },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof CharacterPortError) {
      return errorResponse(error.message, 400);
    }
    logger.error({
      method: "POST",
      route: "/api/characters/port",
      message: "Error importing character port",
      error,
    });
    return errorResponse(
      "Error importing character",
      500,
      serializeError(error)
    );
  }
});
