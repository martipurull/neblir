import {
  botItemLocation,
  parseBotItemLocation,
  parseVehicleCargoItemLocation,
  parseVehicleMountedItemLocation,
  vehicleCargoItemLocation,
  vehicleMountedItemLocation,
  ITEM_LOCATION_CARRIED,
} from "@/app/lib/constants/inventory";
import {
  expandItemHoldingStack,
  type ItemHoldingSlotTypes,
} from "@/app/lib/itemHolding";
import { isCatalogueImageKey } from "@/app/lib/r2";
import { ObjectId } from "mongodb";
import { z } from "zod";

export class CharacterPortError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CharacterPortError";
  }
}

export type PortImageKind =
  | "characters"
  | "unique_items"
  | "unique_vehicles"
  | "unique_bots";

export type OfficialIdRefs = {
  itemIds: string[];
  vehicleIds: string[];
  botIds: string[];
  pathIds: string[];
  featureIds: string[];
  currencyIds: string[];
};

const itemNumberKeys = [
  "attackMeleeBonusOverride",
  "attackRangeBonusOverride",
  "attackThrowBonusOverride",
  "defenceMeleeBonusOverride",
  "defenceRangeBonusOverride",
  "gridAttackBonusOverride",
  "gridDefenceBonusOverride",
  "effectiveRangeOverride",
  "maxRangeOverride",
  "confCostOverride",
  "equipSlotCostOverride",
  "maxUsesOverride",
  "attributeModOverride",
  "skillModOverride",
] as const;

const vehicleNumberKeys = [
  "yearOverride",
  "confCostOverride",
  "maxHpOverride",
  "travelSpeedKmhOverride",
  "combatSpeedMetresOverride",
  "manoeuvrabilityOverride",
  "accelerationOverride",
  "weightOverride",
  "heightMetresOverride",
  "maxCargoWeightKgOverride",
  "maxMountedItemsOverride",
  "maxPassengersOverride",
] as const;

const botNumberKeys = [
  "confCostOverride",
  "maxHpOverride",
  "maxCargoWeightKgOverride",
  "maxInstalledItemsOverride",
  "speedOverride",
  "maxCarryWeightOverride",
  "heightMetresOverride",
  "weightOverride",
  "processingPowerOverride",
  "processingPowerMaxPotentialOverride",
  "physicalPowerOverride",
  "physicalPowerMaxPotentialOverride",
  "finesseCapacityOverride",
  "finesseCapacityMaxPotentialOverride",
  "gridProtectionOverride",
  "gridProtectionMaxPotentialOverride",
  "batteryCapacityOverride",
  "batteryMaxPotentialOverride",
  "attackMeleeOverride",
  "attackRangeOverride",
  "defenceMeleeOverride",
  "defenceRangeOverride",
  "defenceGridOverride",
  "numberOfReactionsOverride",
] as const;

const raceSchema = z.enum(["KINIAN", "FENNE", "HUMAN", "MANFENN"]);
const religionSchema = z.enum([
  "AGNOSTIC",
  "ATHEIST",
  "CHOSEN_FAITH",
  "CHRISLAM",
  "FORE_CAST",
  "HUMANISM",
  "PANTRITHEOLOGY",
  "PTSD",
  "SELLISM",
  "TRITHEOLOGY",
  "OTHER",
]);
const statusSchema = z.enum(["ALIVE", "DECEASED", "DERANGED"]);
const itemTypeSchema = z.enum(["GENERAL_ITEM", "WEAPON"]);
const itemStatusSchema = z.enum(["FUNCTIONAL", "BROKEN", "BEYOND_REPAIR"]);
const vehicleSizeSchema = z.enum(["LIGHT", "STANDARD", "HEAVY"]);
const locomotionSchema = z.enum(["LAND", "AIR", "SEA", "SNOW"]);

const generalInformationSchema = z.object({
  age: z.number().int(),
  avatarKey: z.string().nullable(),
  birthplace: z.string(),
  backstory: z.string().nullable(),
  summary: z.string().nullable(),
  level: z.number().int(),
  name: z.string(),
  surname: z.string(),
  profession: z.string(),
  race: raceSchema,
  specialAbility: z
    .object({
      name: z.enum([
        "INNATE_MANIPULATION",
        "TELEPATHY_DARKVISION",
        "DOUBLE_OPPOSABLE_THUMBS",
      ]),
      description: z.string(),
    })
    .nullable(),
  religion: religionSchema,
  height: z.number().int(),
  weight: z.number().int(),
});

const combatInformationSchema = z.object({
  armourCurrentHP: z.number().int(),
  armourMaxHP: z.number().int(),
  armourMod: z.number().int(),
  initiativeMod: z.number().int(),
  meleeAttackMod: z.number().int(),
  meleeDefenceMod: z.number().int(),
  rangeAttackMod: z.number().int(),
  rangeDefenceMod: z.number().int(),
  throwAttackMod: z.number().int(),
  speed: z.number().int(),
  reactionsPerRound: z.number().int(),
  reactionsRemaining: z.number().int(),
  maxCarryWeight: z.number().int(),
});

const saveTrackSchema = z.object({
  failures: z.number().int(),
  successes: z.number().int(),
});

const healthSchema = z.object({
  currentMentalHealth: z.number().int(),
  currentPhysicalHealth: z.number().int(),
  deathSaves: saveTrackSchema,
  madnessSaves: saveTrackSchema.nullable(),
  innateMentalHealth: z.number().int(),
  innatePhysicalHealth: z.number().int(),
  maxMentalHealth: z.number().int(),
  maxPhysicalHealth: z.number().int(),
  rolledMentalHealth: z.number().int(),
  rolledPhysicalHealth: z.number().int(),
  seriousPhysicalInjuries: z.number().int(),
  seriousTrauma: z.number().int(),
  status: statusSchema,
});

const innateAttributesSchema = z.object({
  constitution: z.object({
    resistanceExternal: z.number().int(),
    resistanceInternal: z.number().int(),
    stamina: z.number().int(),
  }),
  dexterity: z.object({
    agility: z.number().int(),
    manual: z.number().int(),
    stealth: z.number().int(),
  }),
  intelligence: z.object({
    deduction: z.number().int(),
    investigation: z.number().int(),
    memory: z.number().int(),
  }),
  personality: z.object({
    deception: z.number().int(),
    mentality: z.number().int(),
    persuasion: z.number().int(),
  }),
  strength: z.object({
    athletics: z.number().int(),
    bruteForce: z.number().int(),
    resilience: z.number().int(),
  }),
  wisdom: z.object({
    insight: z.number().int(),
    perception: z.number().int(),
    sense: z.number().int(),
  }),
});

const learnedSkillsSchema = z.object({
  generalSkills: z.object({
    GRID: z.number().int(),
    acrobatics: z.number().int(),
    aim: z.number().int(),
    driving: z.number().int(),
    generalKnowledge: z.number().int(),
    history: z.number().int(),
    manipulationNegotiation: z.number().int(),
    mechanics: z.number().int(),
    medicine: z.number().int(),
    melee: z.number().int(),
    performance: z.number().int(),
    research: z.number().int(),
    science: z.number().int(),
    software: z.number().int(),
    streetwise: z.number().int(),
    survival: z.number().int(),
  }),
  specialSkills: z.array(z.string()),
});

const sheetSchema = z.object({
  generalInformation: generalInformationSchema,
  combatInformation: combatInformationSchema,
  health: healthSchema,
  innateAttributes: innateAttributesSchema,
  learnedSkills: learnedSkillsSchema,
  notes: z.array(z.string()),
});

function nullishNumbers<const T extends readonly string[]>(keys: T) {
  return Object.fromEntries(keys.map((key) => [key, z.number().nullish()])) as {
    [K in T[number]]: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
  };
}

const embeddedUniqueItemSchema = z.object({
  localId: z.string(),
  sourceType: z.enum(["GLOBAL_ITEM", "STANDALONE"]),
  itemId: z.string().nullable(),
  itemType: itemTypeSchema.nullable(),
  nameOverride: z.string().nullable(),
  imageKeyOverride: z.string().nullable(),
  weightOverride: z.number().nullable(),
  descriptionOverride: z.string().nullable(),
  notesOverride: z.string().nullable(),
  usageOverride: z.string().nullable(),
  attackRollOverride: z.array(z.string()),
  damageOverride: z.unknown().nullable(),
  costInfoOverride: z.string().nullable(),
  specialTag: z.string().nullable(),
  equippableOverride: z.boolean().nullable(),
  equipSlotTypesOverride: z.array(z.string()).nullable(),
  vehicleMountableOverride: z.boolean().nullable(),
  botInstallableOverride: z.boolean().nullable(),
  botActionsOverride: z.unknown().nullable(),
  modifiesAttributeOverride: z.string().nullable(),
  modifiesSkillOverride: z.string().nullable(),
  isSpeedAlteredOverride: z.boolean().nullable(),
  ...nullishNumbers(itemNumberKeys),
});

