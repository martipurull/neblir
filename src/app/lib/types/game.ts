import type { StashRename } from "@/app/lib/stashPlace";
import { Race, Religion } from "@prisma/client";
import { z } from "zod";
import { discordIntegrationSchema } from "./discord";

// Base schema for create/update operations (without relations)
const gameBaseSchema = z.object({
  name: z.string(),
  premise: z.string().optional(),
  imageKey: z.string().optional(),
});

export const gameCreateSchema = gameBaseSchema.strict();
export const gameUpdateSchema = gameBaseSchema
  .extend({
    nextSession: z.coerce.date().nullable().optional(),
    lore: z.string().nullable().optional(),
    imageKey: z.string().nullable().optional(),
    premise: z.string().nullable().optional(),
  })
  .partial()
  .strict();

export const gameUserSchema = z.object({
  id: z.string(),
  gameId: z.string(),
  userId: z.string(),
});

/** GameUser as returned from GET /api/games (with linked user for display). */
const gameListUserSchema = gameUserSchema.extend({
  user: z.object({
    id: z.string(),
    name: z.string(),
  }),
});

const gameListItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  premise: z.string().nullable().optional(),
  imageKey: z.string().nullable().optional(),
  gameMaster: z.string(),
  nextSession: z.coerce.date().nullable().optional(),
  isGameMaster: z.boolean().optional(),
  users: z.array(gameListUserSchema),
});
export const gameListSchema = z.array(gameListItemSchema);

export type GameListItem = z.infer<typeof gameListItemSchema>;

/** Minimal response expected from POST /api/games */
export const gameCreateResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  premise: z.string().nullable().optional(),
  imageKey: z.string().nullable().optional(),
  gameMaster: z.string(),
});
export type GameCreateResponse = z.infer<typeof gameCreateResponseSchema>;

/** GET /api/games/invites — invites the current user has received. */
const receivedGameInviteSchema = z.object({
  gameId: z.string(),
  gameName: z.string(),
  invitedByName: z.string(),
  createdAt: z.string(),
});
export const receivedGameInviteListSchema = z.array(receivedGameInviteSchema);
export type ReceivedGameInvite = z.infer<typeof receivedGameInviteSchema>;

/** GET /api/games/[id]/invites — pending invites for the game master. */
const pendingGameInviteSchema = z.object({
  invitedUserId: z.string(),
  invitedUserName: z.string(),
  invitedUserEmail: z.string(),
  createdAt: z.string(),
});
export const pendingGameInviteListSchema = z.array(pendingGameInviteSchema);
export type PendingGameInvite = z.infer<typeof pendingGameInviteSchema>;

/** POST /api/games/[id]/invites — result of inviting users by email. */
export const gameInviteUsersResultSchema = z.object({
  invitedEmails: z.array(z.string()),
  notFound: z.array(z.string()),
  alreadyInGame: z.array(z.string()),
  alreadyInvited: z.array(z.string()),
  isSelf: z.array(z.string()),
});
export type GameInviteUsersResult = z.infer<typeof gameInviteUsersResultSchema>;

const gameCharacterSchema = z.object({
  id: z.string(),
  gameId: z.string(),
  characterId: z.string(),
  isPublic: z.boolean().optional(),
  /** Present only on the GM's game detail. Null means Ungrouped. */
  npcGroup: z.string().nullable().optional(),
  playGrant: z
    .object({
      userId: z.string(),
      name: z.string(),
    })
    .nullable()
    .optional(),
});

/** POST /api/games/[id]/characters — link existing characters to the game. */
export const gameCharactersAddSchema = z
  .object({
    characterIds: z.array(z.string()).optional(),
    characters: z
      .array(
        z.object({
          characterId: z.string().min(1),
          isPublic: z.boolean().optional(),
        })
      )
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (
      (!val.characterIds || val.characterIds.length === 0) &&
      (!val.characters || val.characters.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Provide at least one character to link.",
      });
    }
  });

/** POST /api/games/[id]/characters — result of linking characters. */
export const gameCharactersAddResultSchema = z.object({
  success: z.boolean(),
  linkedCount: z.number(),
  linkedIds: z.array(z.string()),
  alreadyLinkedIds: z.array(z.string()),
  failed: z.array(
    z.object({
      characterId: z.string(),
      reason: z.string(),
    })
  ),
});
export type GameCharactersAddResult = z.infer<
  typeof gameCharactersAddResultSchema
>;

/** DELETE /api/games/[id]/characters — unlink a character. */
export const gameCharacterRemoveSchema = z.object({
  characterId: z.string().min(1),
});

/** PATCH /api/games/[id]/characters — update visibility for a linked character. */
export const gameCharacterVisibilityUpdateSchema = z.object({
  characterId: z.string().min(1),
  isPublic: z.boolean(),
});

/** PATCH /api/games/[id]/characters/[characterId]/npc-group */
export const npcGroupUpdateSchema = z
  .object({
    npcGroup: z.string().nullable(),
  })
  .strict();

/** PATCH /api/games/[id]/npc-groups */
export const npcGroupRenameSchema = z
  .object({
    from: z.string(),
    npcGroup: z.string(),
  })
  .strict();

/** PATCH /api/games/[id]/stashes */
export const stashRenameSchema: z.ZodType<StashRename> = z
  .object({
    from: z.string(),
    placeName: z.string(),
  })
  .strict();

