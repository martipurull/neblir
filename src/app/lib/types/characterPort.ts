import { z } from "zod";

export const characterPortImportResponseSchema = z.object({
  characterId: z.string().min(1),
});

export type CharacterPortImportResponse = z.infer<
  typeof characterPortImportResponseSchema
>;