const embeddedUniqueVehicleSchema = z.object({
  localId: z.string(),
  sourceType: z.enum(["GLOBAL_VEHICLE", "STANDALONE"]),
  vehicleId: z.string().nullable(),
  nameOverride: z.string().nullable(),
  brandOverride: z.string().nullable(),
  imageKeyOverride: z.string().nullable(),
  costInfoOverride: z.string().nullable(),
  descriptionOverride: z.string().nullable(),
  notesOverride: z.string().nullable(),
  specialTag: z.string().nullable(),
  locomotionModesOverride: z.array(locomotionSchema).nullable(),
  vehicleSizeCategoryOverride: vehicleSizeSchema.nullable(),
  ...nullishNumbers(vehicleNumberKeys),
});

const embeddedUniqueBotSchema = z.object({
  localId: z.string(),
  sourceType: z.enum(["OFFICIAL", "STANDALONE"]),
  botId: z.string().nullable(),
  nameOverride: z.string().nullable(),
  imageKeyOverride: z.string().nullable(),
  descriptionOverride: z.string().nullable(),
  usageOverride: z.string().nullable(),
  notesOverride: z.string().nullable(),
  actionsOverride: z.unknown().nullable(),
  additionalActionsOverride: z.unknown().nullable(),
  ...nullishNumbers(botNumberKeys),
});

const itemHoldingSchema = z.object({
  localId: z.string(),
  sourceType: z.enum(["GLOBAL_ITEM", "UNIQUE_ITEM"]),
  recordId: z.string(),
  currentUses: z.number().int(),
  isEquipped: z.boolean(),
  equipSlots: z.array(z.string()),
  botEquipSlots: z.array(z.string()),
  customName: z.string().nullable(),
  status: itemStatusSchema,
  itemLocation: z.string(),
});

/** Version 1 holdings were stacks: one row per item with a quantity. */
const stackedItemHoldingSchema = itemHoldingSchema.extend({
  quantity: z.number().int(),
});

const vehicleHoldingSchema = z.object({
  localId: z.string(),
  sourceType: z.enum(["GLOBAL_VEHICLE", "UNIQUE_VEHICLE"]),
  recordId: z.string(),
  customName: z.string().nullable(),
  currentHp: z.number().int(),
  maxHpBonus: z.number().int(),
  isBeyondRepair: z.boolean(),
  parkedAt: z.string().nullable(),
  notes: z.string().nullable(),
});

const botHoldingSchema = z.object({
  localId: z.string(),
  sourceType: z.enum(["OFFICIAL", "UNIQUE"]),
  recordId: z.string(),
  customName: z.string().nullable(),
  currentHp: z.number().int(),
  maxHpBonus: z.number().int(),
  notes: z.string().nullable(),
  processingPowerUpgrade: z.number().int(),
  physicalPowerUpgrade: z.number().int(),
  finesseCapacityUpgrade: z.number().int(),
  gridProtectionUpgrade: z.number().int(),
  batteryUpgrade: z.number().int(),
  batteryUsed: z.number().int(),
  isBeyondRepair: z.boolean(),
  reactionsRemaining: z.number().int(),
});

const characterPortHeaderSchema = z.object({
  kind: z.literal("neblir.character-port"),
  version: z.union([z.literal(1), z.literal(2)]),
});

const characterPortBodySchema = z.object({
  kind: z.literal("neblir.character-port"),
  character: sheetSchema,
  activeVehicleLocalId: z.string().nullable(),
  wallet: z.array(
    z.object({
      currencyId: z.string(),
      quantity: z.number().int(),
    })
  ),
  paths: z.array(
    z.object({
      pathId: z.string(),
      rank: z.number().int(),
      favouriteWeapon: z
        .object({
          sourceType: z.enum(["GLOBAL_ITEM", "UNIQUE_ITEM"]),
          recordId: z.string(),
        })
        .nullable(),
    })
  ),
  features: z.array(
    z.object({
      featureId: z.string(),
      grade: z.number().int(),
    })
  ),
  vehicles: z.array(vehicleHoldingSchema),
  bots: z.array(botHoldingSchema),
  mounts: z.array(
    z.object({
      vehicleLocalId: z.string(),
      itemLocalId: z.string(),
      mountSlot: z.string().nullable(),
    })
  ),
  installs: z.array(
    z.object({
      botLocalId: z.string(),
      itemLocalId: z.string(),
    })
  ),
  uniqueItems: z.array(embeddedUniqueItemSchema),
  uniqueVehicles: z.array(embeddedUniqueVehicleSchema),
  uniqueBots: z.array(embeddedUniqueBotSchema),
  images: z.array(
    z.object({
      id: z.string(),
      mediaType: z.string(),
      data: z.string(),
    })
  ),
});

const characterPortFileSchema = characterPortBodySchema.extend({
  version: z.literal(2),
  inventory: z.array(itemHoldingSchema),
});

const stackedCharacterPortFileSchema = characterPortBodySchema.extend({
  version: z.literal(1),
  inventory: z.array(stackedItemHoldingSchema),
});

export type CharacterPortFile = z.infer<typeof characterPortFileSchema>;
type StackedCharacterPortFile = z.infer<typeof stackedCharacterPortFileSchema>;
type StackedPortItemHolding = z.infer<typeof stackedItemHoldingSchema>;
export type CharacterPortSheet = z.infer<typeof sheetSchema>;

type SourceOverrideFields = Record<string, unknown>;

export type SourceUniqueItem = SourceOverrideFields & {
  id: string;
  sourceType: "GLOBAL_ITEM" | "CUSTOM_ITEM" | "STANDALONE" | "UNIQUE_ITEM";
  itemId?: string | null;
  itemType?: "GENERAL_ITEM" | "WEAPON" | null;
};

export type SourceCustomItem = SourceOverrideFields & {
  id: string;
  name: string;
  type: "GENERAL_ITEM" | "WEAPON";
  imageKey?: string | null;
  weight?: number | null;
};

export type SourceUniqueVehicle = SourceOverrideFields & {
  id: string;
  sourceType:
    | "GLOBAL_VEHICLE"
    | "CUSTOM_VEHICLE"
    | "STANDALONE"
    | "UNIQUE_VEHICLE";
  vehicleId?: string | null;
};

export type SourceCustomVehicle = SourceOverrideFields & {
  id: string;
  name: string;
  imageKey?: string | null;
};

export type SourceUniqueBot = SourceOverrideFields & {
  id: string;
  sourceType: "OFFICIAL" | "CUSTOM" | "STANDALONE";
  botId?: string | null;
};

export type SourceCustomBot = SourceOverrideFields & {
  id: string;
  name: string;
  imageKey?: string | null;
};

export type SourceItemHolding = {
  id: string;
  sourceType: "GLOBAL_ITEM" | "CUSTOM_ITEM" | "UNIQUE_ITEM" | "STANDALONE";
  itemId: string;
  quantity?: number;
  currentUses?: number;
  isEquipped?: boolean;
  equipSlots?: string[];
  botEquipSlots?: string[];
  customName?: string | null;
  status?: "FUNCTIONAL" | "BROKEN" | "BEYOND_REPAIR";
  itemLocation?: string;
  stashGameId?: string | null;
};

export type SourceVehicleHolding = {
  id: string;
  sourceType:
    | "GLOBAL_VEHICLE"
    | "CUSTOM_VEHICLE"
    | "UNIQUE_VEHICLE"
    | "STANDALONE";
  vehicleId: string;
  customName?: string | null;
  currentHp: number;
  maxHpBonus?: number;
  isBeyondRepair?: boolean;
  parkedAt?: string | null;
  notes?: string | null;
  passengerCharacterIds?: string[];
};

export type SourceBotHolding = {
  id: string;
  sourceType: "OFFICIAL" | "CUSTOM" | "UNIQUE";
  botId: string;
  customName?: string | null;
  currentHp: number;
  maxHpBonus?: number;
  notes?: string | null;
  processingPowerUpgrade?: number;
  physicalPowerUpgrade?: number;
  finesseCapacityUpgrade?: number;
  gridProtectionUpgrade?: number;
  batteryUpgrade?: number;
  batteryUsed?: number;
  isBeyondRepair?: boolean;
  reactionsRemaining?: number;
};

