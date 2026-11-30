import { PathName } from "@prisma/client";
import { z } from "zod";

export const pathName = z.nativeEnum(PathName);

export const favouriteWeaponSourceTypeSchema = z.enum([
  "GLOBAL_ITEM",
  "CUSTOM_ITEM",
  "UNIQUE_ITEM",
]);

export type FavouriteWeaponSourceType = z.infer<
  typeof favouriteWeaponSourceTypeSchema
>;

/** Soldier favourite weapon shown on the path (display-only reminder). */
const soldierFavouriteWeaponSchema = z.object({
  sourceType: favouriteWeaponSourceTypeSchema,
  id: z.string(),
  name: z.string(),
  description: z.string(),
  imageKey: z.string().nullish(),
  type: z.literal("WEAPON"),
});

export type SoldierFavouriteWeapon = z.infer<
  typeof soldierFavouriteWeaponSchema
>;

const soldierFavouriteWeaponChoiceSchema = z.object({
  sourceType: favouriteWeaponSourceTypeSchema,
  id: z.string(),
  name: z.string(),
});

export const soldierFavouriteWeaponChoiceListSchema = z.object({
  weapons: z.array(soldierFavouriteWeaponChoiceSchema),
});

export type SoldierFavouriteWeaponChoice = z.infer<
  typeof soldierFavouriteWeaponChoiceSchema
>;

export const soldierFavouriteWeaponUpdateSchema = z
  .object({
    pathId: z.string().min(1),
    favouriteWeapon: z
      .object({
        sourceType: favouriteWeaponSourceTypeSchema,
        recordId: z.string().min(1),
      })
      .strict()
      .nullable(),
  })
  .strict();

export type SoldierFavouriteWeaponUpdate = z.infer<
  typeof soldierFavouriteWeaponUpdateSchema
>;

export const featureSchema = z.object({
  id: z.string(),
  featureId: z.string(),
  characterId: z.string(),
  grade: z.number().min(1),
  feature: z.object({
    id: z.string(),
    name: z.string(),
    description: z.string().nullish(),
    minPathRank: z.number().min(1),
    maxGrade: z.number().min(1).max(6),
    examples: z.array(z.string()).optional().nullable(),
    applicablePaths: z.array(pathName),
  }),
});

export const pathCreateSchema = z
  .object({
    name: pathName,
    description: z.string().nullish(),
    baseFeature: z.string().min(1),
  })
  .strict();

export type PathCreate = z.infer<typeof pathCreateSchema>;

export const pathSchema = z.object({
  id: z.string(),
  name: pathName,
  description: z.string().nullish(),
  baseFeature: z.string(),
  /** Present when path is loaded on a character (PathCharacter.rank). */
  rank: z.number().optional(),
  /** PathCharacter row id (for Soldier favourite-weapon updates). */
  pathCharacterId: z.string().optional(),
  favouriteWeapon: soldierFavouriteWeaponSchema.nullish().optional(),
});

/** PATCH /api/paths/[id] (super-admin official catalogue). */
export const pathCatalogueUpdateSchema = pathCreateSchema.partial().strict();

export type Path = z.infer<typeof pathSchema>;

export const pathListSchema = z.array(pathSchema);
