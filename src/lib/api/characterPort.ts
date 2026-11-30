import {
  characterPortImportResponseSchema,
  type CharacterPortImportResponse,
} from "@/app/lib/types/characterPort";
import { getUserSafeApiError } from "@/lib/userSafeError";
import { readApiErrorBody, responseShapeError } from "./responseShape";

export async function downloadCharacterPort(
  characterId: string
): Promise<void> {
  const response = await fetch(
    `/api/characters/${encodeURIComponent(characterId)}/port`,
    { method: "GET", cache: "no-store" }
  );
  if (!response.ok) {
    throw new Error(
      getUserSafeApiError(
        response.status,
        await readApiErrorBody(response),
        "Could not export this character"
      )
    );
  }

  const header = response.headers.get("Content-Disposition") ?? "";
  const match = /filename="([^"]+)"/.exec(header);
  const filename = match?.[1] ?? "character-character-port.json";
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function importCharacterPortFile(
  file: File
): Promise<CharacterPortImportResponse> {
  let body: unknown;
  try {
    body = JSON.parse(await file.text()) as unknown;
  } catch {
    throw new Error("Character port file is not valid");
  }

  const response = await fetch("/api/characters/port", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(
      getUserSafeApiError(
        response.status,
        await readApiErrorBody(response),
        "Could not import this character"
      )
    );
  }

  const json: unknown = await response.json();
  const parsed = characterPortImportResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw responseShapeError("Character port import", parsed.error);
  }
  return parsed.data;
}