export type CharacterPortSource = {
  sheet: CharacterPortSheet;
  activeVehicleCharacterId?: string | null;
  wallet?: { currencyId: string; quantity: number }[];
  paths?: {
    pathId: string;
    rank: number;
    favouriteWeaponSourceType?:
      | "GLOBAL_ITEM"
      | "UNIQUE_ITEM"
      | "CUSTOM_ITEM"
      | null;
    favouriteWeaponItemId?: string | null;
  }[];
  features?: { featureId: string; grade: number }[];
  inventory?: SourceItemHolding[];
  vehicles?: SourceVehicleHolding[];
  bots?: SourceBotHolding[];
  mounts?: {
    vehicleCharacterId: string;
    itemCharacterId: string;
    mountSlot?: string | null;
  }[];
  installs?: { botCharacterId: string; itemCharacterId: string }[];
  uniqueItems?: SourceUniqueItem[];
  uniqueVehicles?: SourceUniqueVehicle[];
  uniqueBots?: SourceUniqueBot[];
  customItems?: SourceCustomItem[];
  customVehicles?: SourceCustomVehicle[];
  customBots?: SourceCustomBot[];
  leftBehind?: {
    games?: {
      gameId: string;
      npcGroup?: string | null;
      playGrantUserId?: string | null;
    }[];
    ownerUserIds?: string[];
    rollEventIds?: string[];
    initiative?: unknown[];
  };
};

type EmbeddedUniqueItem = z.infer<typeof embeddedUniqueItemSchema>;
type EmbeddedUniqueVehicle = z.infer<typeof embeddedUniqueVehicleSchema>;
type EmbeddedUniqueBot = z.infer<typeof embeddedUniqueBotSchema>;

export type ImportedCharacter = {
  characterId: string;
  ownerUserId: string;
  sheet: CharacterPortSheet;
  activeVehicleCharacterId: string | null;
  wallet: { currencyId: string; quantity: number }[];
  paths: {
    pathId: string;
    rank: number;
    favouriteWeaponSourceType: "GLOBAL_ITEM" | "UNIQUE_ITEM" | null;
    favouriteWeaponItemId: string | null;
  }[];
  features: { featureId: string; grade: number }[];
  inventory: (Omit<
    z.infer<typeof itemHoldingSchema>,
    "localId" | "recordId"
  > & {
    id: string;
    recordId: string;
  })[];
  vehicles: (Omit<
    z.infer<typeof vehicleHoldingSchema>,
    "localId" | "recordId"
  > & { id: string; recordId: string })[];
  bots: (Omit<z.infer<typeof botHoldingSchema>, "localId" | "recordId"> & {
    id: string;
    recordId: string;
  })[];
  mounts: {
    vehicleCharacterId: string;
    itemCharacterId: string;
    mountSlot: string | null;
  }[];
  installs: { botCharacterId: string; itemCharacterId: string }[];
  uniqueItems: (Omit<EmbeddedUniqueItem, "localId"> & {
    id: string;
    ownerUserId: string;
    gameId: null;
  })[];
  uniqueVehicles: (Omit<EmbeddedUniqueVehicle, "localId"> & {
    id: string;
    ownerUserId: string;
    gameId: null;
  })[];
  uniqueBots: (Omit<EmbeddedUniqueBot, "localId"> & {
    id: string;
    ownerUserId: string;
    gameId: null;
  })[];
};

export type CharacterPortGateway = {
  loadCharacter(characterId: string): Promise<CharacterPortSource | null>;
  missingOfficialIds(refs: OfficialIdRefs): Promise<string[]>;
  /** Slot types of each Official item found. A missing id is left out. */
  officialItemSlotTypes(itemIds: string[]): Promise<Map<string, string[]>>;
  readImage(
    key: string
  ): Promise<{ mediaType: string; bytes: Uint8Array } | null>;
  writeImage(input: {
    kind: PortImageKind;
    mediaType: string;
    bytes: Uint8Array;
  }): Promise<string>;
  deleteImage(key: string): Promise<void>;
  insertImportedCharacter(draft: ImportedCharacter): Promise<void>;
};

function newId(): string {
  return new ObjectId().toHexString();
}

function text(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

function boolOrNull(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === "string");
}

function nullableStringList(value: unknown): string[] | null {
  if (value == null) return null;
  return stringList(value);
}

function pickNumbers(
  source: SourceOverrideFields,
  keys: readonly string[]
): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const key of keys) out[key] = numberOrNull(source[key]);
  return out;
}

function preferNumber(override: unknown, base: number | null): number | null {
  return typeof override === "number" ? override : base;
}

function preferText(override: unknown, base: string | null): string | null {
  return typeof override === "string" ? override : base;
}

function preferBool(override: unknown, base: boolean | null): boolean | null {
  return typeof override === "boolean" ? override : base;
}

function preferList(override: unknown, base: string[]): string[] {
  const list = stringList(override);
  return list.length > 0 ? list : base;
}

function itemFromCustom(
  custom: SourceCustomItem,
  localId: string
): EmbeddedUniqueItem {
  const overrides = custom as SourceOverrideFields;
  return {
    localId,
    sourceType: "STANDALONE",
    itemId: null,
    itemType: custom.type,
    nameOverride: custom.name,
    imageKeyOverride: text(custom.imageKey),
    weightOverride: numberOrNull(custom.weight),
    descriptionOverride: text(overrides.description),
    notesOverride: text(overrides.notes),
    usageOverride: text(overrides.usage),
    attackRollOverride: stringList(overrides.attackRoll),
    damageOverride: overrides.damage ?? null,
    costInfoOverride: text(overrides.costInfo),
    specialTag: null,
    equippableOverride: boolOrNull(overrides.equippable),
    equipSlotTypesOverride: stringList(overrides.equipSlotTypes),
    vehicleMountableOverride: boolOrNull(overrides.vehicleMountable),
    botInstallableOverride: boolOrNull(overrides.botInstallable),
    botActionsOverride: overrides.botActions ?? null,
    modifiesAttributeOverride: text(overrides.modifiesAttribute),
    modifiesSkillOverride: text(overrides.modifiesSkill),
    isSpeedAlteredOverride: boolOrNull(overrides.isSpeedAltered),
    ...pickNumbers(
      {
        attackMeleeBonusOverride: overrides.attackMeleeBonus,
        attackRangeBonusOverride: overrides.attackRangeBonus,
        attackThrowBonusOverride: overrides.attackThrowBonus,
        defenceMeleeBonusOverride: overrides.defenceMeleeBonus,
        defenceRangeBonusOverride: overrides.defenceRangeBonus,
        gridAttackBonusOverride: overrides.gridAttackBonus,
        gridDefenceBonusOverride: overrides.gridDefenceBonus,
        effectiveRangeOverride: overrides.effectiveRange,
        maxRangeOverride: overrides.maxRange,
        confCostOverride: overrides.confCost,
        equipSlotCostOverride: overrides.equipSlotCost,
        maxUsesOverride: overrides.maxUses,
        attributeModOverride: overrides.attributeMod,
        skillModOverride: overrides.skillMod,
      },
      itemNumberKeys
    ),
  };
}

function overlayItem(
  base: EmbeddedUniqueItem,
  unique: SourceUniqueItem
): EmbeddedUniqueItem {
  const overrides = unique as SourceOverrideFields;
  return {
    ...base,
    localId: unique.id,
    nameOverride: preferText(overrides.nameOverride, base.nameOverride),
    imageKeyOverride: preferText(
      overrides.imageKeyOverride,
      base.imageKeyOverride
    ),
    weightOverride: preferNumber(overrides.weightOverride, base.weightOverride),
    descriptionOverride: preferText(
      overrides.descriptionOverride,
      base.descriptionOverride
    ),
    notesOverride: preferText(overrides.notesOverride, base.notesOverride),
    usageOverride: preferText(overrides.usageOverride, base.usageOverride),
    attackRollOverride: preferList(
      overrides.attackRollOverride,
      base.attackRollOverride
    ),
    damageOverride: overrides.damageOverride ?? base.damageOverride,
    costInfoOverride: preferText(
      overrides.costInfoOverride,
      base.costInfoOverride
    ),
    specialTag: preferText(overrides.specialTag, base.specialTag),
    equippableOverride: preferBool(
      overrides.equippableOverride,
      base.equippableOverride
    ),
    equipSlotTypesOverride:
      nullableStringList(overrides.equipSlotTypesOverride) ??
      base.equipSlotTypesOverride,
    vehicleMountableOverride: preferBool(
      overrides.vehicleMountableOverride,
      base.vehicleMountableOverride
    ),
    botInstallableOverride: preferBool(
      overrides.botInstallableOverride,
      base.botInstallableOverride
    ),
    botActionsOverride: overrides.botActionsOverride ?? base.botActionsOverride,
    modifiesAttributeOverride: preferText(
      overrides.modifiesAttributeOverride,
      base.modifiesAttributeOverride
    ),
    modifiesSkillOverride: preferText(
      overrides.modifiesSkillOverride,
      base.modifiesSkillOverride
    ),
    isSpeedAlteredOverride: preferBool(
      overrides.isSpeedAlteredOverride,
      base.isSpeedAlteredOverride
    ),
    itemType: unique.itemType ?? base.itemType,
    ...Object.fromEntries(
      itemNumberKeys.map((key) => [
        key,
        preferNumber(
          overrides[key],
          numberOrNull(base[key as keyof EmbeddedUniqueItem])
        ),
      ])
    ),
  };
}

