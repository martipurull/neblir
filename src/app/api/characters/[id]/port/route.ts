import { userIsSuperAdmin } from "@/app/lib/authz/superAdmin";
import {
  CharacterPortError,
  characterPortDownloadName,
  exportCharacterPort,
} from "@/app/lib/characterPort";
import { prismaCharacterPortGateway } from "@/app/lib/characterPortGateway";
import { userCanOpenCharacterSheet } from "@/app/lib/prisma/gameCharacter";
import type { AuthNextRequest } from "@/app/lib/types/api";
import { auth } from "@/auth";
import { logger } from "@/logger";
import { NextResponse } from "next/server";
import { serializeError } from "../../../shared/errors";
import { errorResponse } from "../../../shared/responses";

export const GET = auth(async (request: AuthNextRequest, { params }) => {
  try {
    const userId = request.auth?.user?.id;
    if (!userId) {
      return errorResponse("Unauthorised", 401);
    }
    if (!(await userIsSuperAdmin(userId))) {
      return errorResponse("Forbidden", 403);
    }

    const { id } = (await params) as { id: string };
    if (!id || typeof id !== "string") {
      return errorResponse("Invalid character ID.", 400);
    }
    if (!(await userCanOpenCharacterSheet(id, userId))) {
      return errorResponse("You cannot export this character", 403);
    }

    const file = await exportCharacterPort(id, prismaCharacterPortGateway());
    if (!file) {
      return errorResponse("Character not found", 404);
    }

    const filename = characterPortDownloadName(
      file.character.generalInformation.name
    );
    return new NextResponse(JSON.stringify(file), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    if (error instanceof CharacterPortError) {
      return errorResponse(error.message, 400);
    }
    logger.error({
      method: "GET",
      route: "/api/characters/[id]/port",
      message: "Error exporting character port",
      error,
    });
    return errorResponse(
      "Error exporting character",
      500,
      serializeError(error)
    );
  }
});