/** Spelling saved by PATCH /api/games/[id]/stashes */
export const stashRenameResponseSchema = z.object({
  placeName: z.string(),
});

/** PUT /api/games/[id]/characters/[characterId]/play-grant */
export const playGrantUpsertSchema = z
  .object({
    userId: z.string().min(1),
  })
  .strict();

/** PUT and DELETE play-grant success body. */
export const playGrantResponseSchema = z.object({
  playGrantUserId: z.string().nullable(),
});
export type PlayGrantResponse = z.infer<typeof playGrantResponseSchema>;

/** GameCharacter as returned from GET /api/characters/[id] (includes game name). */
export const gameCharacterWithGameSchema = gameCharacterSchema.extend({
  game: z.object({
    id: z.string(),
    name: z.string(),
  }),
});

/** Full general information for display (e.g. non-owned characters in game). */
const gameDetailGeneralInformationSchema = z.object({
  name: z.string(),
  surname: z.string(),
  age: z.number(),
  religion: z.nativeEnum(Religion),
  profession: z.string(),
  race: z.nativeEnum(Race),
  birthplace: z.string(),
  /** TipTap rich text stored as HTML string */
  backstory: z.string().nullable().optional(),
  /** TipTap rich text stored as HTML string */
  summary: z.string().nullable().optional(),
  level: z.number(),
  avatarKey: z.string().nullable().optional(),
  height: z.number(),
  weight: z.number(),
});

/** Character summary as included in game detail. */
const gameDetailCharacterSchema = gameCharacterSchema.extend({
  character: z.object({
    id: z.string(),
    name: z.string(),
    surname: z.string().nullable().optional(),
    avatarKey: z.string().nullable().optional(),
    isOwnedByCurrentUser: z.boolean(),
    /** Present for non-owned characters (for display). */
    generalInformation: gameDetailGeneralInformationSchema.optional(),
    initiativeMod: z.number().optional(),
    /** CharacterUser links; used e.g. to detect GM-controlled characters. */
    linkedUserIds: z.array(z.string()).optional(),
    /** GM-only combat snapshot for initiative / combat tracker. */
    currentPhysicalHealth: z.number().optional(),
    maxPhysicalHealth: z.number().optional(),
    reactionsPerRound: z.number().optional(),
    reactionsRemaining: z.number().optional(),
    healthStatus: z.enum(["ALIVE", "DECEASED", "DERANGED"]).optional(),
  }),
});

/** Custom item summary for game detail. */
const gameDetailCustomItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string(),
  description: z.string().nullable().optional(),
  imageKey: z.string().nullable().optional(),
});

const gameDetailCustomEnemySchema = z.object({
  id: z.string(),
  name: z.string(),
  initiativeModifier: z.number(),
  numberOfReactions: z.number().optional(),
  imageKey: z.string().nullable().optional(),
  health: z.number().optional(),
  speed: z.number().optional(),
});

const gameDetailEnemyInstanceSchema = z.object({
  id: z.string(),
  sourceCustomEnemyId: z.string().nullable().optional(),
  sourceOfficialEnemyId: z.string().nullable().optional(),
  name: z.string(),
  instanceNumber: z.number().int().positive().nullable().optional(),
  sourceName: z.string().nullable().optional(),
  renamed: z.boolean().optional(),
  numberVisible: z.boolean().optional(),
  instanceLabel: z.string().optional(),
  isPublic: z.boolean().optional(),
  imageKey: z.string().nullable().optional(),
  maxHealth: z.number(),
  currentHealth: z.number(),
  speed: z.number(),
  initiativeModifier: z.number(),
  reactionsPerRound: z.number(),
  reactionsRemaining: z.number(),
  status: z.enum(["ACTIVE", "DEFEATED", "DEAD"]),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

/** Initiative line as returned from GET/PATCH/POST/DELETE game detail responses (sorted). */
const gameDetailInitiativeEntrySchema = z.object({
  combatantType: z.enum(["CHARACTER", "ENEMY", "BOT"]),
  combatantId: z.string(),
  combatantName: z.string(),
  rolledValue: z.number(),
  initiativeModifier: z.number(),
  submittedAt: z.coerce.date(),
  totalInitiative: z.number(),
  displayName: z.string().nullable().optional(),
  displaySurname: z.string().nullable().optional(),
  /**
   * Present when the viewer can already name this combatant.
   * Null means there is no image, so the list uses the empty portrait.
   */
  imageKey: z.string().nullable().optional(),
});

/** Full game detail as returned by GET /api/games/[id]. */
export const gameDetailSchema = z.object({
  id: z.string(),
  name: z.string(),
  premise: z.string().nullable().optional(),
  imageKey: z.string().nullable().optional(),
  gameMaster: z.string(),
  isGameMaster: z.boolean().optional(),
  nextSession: z.coerce.date().nullable().optional(),
  lore: z.string().nullable().optional(),
  users: z.array(gameListUserSchema),
  characters: z.array(gameDetailCharacterSchema).optional(),
  customItems: z.array(gameDetailCustomItemSchema).optional(),
  customEnemies: z.array(gameDetailCustomEnemySchema).optional(),
  enemyInstances: z.array(gameDetailEnemyInstanceSchema).optional(),
  initiativeOrder: z.array(gameDetailInitiativeEntrySchema).optional(),
  discordIntegration: discordIntegrationSchema.nullable().optional(),
});

export type GameDetail = z.infer<typeof gameDetailSchema>;