function itemFromUnique(
  unique: SourceUniqueItem,
  custom: SourceCustomItem | null
): EmbeddedUniqueItem {
  if (unique.sourceType === "CUSTOM_ITEM") {
    if (!custom) {
      throw new CharacterPortError(
        `Could not read custom item ${unique.itemId ?? unique.id}`
      );
    }
    return overlayItem(itemFromCustom(custom, unique.id), unique);
  }
  const standalone =
    unique.sourceType === "STANDALONE" || unique.itemId == null;
  const overrides = unique as SourceOverrideFields;
  return overlayItem(
    {
      localId: unique.id,
      sourceType: standalone ? "STANDALONE" : "GLOBAL_ITEM",
      itemId: standalone ? null : (unique.itemId ?? null),
      itemType: standalone ? (unique.itemType ?? "GENERAL_ITEM") : null,
      nameOverride: null,
      imageKeyOverride: null,
      weightOverride: null,
      descriptionOverride: null,
      notesOverride: null,
      usageOverride: null,
      attackRollOverride: [],
      damageOverride: null,
      costInfoOverride: null,
      specialTag: null,
      equippableOverride: null,
      equipSlotTypesOverride: null,
      vehicleMountableOverride: null,
      botInstallableOverride: null,
      botActionsOverride: null,
      modifiesAttributeOverride: null,
      modifiesSkillOverride: null,
      isSpeedAlteredOverride: null,
      ...pickNumbers({}, itemNumberKeys),
    },
    { ...overrides, id: unique.id, sourceType: unique.sourceType }
  );
}

function vehicleFromCustom(
  custom: SourceCustomVehicle,
  localId: string
): EmbeddedUniqueVehicle {
  const overrides = custom as SourceOverrideFields;
  return {
    localId,
    sourceType: "STANDALONE",
    vehicleId: null,
    nameOverride: custom.name,
    brandOverride: text(overrides.brand),
    imageKeyOverride: text(custom.imageKey),
    costInfoOverride: text(overrides.costInfo),
    descriptionOverride: text(overrides.description),
    notesOverride: text(overrides.notes),
    specialTag: null,
    locomotionModesOverride: stringList(overrides.locomotionModes).filter(
      (mode): mode is "LAND" | "AIR" | "SEA" | "SNOW" =>
        mode === "LAND" || mode === "AIR" || mode === "SEA" || mode === "SNOW"
    ),
    vehicleSizeCategoryOverride:
      overrides.vehicleSizeCategory === "LIGHT" ||
      overrides.vehicleSizeCategory === "STANDARD" ||
      overrides.vehicleSizeCategory === "HEAVY"
        ? overrides.vehicleSizeCategory
        : null,
    ...pickNumbers(
      {
        yearOverride: overrides.year,
        confCostOverride: overrides.confCost,
        maxHpOverride: overrides.maxHp,
        travelSpeedKmhOverride: overrides.travelSpeedKmh,
        combatSpeedMetresOverride: overrides.combatSpeedMetres,
        manoeuvrabilityOverride: overrides.manoeuvrability,
        accelerationOverride: overrides.acceleration,
        weightOverride: overrides.weight,
        heightMetresOverride: overrides.heightMetres,
        maxCargoWeightKgOverride: overrides.maxCargoWeightKg,
        maxMountedItemsOverride: overrides.maxMountedItems,
        maxPassengersOverride: overrides.maxPassengers,
      },
      vehicleNumberKeys
    ),
  };
}

function overlayVehicle(
  base: EmbeddedUniqueVehicle,
  unique: SourceUniqueVehicle
): EmbeddedUniqueVehicle {
  const overrides = unique as SourceOverrideFields;
  const modes = stringList(overrides.locomotionModesOverride);
  return {
    ...base,
    localId: unique.id,
    nameOverride: preferText(overrides.nameOverride, base.nameOverride),
    brandOverride: preferText(overrides.brandOverride, base.brandOverride),
    imageKeyOverride: preferText(
      overrides.imageKeyOverride,
      base.imageKeyOverride
    ),
    costInfoOverride: preferText(
      overrides.costInfoOverride,
      base.costInfoOverride
    ),
    descriptionOverride: preferText(
      overrides.descriptionOverride,
      base.descriptionOverride
    ),
    notesOverride: preferText(overrides.notesOverride, base.notesOverride),
    specialTag: preferText(overrides.specialTag, base.specialTag),
    locomotionModesOverride:
      modes.length > 0
        ? modes.filter(
            (mode): mode is "LAND" | "AIR" | "SEA" | "SNOW" =>
              mode === "LAND" ||
              mode === "AIR" ||
              mode === "SEA" ||
              mode === "SNOW"
          )
        : base.locomotionModesOverride,
    vehicleSizeCategoryOverride:
      overrides.vehicleSizeCategoryOverride === "LIGHT" ||
      overrides.vehicleSizeCategoryOverride === "STANDARD" ||
      overrides.vehicleSizeCategoryOverride === "HEAVY"
        ? overrides.vehicleSizeCategoryOverride
        : base.vehicleSizeCategoryOverride,
    ...Object.fromEntries(
      vehicleNumberKeys.map((key) => [
        key,
        preferNumber(
          overrides[key],
          numberOrNull(base[key as keyof EmbeddedUniqueVehicle])
        ),
      ])
    ),
  };
}

function vehicleFromUnique(
  unique: SourceUniqueVehicle,
  custom: SourceCustomVehicle | null
): EmbeddedUniqueVehicle {
  if (unique.sourceType === "CUSTOM_VEHICLE") {
    if (!custom) {
      throw new CharacterPortError(
        `Could not read custom vehicle ${unique.vehicleId ?? unique.id}`
      );
    }
    return overlayVehicle(vehicleFromCustom(custom, unique.id), unique);
  }
  const standalone =
    unique.sourceType === "STANDALONE" || unique.vehicleId == null;
  return overlayVehicle(
    {
      localId: unique.id,
      sourceType: standalone ? "STANDALONE" : "GLOBAL_VEHICLE",
      vehicleId: standalone ? null : (unique.vehicleId ?? null),
      nameOverride: null,
      brandOverride: null,
      imageKeyOverride: null,
      costInfoOverride: null,
      descriptionOverride: null,
      notesOverride: null,
      specialTag: null,
      locomotionModesOverride: null,
      vehicleSizeCategoryOverride: null,
      ...pickNumbers({}, vehicleNumberKeys),
    },
    unique
  );
}

function botNumbersFromCustom(
  overrides: SourceOverrideFields
): Record<string, number | null> {
  return pickNumbers(
    {
      confCostOverride: overrides.confCost,
      maxHpOverride: overrides.maxHp,
      maxCargoWeightKgOverride: overrides.maxCargoWeightKg,
      maxInstalledItemsOverride: overrides.maxInstalledItems,
      speedOverride: overrides.speed,
      maxCarryWeightOverride: overrides.maxCarryWeight,
      heightMetresOverride: overrides.heightMetres,
      weightOverride: overrides.weight,
      processingPowerOverride: overrides.processingPower,
      processingPowerMaxPotentialOverride:
        overrides.processingPowerMaxPotential,
      physicalPowerOverride: overrides.physicalPower,
      physicalPowerMaxPotentialOverride: overrides.physicalPowerMaxPotential,
      finesseCapacityOverride: overrides.finesseCapacity,
      finesseCapacityMaxPotentialOverride:
        overrides.finesseCapacityMaxPotential,
      gridProtectionOverride: overrides.gridProtection,
      gridProtectionMaxPotentialOverride: overrides.gridProtectionMaxPotential,
      batteryCapacityOverride: overrides.batteryCapacity,
      batteryMaxPotentialOverride: overrides.batteryMaxPotential,
      attackMeleeOverride: overrides.attackMelee,
      attackRangeOverride: overrides.attackRange,
      defenceMeleeOverride: overrides.defenceMelee,
      defenceRangeOverride: overrides.defenceRange,
      defenceGridOverride: overrides.defenceGrid,
      numberOfReactionsOverride: overrides.numberOfReactions,
    },
    botNumberKeys
  );
}

function botFromCustom(
  custom: SourceCustomBot,
  localId: string
): EmbeddedUniqueBot {
  const overrides = custom as SourceOverrideFields;
  return {
    localId,
    sourceType: "STANDALONE",
    botId: null,
    nameOverride: custom.name,
    imageKeyOverride: text(custom.imageKey),
    descriptionOverride: text(overrides.description),
    usageOverride: text(overrides.usage),
    notesOverride: text(overrides.notes),
    actionsOverride: overrides.actions ?? null,
    additionalActionsOverride: overrides.additionalActions ?? null,
    ...botNumbersFromCustom(overrides),
  };
}

function overlayBot(
  base: EmbeddedUniqueBot,
  unique: SourceUniqueBot
): EmbeddedUniqueBot {
  const overrides = unique as SourceOverrideFields;
  return {
    ...base,
    localId: unique.id,
    nameOverride: preferText(overrides.nameOverride, base.nameOverride),
    imageKeyOverride: preferText(
      overrides.imageKeyOverride,
      base.imageKeyOverride
    ),
    descriptionOverride: preferText(
      overrides.descriptionOverride,
      base.descriptionOverride
    ),
    usageOverride: preferText(overrides.usageOverride, base.usageOverride),
    notesOverride: preferText(overrides.notesOverride, base.notesOverride),
    actionsOverride: overrides.actionsOverride ?? base.actionsOverride,
    additionalActionsOverride:
      overrides.additionalActionsOverride ?? base.additionalActionsOverride,
    ...Object.fromEntries(
      botNumberKeys.map((key) => [
        key,
        preferNumber(
          overrides[key],
          numberOrNull(base[key as keyof EmbeddedUniqueBot])
        ),
      ])
    ),
  };
}

function botFromUnique(
  unique: SourceUniqueBot,
  custom: SourceCustomBot | null
): EmbeddedUniqueBot {
  if (unique.sourceType === "CUSTOM") {
    if (!custom) {
      throw new CharacterPortError(
        `Could not read custom bot ${unique.botId ?? unique.id}`
      );
    }
    return overlayBot(botFromCustom(custom, unique.id), unique);
  }
  const standalone = unique.sourceType === "STANDALONE" || unique.botId == null;
  return overlayBot(
    {
      localId: unique.id,
      sourceType: standalone ? "STANDALONE" : "OFFICIAL",
      botId: standalone ? null : (unique.botId ?? null),
      nameOverride: null,
      imageKeyOverride: null,
      descriptionOverride: null,
      usageOverride: null,
      notesOverride: null,
      actionsOverride: null,
      additionalActionsOverride: null,
      ...pickNumbers({}, botNumberKeys),
    },
    unique
  );
}

function requireRecord<T extends { id: string }>(
  rows: T[],
  id: string,
  label: string
): T {
  const row = rows.find((entry) => entry.id === id);
  if (!row) throw new CharacterPortError(`Could not read ${label} ${id}`);
  return row;
}

export function portFavouriteWeaponSource(
  sourceType: string | null | undefined,
  itemId: string | null | undefined
): "GLOBAL_ITEM" | "UNIQUE_ITEM" | "CUSTOM_ITEM" | null {
  if (itemId == null) return null;
  if (sourceType === "CUSTOM_ITEM") return "CUSTOM_ITEM";
  if (sourceType === "UNIQUE_ITEM" || sourceType === "STANDALONE") {
    return "UNIQUE_ITEM";
  }
  return "GLOBAL_ITEM";
}

type PortHoldingRef = { sourceType: string; recordId: string };
type PortFavouriteRef = {
  favouriteWeaponSourceType?: string | null;
  favouriteWeaponItemId?: string | null;
};

export function collectPortHoldingIds(input: {
  items: PortHoldingRef[];
  vehicles: PortHoldingRef[];
  bots: PortHoldingRef[];
  favourites: PortFavouriteRef[];
}) {
  const uniqueItemIds = new Set<string>();
  const customItemIds = new Set<string>();
  const uniqueVehicleIds = new Set<string>();
  const customVehicleIds = new Set<string>();
  const uniqueBotIds = new Set<string>();
  const customBotIds = new Set<string>();

  for (const row of input.items) {
    if (row.sourceType === "CUSTOM_ITEM") customItemIds.add(row.recordId);
    if (row.sourceType === "UNIQUE_ITEM" || row.sourceType === "STANDALONE") {
      uniqueItemIds.add(row.recordId);
    }
  }
  for (const row of input.vehicles) {
    if (row.sourceType === "CUSTOM_VEHICLE") customVehicleIds.add(row.recordId);
    if (
      row.sourceType === "UNIQUE_VEHICLE" ||
      row.sourceType === "STANDALONE"
    ) {
      uniqueVehicleIds.add(row.recordId);
    }
  }
  for (const row of input.bots) {
    if (row.sourceType === "CUSTOM") customBotIds.add(row.recordId);
    if (row.sourceType === "UNIQUE") uniqueBotIds.add(row.recordId);
  }
  for (const path of input.favourites) {
    const sourceType = portFavouriteWeaponSource(
      path.favouriteWeaponSourceType,
      path.favouriteWeaponItemId
    );
    if (sourceType === "CUSTOM_ITEM" && path.favouriteWeaponItemId) {
      customItemIds.add(path.favouriteWeaponItemId);
    }
    if (sourceType === "UNIQUE_ITEM" && path.favouriteWeaponItemId) {
      uniqueItemIds.add(path.favouriteWeaponItemId);
    }
  }

  return {
    uniqueItemIds,
    customItemIds,
    uniqueVehicleIds,
    customVehicleIds,
    uniqueBotIds,
    customBotIds,
  };
}

function embedRecords(source: CharacterPortSource) {
  const uniqueItems = source.uniqueItems ?? [];
  const customItems = source.customItems ?? [];
  const uniqueVehicles = source.uniqueVehicles ?? [];
  const customVehicles = source.customVehicles ?? [];
  const uniqueBots = source.uniqueBots ?? [];
  const customBots = source.customBots ?? [];
  const {
    uniqueItemIds: itemIds,
    customItemIds,
    uniqueVehicleIds: vehicleIds,
    customVehicleIds,
    uniqueBotIds: botIds,
    customBotIds,
  } = collectPortHoldingIds({
    items: (source.inventory ?? []).map((row) => ({
      sourceType: row.sourceType,
      recordId: row.itemId,
    })),
    vehicles: (source.vehicles ?? []).map((row) => ({
      sourceType: row.sourceType,
      recordId: row.vehicleId,
    })),
    bots: (source.bots ?? []).map((row) => ({
      sourceType: row.sourceType,
      recordId: row.botId,
    })),
    favourites: source.paths ?? [],
  });
  const items: EmbeddedUniqueItem[] = [];
  for (const id of customItemIds) {
    items.push(
      itemFromCustom(requireRecord(customItems, id, "custom item"), id)
    );
  }
  for (const id of itemIds) {
    const unique = requireRecord(uniqueItems, id, "unique item");
    const custom =
      unique.sourceType === "CUSTOM_ITEM" && unique.itemId
        ? requireRecord(customItems, unique.itemId, "custom item")
        : null;
    items.push(itemFromUnique(unique, custom));
  }

  const vehicles: EmbeddedUniqueVehicle[] = [];
  for (const id of customVehicleIds) {
    vehicles.push(
      vehicleFromCustom(requireRecord(customVehicles, id, "custom vehicle"), id)
    );
  }
  for (const id of vehicleIds) {
    const unique = requireRecord(uniqueVehicles, id, "unique vehicle");
    const custom =
      unique.sourceType === "CUSTOM_VEHICLE" && unique.vehicleId
        ? requireRecord(customVehicles, unique.vehicleId, "custom vehicle")
        : null;
    vehicles.push(vehicleFromUnique(unique, custom));
  }

  const bots: EmbeddedUniqueBot[] = [];
  for (const id of customBotIds) {
    bots.push(botFromCustom(requireRecord(customBots, id, "custom bot"), id));
  }
  for (const id of botIds) {
    const unique = requireRecord(uniqueBots, id, "unique bot");
    const custom =
      unique.sourceType === "CUSTOM" && unique.botId
        ? requireRecord(customBots, unique.botId, "custom bot")
        : null;
    bots.push(botFromUnique(unique, custom));
  }

  return { items, vehicles, bots };
}

type PortItemHolding = z.infer<typeof itemHoldingSchema>;
type PortMount = CharacterPortFile["mounts"][number];
type PortInstall = CharacterPortFile["installs"][number];

type StackedPortHoldings = {
  inventory: StackedPortItemHolding[];
  mounts: PortMount[];
  installs: PortInstall[];
  uniqueItems: EmbeddedUniqueItem[];
  /** Vehicle, bot, and unique record local ids a new copy id must not reuse. */
  otherLocalIds: string[];
};

function holdsSeveralCopies(row: StackedPortItemHolding): boolean {
  return row.quantity > 1;
}

/** Where a holding's slot types come from: known now, an Official item, or nowhere. */
type PortSlotTypeSource =
  | { kind: "known"; equipSlotTypes: string[] }
  | { kind: "official"; itemId: string; fallback: string[] | null }
  | { kind: "unresolved" };

function portSlotTypeSource(
  row: StackedPortItemHolding,
  uniqueItems: EmbeddedUniqueItem[]
): PortSlotTypeSource {
  if (row.sourceType === "GLOBAL_ITEM") {
    return { kind: "official", itemId: row.recordId, fallback: null };
  }
  const unique = uniqueItems.find((item) => item.localId === row.recordId);
  if (!unique) return { kind: "unresolved" };
  if (unique.equipSlotTypesOverride != null) {
    return { kind: "known", equipSlotTypes: unique.equipSlotTypesOverride };
  }
  if (unique.sourceType === "STANDALONE" || unique.itemId == null) {
    return { kind: "known", equipSlotTypes: [] };
  }
  return { kind: "official", itemId: unique.itemId, fallback: [] };
}

function resolvePortSlotTypes(
  source: PortSlotTypeSource,
  officialSlotTypes: Map<string, string[]>
): ItemHoldingSlotTypes | null {
  if (source.kind === "unresolved") return null;
  if (source.kind === "known") return { equipSlotTypes: source.equipSlotTypes };
  const equipSlotTypes =
    officialSlotTypes.get(source.itemId) ?? source.fallback;
  return equipSlotTypes ? { equipSlotTypes } : null;
}

function copyLocalIdAllocator(taken: Set<string>) {
  return (localId: string) => {
    let suffix = 2;
    while (taken.has(`${localId}:copy-${suffix}`)) suffix += 1;
    const id = `${localId}:copy-${suffix}`;
    taken.add(id);
    return id;
  };
}

function expandStackedHolding(
  row: StackedPortItemHolding,
  characterId: string,
  slotTypes: ItemHoldingSlotTypes | null,
  nextCopyLocalId: (localId: string) => string
): PortItemHolding[] {
  const copies = expandItemHoldingStack(
    {
      id: row.localId,
      characterId,
      sourceType: row.sourceType,
      itemId: row.recordId,
      quantity: row.quantity,
      currentUses: row.currentUses,
      equipSlots: row.equipSlots,
      botEquipSlots: row.botEquipSlots,
      customName: row.customName,
      status: row.status,
      itemLocation: row.itemLocation,
    },
    slotTypes
  );
  return copies.map((copy, index) => ({
    localId: index === 0 ? row.localId : nextCopyLocalId(row.localId),
    sourceType: row.sourceType,
    recordId: row.recordId,
    currentUses: copy.currentUses,
    isEquipped: copy.isEquipped,
    equipSlots: copy.equipSlots,
    botEquipSlots: copy.botEquipSlots,
    customName: row.customName,
    status: row.status,
    itemLocation: row.itemLocation,
  }));
}

/**
 * Turns stacked holdings into one holding per copy, by the same rule as the
 * per-copy migration. Each extra copy of a mounted or installed stack is
 * mounted or installed too.
 */
async function expandPortHoldings(
  stacked: StackedPortHoldings,
  characterId: string,
  gateway: Pick<CharacterPortGateway, "officialItemSlotTypes">
): Promise<Pick<CharacterPortFile, "inventory" | "mounts" | "installs">> {
  const sources = new Map(
    stacked.inventory
      .filter(holdsSeveralCopies)
      .map((row) => [row.localId, portSlotTypeSource(row, stacked.uniqueItems)])
  );
  const officialIds = [
    ...new Set(
      [...sources.values()].flatMap((source) =>
        source.kind === "official" ? [source.itemId] : []
      )
    ),
  ];
  const officialSlotTypes =
    officialIds.length === 0
      ? new Map<string, string[]>()
      : await gateway.officialItemSlotTypes(officialIds);
  const nextCopyLocalId = copyLocalIdAllocator(
    new Set([
      ...stacked.inventory.map((row) => row.localId),
      ...stacked.uniqueItems.map((item) => item.localId),
      ...stacked.otherLocalIds,
    ])
  );
  const copyIdsByLocalId = new Map<string, string[]>();
  const inventory: PortItemHolding[] = [];

  for (const row of stacked.inventory) {
    const { quantity: _quantity, ...holding } = row;
    const source = sources.get(row.localId);
    if (!source) {
      inventory.push(holding);
      continue;
    }
    const copies = expandStackedHolding(
      row,
      characterId,
      resolvePortSlotTypes(source, officialSlotTypes),
      nextCopyLocalId
    );
    copyIdsByLocalId.set(
      row.localId,
      copies.map((copy) => copy.localId)
    );
    inventory.push(...copies);
  }

  const copiesOf = (itemLocalId: string) =>
    copyIdsByLocalId.get(itemLocalId) ?? [itemLocalId];
  return {
    inventory,
    mounts: stacked.mounts.flatMap((mount) =>
      copiesOf(mount.itemLocalId).map((itemLocalId) => ({
        ...mount,
        itemLocalId,
      }))
    ),
    installs: stacked.installs.flatMap((install) =>
      copiesOf(install.itemLocalId).map((itemLocalId) => ({
        ...install,
        itemLocalId,
      }))
    ),
  };
}

function stackedItemHolding(row: SourceItemHolding): StackedPortItemHolding {
  const unique = row.sourceType !== "GLOBAL_ITEM";
  return {
    localId: row.id,
    sourceType: unique ? "UNIQUE_ITEM" : "GLOBAL_ITEM",
    recordId: row.itemId,
    quantity: row.quantity ?? 1,
    currentUses: row.currentUses ?? 0,
    isEquipped: row.isEquipped ?? false,
    equipSlots: row.equipSlots ?? [],
    botEquipSlots: row.botEquipSlots ?? [],
    customName: row.customName ?? null,
    status: row.status ?? "FUNCTIONAL",
    itemLocation: row.itemLocation ?? ITEM_LOCATION_CARRIED,
  };
}

function vehicleHolding(
  row: SourceVehicleHolding
): z.infer<typeof vehicleHoldingSchema> {
  const unique = row.sourceType !== "GLOBAL_VEHICLE";
  return {
    localId: row.id,
    sourceType: unique ? "UNIQUE_VEHICLE" : "GLOBAL_VEHICLE",
    recordId: row.vehicleId,
    customName: row.customName ?? null,
    currentHp: row.currentHp,
    maxHpBonus: row.maxHpBonus ?? 0,
    isBeyondRepair: row.isBeyondRepair ?? false,
    parkedAt: row.parkedAt ?? null,
    notes: row.notes ?? null,
  };
}

function botHolding(row: SourceBotHolding): z.infer<typeof botHoldingSchema> {
  return {
    localId: row.id,
    sourceType: row.sourceType === "OFFICIAL" ? "OFFICIAL" : "UNIQUE",
    recordId: row.botId,
    customName: row.customName ?? null,
    currentHp: row.currentHp,
    maxHpBonus: row.maxHpBonus ?? 0,
    notes: row.notes ?? null,
    processingPowerUpgrade: row.processingPowerUpgrade ?? 0,
    physicalPowerUpgrade: row.physicalPowerUpgrade ?? 0,
    finesseCapacityUpgrade: row.finesseCapacityUpgrade ?? 0,
    gridProtectionUpgrade: row.gridProtectionUpgrade ?? 0,
    batteryUpgrade: row.batteryUpgrade ?? 0,
    batteryUsed: row.batteryUsed ?? 0,
    isBeyondRepair: row.isBeyondRepair ?? false,
    reactionsRemaining: row.reactionsRemaining ?? 0,
  };
}

type ImageSlot = { id: string; mediaType: string; data: string };

async function embedImageKey(
  key: string | null,
  gateway: CharacterPortGateway,
  cache: Map<string, string>,
  images: ImageSlot[]
): Promise<string | null> {
  if (key == null || key === "") return null;
  if (isCatalogueImageKey(key)) return key;
  const existing = cache.get(key);
  if (existing) return existing;
  const read = await gateway.readImage(key);
  if (!read || read.bytes.byteLength === 0) {
    throw new CharacterPortError(`Could not read image ${key}`);
  }
  const id = `port-image:${cache.size + 1}`;
  cache.set(key, id);
  images.push({
    id,
    mediaType: read.mediaType,
    data: Buffer.from(read.bytes).toString("base64"),
  });
  return id;
}

function officialRefs(
  file: CharacterPortFile | StackedCharacterPortFile
): OfficialIdRefs {
  const itemIds: string[] = [];
  const vehicleIds: string[] = [];
  const botIds: string[] = [];
  for (const row of file.inventory) {
    if (row.sourceType === "GLOBAL_ITEM") itemIds.push(row.recordId);
  }
  for (const row of file.vehicles) {
    if (row.sourceType === "GLOBAL_VEHICLE") vehicleIds.push(row.recordId);
  }
  for (const row of file.bots) {
    if (row.sourceType === "OFFICIAL") botIds.push(row.recordId);
  }
  for (const path of file.paths) {
    if (path.favouriteWeapon?.sourceType === "GLOBAL_ITEM") {
      itemIds.push(path.favouriteWeapon.recordId);
    }
  }
  for (const item of file.uniqueItems) {
    if (item.sourceType === "GLOBAL_ITEM" && item.itemId)
      itemIds.push(item.itemId);
  }
  for (const vehicle of file.uniqueVehicles) {
    if (vehicle.sourceType === "GLOBAL_VEHICLE" && vehicle.vehicleId) {
      vehicleIds.push(vehicle.vehicleId);
    }
  }
  for (const bot of file.uniqueBots) {
    if (bot.sourceType === "OFFICIAL" && bot.botId) botIds.push(bot.botId);
  }
  return {
    itemIds: [...new Set(itemIds)],
    vehicleIds: [...new Set(vehicleIds)],
    botIds: [...new Set(botIds)],
    pathIds: [...new Set(file.paths.map((path) => path.pathId))],
    featureIds: [...new Set(file.features.map((feature) => feature.featureId))],
    currencyIds: [...new Set(file.wallet.map((holding) => holding.currencyId))],
  };
}

function rewriteLocation(location: string, ids: Map<string, string>): string {
  const mounted = parseVehicleMountedItemLocation(location);
  if (mounted) {
    const next = ids.get(mounted);
    return next ? vehicleMountedItemLocation(next) : ITEM_LOCATION_CARRIED;
  }
  const cargo = parseVehicleCargoItemLocation(location);
  if (cargo) {
    const next = ids.get(cargo);
    return next ? vehicleCargoItemLocation(next) : ITEM_LOCATION_CARRIED;
  }
  const bot = parseBotItemLocation(location);
  if (bot) {
    const next = ids.get(bot.botCharacterId);
    return next ? botItemLocation(bot.place, next) : ITEM_LOCATION_CARRIED;
  }
  return location;
}

function storedKey(
  value: string | null,
  keys: Map<string, string>
): string | null {
  if (value == null) return null;
  if (!value.startsWith("port-image:")) return value;
  const key = keys.get(value);
  if (!key) throw new CharacterPortError("Could not store a character image");
  return key;
}

async function discardStoredImages(
  gateway: CharacterPortGateway,
  keys: string[]
): Promise<void> {
  await Promise.allSettled(keys.map((key) => gateway.deleteImage(key)));
}

async function writePortImages(
  file: CharacterPortFile,
  gateway: CharacterPortGateway
): Promise<Map<string, string>> {
  const written = new Map<string, string>();
  const jobs: { ref: string | null; kind: PortImageKind }[] = [
    { ref: file.character.generalInformation.avatarKey, kind: "characters" },
  ];
  for (const item of file.uniqueItems) {
    jobs.push({ ref: item.imageKeyOverride, kind: "unique_items" });
  }
  for (const vehicle of file.uniqueVehicles) {
    jobs.push({ ref: vehicle.imageKeyOverride, kind: "unique_vehicles" });
  }
  for (const bot of file.uniqueBots) {
    jobs.push({ ref: bot.imageKeyOverride, kind: "unique_bots" });
  }
  try {
    for (const job of jobs) {
      if (!job.ref?.startsWith("port-image:")) continue;
      if (written.has(job.ref)) continue;
      const image = file.images.find((entry) => entry.id === job.ref);
      if (!image) {
        throw new CharacterPortError("Could not store a character image");
      }
      const bytes = Uint8Array.from(Buffer.from(image.data, "base64"));
      if (bytes.byteLength === 0) {
        throw new CharacterPortError("Could not store a character image");
      }
      const key = await gateway.writeImage({
        kind: job.kind,
        mediaType: image.mediaType,
        bytes,
      });
      if (!key) throw new Error("empty image key");
      written.set(job.ref, key);
    }
  } catch (error) {
    await discardStoredImages(gateway, [...written.values()]);
    if (error instanceof CharacterPortError) throw error;
    throw new CharacterPortError("Could not store a character image");
  }
  return written;
}

function assertFileLinks(file: CharacterPortFile | StackedCharacterPortFile) {
  const itemIds = new Set(file.uniqueItems.map((item) => item.localId));
  const vehicleIds = new Set(
    file.uniqueVehicles.map((vehicle) => vehicle.localId)
  );
  const botIds = new Set(file.uniqueBots.map((bot) => bot.localId));
  const holdingIds = new Set([
    ...file.inventory.map((row) => row.localId),
    ...file.vehicles.map((row) => row.localId),
    ...file.bots.map((row) => row.localId),
  ]);
  for (const row of file.inventory) {
    if (row.sourceType === "UNIQUE_ITEM" && !itemIds.has(row.recordId)) {
      throw new CharacterPortError("Character port file is not valid");
    }
  }
  for (const row of file.vehicles) {
    if (row.sourceType === "UNIQUE_VEHICLE" && !vehicleIds.has(row.recordId)) {
      throw new CharacterPortError("Character port file is not valid");
    }
  }
  for (const row of file.bots) {
    if (row.sourceType === "UNIQUE" && !botIds.has(row.recordId)) {
      throw new CharacterPortError("Character port file is not valid");
    }
  }
  for (const path of file.paths) {
    if (
      path.favouriteWeapon?.sourceType === "UNIQUE_ITEM" &&
      !itemIds.has(path.favouriteWeapon.recordId)
    ) {
      throw new CharacterPortError("Character port file is not valid");
    }
  }
  if (
    file.activeVehicleLocalId != null &&
    !file.vehicles.some(
      (vehicle) => vehicle.localId === file.activeVehicleLocalId
    )
  ) {
    throw new CharacterPortError("Character port file is not valid");
  }
  for (const mount of file.mounts) {
    if (
      !holdingIds.has(mount.vehicleLocalId) ||
      !holdingIds.has(mount.itemLocalId)
    ) {
      throw new CharacterPortError("Character port file is not valid");
    }
  }
  for (const install of file.installs) {
    if (
      !holdingIds.has(install.botLocalId) ||
      !holdingIds.has(install.itemLocalId)
    ) {
      throw new CharacterPortError("Character port file is not valid");
    }
  }
}

export function characterPortDownloadName(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${base.length > 0 ? base : "character"}-character-port.json`;
}

export async function exportCharacterPort(
  characterId: string,
  gateway: CharacterPortGateway
): Promise<CharacterPortFile | null> {
  const source = await gateway.loadCharacter(characterId);
  if (!source) return null;
  const embedded = embedRecords(source);
  const ownedVehicleIds = new Set(
    (source.vehicles ?? []).map((vehicle) => vehicle.id)
  );
  const active =
    source.activeVehicleCharacterId != null &&
    ownedVehicleIds.has(source.activeVehicleCharacterId)
      ? source.activeVehicleCharacterId
      : null;
  const paths = (source.paths ?? []).map((path) => {
    const sourceType = portFavouriteWeaponSource(
      path.favouriteWeaponSourceType,
      path.favouriteWeaponItemId
    );
    if (sourceType == null || path.favouriteWeaponItemId == null) {
      return { pathId: path.pathId, rank: path.rank, favouriteWeapon: null };
    }
    return {
      pathId: path.pathId,
      rank: path.rank,
      favouriteWeapon: {
        sourceType:
          sourceType === "GLOBAL_ITEM"
            ? ("GLOBAL_ITEM" as const)
            : ("UNIQUE_ITEM" as const),
        recordId: path.favouriteWeaponItemId,
      },
    };
  });
  const images: ImageSlot[] = [];
  const cache = new Map<string, string>();
  const avatarKey = await embedImageKey(
    source.sheet.generalInformation.avatarKey,
    gateway,
    cache,
    images
  );
  const uniqueItems = [];
  for (const item of embedded.items) {
    uniqueItems.push({
      ...item,
      imageKeyOverride: await embedImageKey(
        item.imageKeyOverride,
        gateway,
        cache,
        images
      ),
    });
  }
  const uniqueVehicles = [];
  for (const vehicle of embedded.vehicles) {
    uniqueVehicles.push({
      ...vehicle,
      imageKeyOverride: await embedImageKey(
        vehicle.imageKeyOverride,
        gateway,
        cache,
        images
      ),
    });
  }
  const uniqueBots = [];
  for (const bot of embedded.bots) {
    uniqueBots.push({
      ...bot,
      imageKeyOverride: await embedImageKey(
        bot.imageKeyOverride,
        gateway,
        cache,
        images
      ),
    });
  }
  const holdings = await expandPortHoldings(
    {
      inventory: (source.inventory ?? []).map(stackedItemHolding),
      mounts: (source.mounts ?? []).map((mount) => ({
        vehicleLocalId: mount.vehicleCharacterId,
        itemLocalId: mount.itemCharacterId,
        mountSlot: mount.mountSlot ?? null,
      })),
      installs: (source.installs ?? []).map((install) => ({
        botLocalId: install.botCharacterId,
        itemLocalId: install.itemCharacterId,
      })),
      uniqueItems: embedded.items,
      otherLocalIds: [
        ...(source.vehicles ?? []).map((vehicle) => vehicle.id),
        ...(source.bots ?? []).map((bot) => bot.id),
        ...embedded.vehicles.map((vehicle) => vehicle.localId),
        ...embedded.bots.map((bot) => bot.localId),
      ],
    },
    characterId,
    gateway
  );
  const built = {
    kind: "neblir.character-port" as const,
    version: 2 as const,
    character: {
      ...source.sheet,
      generalInformation: {
        ...source.sheet.generalInformation,
        avatarKey,
      },
    },
    activeVehicleLocalId: active,
    wallet: source.wallet ?? [],
    paths,
    features: source.features ?? [],
    inventory: holdings.inventory,
    vehicles: (source.vehicles ?? []).map(vehicleHolding),
    bots: (source.bots ?? []).map(botHolding),
    mounts: holdings.mounts,
    installs: holdings.installs,
    uniqueItems,
    uniqueVehicles,
    uniqueBots,
    images,
  };
  const parsed = characterPortFileSchema.safeParse(built);
  if (!parsed.success) {
    throw new CharacterPortError("Character port file is not valid");
  }
  return parsed.data;
}

function invalidCharacterPortFile(error: z.ZodError): CharacterPortError {
  const details = error.issues
    .map((issue) => {
      const path = issue.path.map(String).join(".");
      return path.length > 0 ? `${path}: ${issue.message}` : issue.message;
    })
    .join(". ");
  return new CharacterPortError(`Character port file is not valid. ${details}`);
}

function parseCharacterPortFile(
  file: unknown
): CharacterPortFile | StackedCharacterPortFile {
  const header = characterPortHeaderSchema.safeParse(file);
  if (!header.success) {
    throw invalidCharacterPortFile(header.error);
  }
  const parsed =
    header.data.version === 1
      ? stackedCharacterPortFileSchema.safeParse(file)
      : characterPortFileSchema.safeParse(file);
  if (!parsed.success) {
    throw invalidCharacterPortFile(parsed.error);
  }
  return parsed.data;
}

export async function importCharacterPort(
  file: unknown,
  ownerUserId: string,
  gateway: CharacterPortGateway
): Promise<{ characterId: string }> {
  const parsed = parseCharacterPortFile(file);
  assertFileLinks(parsed);
  const missing = [
    ...new Set(await gateway.missingOfficialIds(officialRefs(parsed))),
  ]
    .filter((id) => id.length > 0)
    .sort((left, right) => left.localeCompare(right));
  if (missing.length > 0) {
    const label =
      missing.length === 1 ? "Missing Official id" : "Missing Official ids";
    throw new CharacterPortError(`${label}: ${missing.join(", ")}`);
  }
  const characterId = newId();
  const port: CharacterPortFile =
    parsed.version === 1
      ? {
          ...parsed,
          version: 2,
          ...(await expandPortHoldings(
            {
              ...parsed,
              otherLocalIds: [
                ...parsed.vehicles.map((vehicle) => vehicle.localId),
                ...parsed.bots.map((bot) => bot.localId),
                ...parsed.uniqueVehicles.map((vehicle) => vehicle.localId),
                ...parsed.uniqueBots.map((bot) => bot.localId),
              ],
            },
            characterId,
            gateway
          )),
        }
      : parsed;
  const imageKeys = await writePortImages(port, gateway);
  const ids = new Map<string, string>();
  const allocate = (localId: string) => {
    const id = newId();
    ids.set(localId, id);
    return id;
  };
  const uniqueItems = port.uniqueItems.map((item) => ({
    ...item,
    id: allocate(item.localId),
    ownerUserId,
    gameId: null as null,
    imageKeyOverride: storedKey(item.imageKeyOverride, imageKeys),
  }));
  const uniqueVehicles = port.uniqueVehicles.map((vehicle) => ({
    ...vehicle,
    id: allocate(vehicle.localId),
    ownerUserId,
    gameId: null as null,
    imageKeyOverride: storedKey(vehicle.imageKeyOverride, imageKeys),
  }));
  const uniqueBots = port.uniqueBots.map((bot) => ({
    ...bot,
    id: allocate(bot.localId),
    ownerUserId,
    gameId: null as null,
    imageKeyOverride: storedKey(bot.imageKeyOverride, imageKeys),
  }));
  const inventory = port.inventory.map((row) => ({
    ...row,
    id: allocate(row.localId),
    recordId:
      row.sourceType === "UNIQUE_ITEM"
        ? (ids.get(row.recordId) ?? row.recordId)
        : row.recordId,
  }));
  const vehicles = port.vehicles.map((row) => ({
    ...row,
    id: allocate(row.localId),
    recordId:
      row.sourceType === "UNIQUE_VEHICLE"
        ? (ids.get(row.recordId) ?? row.recordId)
        : row.recordId,
  }));
  const bots = port.bots.map((row) => ({
    ...row,
    id: allocate(row.localId),
    recordId:
      row.sourceType === "UNIQUE"
        ? (ids.get(row.recordId) ?? row.recordId)
        : row.recordId,
  }));
  const draft: ImportedCharacter = {
    characterId,
    ownerUserId,
    sheet: {
      ...port.character,
      generalInformation: {
        ...port.character.generalInformation,
        avatarKey: storedKey(
          port.character.generalInformation.avatarKey,
          imageKeys
        ),
      },
    },
    activeVehicleCharacterId:
      port.activeVehicleLocalId == null
        ? null
        : (ids.get(port.activeVehicleLocalId) ?? null),
    wallet: port.wallet,
    paths: port.paths.map((path) => ({
      pathId: path.pathId,
      rank: path.rank,
      favouriteWeaponSourceType: path.favouriteWeapon?.sourceType ?? null,
      favouriteWeaponItemId:
        path.favouriteWeapon == null
          ? null
          : path.favouriteWeapon.sourceType === "UNIQUE_ITEM"
            ? (ids.get(path.favouriteWeapon.recordId) ?? null)
            : path.favouriteWeapon.recordId,
    })),
    features: port.features,
    inventory: inventory.map((row) => ({
      id: row.id,
      sourceType: row.sourceType,
      recordId: row.recordId,
      currentUses: row.currentUses,
      isEquipped: row.isEquipped,
      equipSlots: row.equipSlots,
      botEquipSlots: row.botEquipSlots,
      customName: row.customName,
      status: row.status,
      itemLocation: rewriteLocation(row.itemLocation, ids),
    })),
    vehicles: vehicles.map((row) => ({
      id: row.id,
      sourceType: row.sourceType,
      recordId: row.recordId,
      customName: row.customName,
      currentHp: row.currentHp,
      maxHpBonus: row.maxHpBonus,
      isBeyondRepair: row.isBeyondRepair,
      parkedAt: row.parkedAt,
      notes: row.notes,
    })),
    bots: bots.map((row) => ({
      id: row.id,
      sourceType: row.sourceType,
      recordId: row.recordId,
      customName: row.customName,
      currentHp: row.currentHp,
      maxHpBonus: row.maxHpBonus,
      notes: row.notes,
      processingPowerUpgrade: row.processingPowerUpgrade,
      physicalPowerUpgrade: row.physicalPowerUpgrade,
      finesseCapacityUpgrade: row.finesseCapacityUpgrade,
      gridProtectionUpgrade: row.gridProtectionUpgrade,
      batteryUpgrade: row.batteryUpgrade,
      batteryUsed: row.batteryUsed,
      isBeyondRepair: row.isBeyondRepair,
      reactionsRemaining: row.reactionsRemaining,
    })),
    mounts: port.mounts.flatMap((mount) => {
      const vehicleCharacterId = ids.get(mount.vehicleLocalId);
      const itemCharacterId = ids.get(mount.itemLocalId);
      if (!vehicleCharacterId || !itemCharacterId) return [];
      return [
        { vehicleCharacterId, itemCharacterId, mountSlot: mount.mountSlot },
      ];
    }),
    installs: port.installs.flatMap((install) => {
      const botCharacterId = ids.get(install.botLocalId);
      const itemCharacterId = ids.get(install.itemLocalId);
      if (!botCharacterId || !itemCharacterId) return [];
      return [{ botCharacterId, itemCharacterId }];
    }),
    uniqueItems: uniqueItems.map(({ localId: _localId, ...item }) => item),
    uniqueVehicles: uniqueVehicles.map(
      ({ localId: _localId, ...vehicle }) => vehicle
    ),
    uniqueBots: uniqueBots.map(({ localId: _localId, ...bot }) => bot),
  };
  try {
    await gateway.insertImportedCharacter(draft);
  } catch (error) {
    await discardStoredImages(gateway, [...imageKeys.values()]);
    throw error;
  }
  return { characterId: draft.characterId };
}
