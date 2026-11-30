import type {
  CharacterPortGateway,
  CharacterPortSheet,
  CharacterPortSource,
  ImportedCharacter,
  OfficialIdRefs,
  PortImageKind,
  SourceBotHolding,
  SourceCustomBot,
  SourceCustomItem,
  SourceCustomVehicle,
  SourceItemHolding,
  SourceUniqueBot,
  SourceUniqueItem,
  SourceUniqueVehicle,
  SourceVehicleHolding,
} from "@/app/lib/characterPort";
import { CharacterPortError } from "@/app/lib/characterPort";
import { prisma } from "@/app/lib/prisma/client";
import { getR2Config, getR2ConfigForKey } from "@/app/lib/r2";
import {
  buildUploadKey,
  imageContentTypeFromFileName,
} from "@/app/lib/r2UploadKeys";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import type { Prisma } from "@prisma/client";

function extensionForMediaType(mediaType: string): string {
  if (mediaType.includes("jpeg")) return "jpg";
  if (mediaType.includes("gif")) return "gif";
  if (mediaType.includes("webp")) return "webp";
  return "png";
}

function favouriteSource(
  sourceType: string | null,
  itemId: string | null
): "GLOBAL_ITEM" | "UNIQUE_ITEM" | "CUSTOM_ITEM" | null {
  if (itemId == null) return null;
  if (sourceType === "CUSTOM_ITEM") return "CUSTOM_ITEM";
  if (sourceType === "UNIQUE_ITEM" || sourceType === "STANDALONE") {
    return "UNIQUE_ITEM";
  }
  return "GLOBAL_ITEM";
}

function sheetFrom(character: {
  generalInformation: CharacterPortSheet["generalInformation"];
  combatInformation: CharacterPortSheet["combatInformation"];
  health: CharacterPortSheet["health"];
  innateAttributes: CharacterPortSheet["innateAttributes"];
  learnedSkills: CharacterPortSheet["learnedSkills"];
  notes: string[];
}): CharacterPortSheet {
  return {
    generalInformation: {
      ...character.generalInformation,
      avatarKey: character.generalInformation.avatarKey ?? null,
      backstory: character.generalInformation.backstory ?? null,
      summary: character.generalInformation.summary ?? null,
      specialAbility: character.generalInformation.specialAbility ?? null,
    },
    combatInformation: character.combatInformation,
    health: {
      ...character.health,
      madnessSaves: character.health.madnessSaves ?? null,
    },
    innateAttributes: character.innateAttributes,
    learnedSkills: character.learnedSkills,
    notes: character.notes ?? [],
  };
}

async function loadCharacter(
  characterId: string
): Promise<CharacterPortSource | null> {
  const character = await prisma.character.findUnique({
    where: { id: characterId },
    include: {
      wallet: true,
      inventory: true,
      vehicles: { include: { mountedItems: true } },
      bots: { include: { installedItems: true } },
      paths: true,
      features: true,
    },
  });
  if (!character) return null;

  const uniqueItemIds = new Set<string>();
  const customItemIds = new Set<string>();
  const uniqueVehicleIds = new Set<string>();
  const customVehicleIds = new Set<string>();
  const uniqueBotIds = new Set<string>();
  const customBotIds = new Set<string>();

  for (const row of character.inventory) {
    if (row.sourceType === "CUSTOM_ITEM") customItemIds.add(row.itemId);
    if (row.sourceType === "UNIQUE_ITEM" || row.sourceType === "STANDALONE") {
      uniqueItemIds.add(row.itemId);
    }
  }
  for (const row of character.vehicles) {
    if (row.sourceType === "CUSTOM_VEHICLE")
      customVehicleIds.add(row.vehicleId);
    if (
      row.sourceType === "UNIQUE_VEHICLE" ||
      row.sourceType === "STANDALONE"
    ) {
      uniqueVehicleIds.add(row.vehicleId);
    }
  }
  for (const row of character.bots) {
    if (row.sourceType === "CUSTOM") customBotIds.add(row.botId);
    if (row.sourceType === "UNIQUE") uniqueBotIds.add(row.botId);
  }
  for (const path of character.paths) {
    const source = favouriteSource(
      path.favouriteWeaponSourceType,
      path.favouriteWeaponItemId
    );
    if (source === "CUSTOM_ITEM" && path.favouriteWeaponItemId) {
      customItemIds.add(path.favouriteWeaponItemId);
    }
    if (source === "UNIQUE_ITEM" && path.favouriteWeaponItemId) {
      uniqueItemIds.add(path.favouriteWeaponItemId);
    }
  }

  const [uniqueItems, uniqueVehicles, uniqueBots] = await Promise.all([
    uniqueItemIds.size === 0
      ? []
      : prisma.uniqueItem.findMany({
          where: { id: { in: [...uniqueItemIds] } },
        }),
    uniqueVehicleIds.size === 0
      ? []
      : prisma.uniqueVehicle.findMany({
          where: { id: { in: [...uniqueVehicleIds] } },
        }),
    uniqueBotIds.size === 0
      ? []
      : prisma.uniqueBot.findMany({ where: { id: { in: [...uniqueBotIds] } } }),
  ]);

  for (const row of uniqueItems) {
    if (row.sourceType === "CUSTOM_ITEM" && row.itemId)
      customItemIds.add(row.itemId);
  }
  for (const row of uniqueVehicles) {
    if (row.sourceType === "CUSTOM_VEHICLE" && row.vehicleId) {
      customVehicleIds.add(row.vehicleId);
    }
  }
  for (const row of uniqueBots) {
    if (row.sourceType === "CUSTOM" && row.botId) customBotIds.add(row.botId);
  }

  const [customItems, customVehicles, customBots] = await Promise.all([
    customItemIds.size === 0
      ? []
      : prisma.customItem.findMany({
          where: { id: { in: [...customItemIds] } },
        }),
    customVehicleIds.size === 0
      ? []
      : prisma.customVehicle.findMany({
          where: { id: { in: [...customVehicleIds] } },
        }),
    customBotIds.size === 0
      ? []
      : prisma.customBot.findMany({ where: { id: { in: [...customBotIds] } } }),
  ]);

  return {
    sheet: sheetFrom(character),
    activeVehicleCharacterId: character.activeVehicleCharacterId,
    wallet: character.wallet.map((holding) => ({
      currencyId: holding.currencyId,
      quantity: holding.quantity,
    })),
    paths: character.paths.map((path) => ({
      pathId: path.pathId,
      rank: path.rank,
      favouriteWeaponSourceType: favouriteSource(
        path.favouriteWeaponSourceType,
        path.favouriteWeaponItemId
      ),
      favouriteWeaponItemId: path.favouriteWeaponItemId,
    })),
    features: character.features.map((feature) => ({
      featureId: feature.featureId,
      grade: feature.grade,
    })),
    inventory: character.inventory.map(
      (row): SourceItemHolding => ({
        id: row.id,
        sourceType: row.sourceType,
        itemId: row.itemId,
        quantity: row.quantity,
        currentUses: row.currentUses,
        isEquipped: row.isEquipped,
        equipSlots: row.equipSlots,
        botEquipSlots: row.botEquipSlots,
        customName: row.customName,
        status: row.status,
        itemLocation: row.itemLocation,
        stashGameId: row.stashGameId,
      })
    ),
    vehicles: character.vehicles.map(
      (row): SourceVehicleHolding => ({
        id: row.id,
        sourceType: row.sourceType,
        vehicleId: row.vehicleId,
        customName: row.customName,
        currentHp: row.currentHp,
        maxHpBonus: row.maxHpBonus,
        isBeyondRepair: row.isBeyondRepair,
        parkedAt: row.parkedAt,
        notes: row.notes,
        passengerCharacterIds: row.passengerCharacterIds,
      })
    ),
    bots: character.bots.map(
      (row): SourceBotHolding => ({
        id: row.id,
        sourceType: row.sourceType,
        botId: row.botId,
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
      })
    ),
    mounts: character.vehicles.flatMap((vehicle) =>
      vehicle.mountedItems.map((mount) => ({
        vehicleCharacterId: mount.vehicleCharacterId,
        itemCharacterId: mount.itemCharacterId,
        mountSlot: mount.mountSlot,
      }))
    ),
    installs: character.bots.flatMap((bot) =>
      bot.installedItems.map((install) => ({
        botCharacterId: install.botCharacterId,
        itemCharacterId: install.itemCharacterId,
      }))
    ),
    uniqueItems: uniqueItems as SourceUniqueItem[],
    uniqueVehicles: uniqueVehicles as SourceUniqueVehicle[],
    uniqueBots: uniqueBots as SourceUniqueBot[],
    customItems: customItems as SourceCustomItem[],
    customVehicles: customVehicles as SourceCustomVehicle[],
    customBots: customBots as SourceCustomBot[],
  };
}

async function missingOfficialIds(refs: OfficialIdRefs): Promise<string[]> {
  const [items, vehicles, bots, paths, features, currencies] =
    await Promise.all([
      refs.itemIds.length === 0
        ? []
        : prisma.item.findMany({
            where: { id: { in: refs.itemIds } },
            select: { id: true },
          }),
      refs.vehicleIds.length === 0
        ? []
        : prisma.vehicle.findMany({
            where: { id: { in: refs.vehicleIds } },
            select: { id: true },
          }),
      refs.botIds.length === 0
        ? []
        : prisma.bot.findMany({
            where: { id: { in: refs.botIds } },
            select: { id: true },
          }),
      refs.pathIds.length === 0
        ? []
        : prisma.path.findMany({
            where: { id: { in: refs.pathIds } },
            select: { id: true },
          }),
      refs.featureIds.length === 0
        ? []
        : prisma.feature.findMany({
            where: { id: { in: refs.featureIds } },
            select: { id: true },
          }),
      refs.currencyIds.length === 0
        ? []
        : prisma.currency.findMany({
            where: { id: { in: refs.currencyIds } },
            select: { id: true },
          }),
    ]);
  const present = new Set([
    ...items.map((row) => row.id),
    ...vehicles.map((row) => row.id),
    ...bots.map((row) => row.id),
    ...paths.map((row) => row.id),
    ...features.map((row) => row.id),
    ...currencies.map((row) => row.id),
  ]);
  return [
    ...refs.itemIds,
    ...refs.vehicleIds,
    ...refs.botIds,
    ...refs.pathIds,
    ...refs.featureIds,
    ...refs.currencyIds,
  ].filter((id) => !present.has(id));
}

async function readImage(key: string) {
  const config = getR2ConfigForKey(key);
  if (!config) {
    throw new CharacterPortError("Image storage is not configured");
  }
  try {
    const source = await config.s3Client.send(
      new GetObjectCommand({ Bucket: config.bucketName, Key: key })
    );
    const bytes = await source.Body?.transformToByteArray();
    if (!bytes || bytes.byteLength === 0) return null;
    return {
      mediaType: source.ContentType ?? imageContentTypeFromFileName(key),
      bytes,
    };
  } catch {
    return null;
  }
}

async function writeImage(input: {
  kind: PortImageKind;
  mediaType: string;
  bytes: Uint8Array;
}): Promise<string> {
  const config = getR2Config();
  if (!config) {
    throw new CharacterPortError("Image storage is not configured");
  }
  const key = buildUploadKey(
    input.kind,
    `port.${extensionForMediaType(input.mediaType)}`
  );
  await config.s3Client.send(
    new PutObjectCommand({
      Bucket: config.bucketName,
      Key: key,
      Body: Buffer.from(input.bytes),
      ContentType: input.mediaType,
    })
  );
  return key;
}

function uniqueItemData(
  item: ImportedCharacter["uniqueItems"][number]
): Prisma.UniqueItemUncheckedCreateInput {
  return {
    id: item.id,
    ownerUserId: item.ownerUserId,
    gameId: null,
    sourceType: item.sourceType,
    itemId: item.itemId,
    itemType: item.itemType,
    nameOverride: item.nameOverride,
    imageKeyOverride: item.imageKeyOverride,
    weightOverride: item.weightOverride,
    descriptionOverride: item.descriptionOverride,
    notesOverride: item.notesOverride,
    usageOverride: item.usageOverride,
    attackRollOverride:
      item.attackRollOverride as Prisma.UniqueItemUncheckedCreateInput["attackRollOverride"],
    damageOverride:
      item.damageOverride === null
        ? undefined
        : (item.damageOverride as Prisma.UniqueItemUncheckedCreateInput["damageOverride"]),
    confCostOverride: item.confCostOverride ?? null,
    costInfoOverride: item.costInfoOverride,
    specialTag: item.specialTag,
    equippableOverride: item.equippableOverride,
    equipSlotTypesOverride: item.equipSlotTypesOverride ?? undefined,
    equipSlotCostOverride: item.equipSlotCostOverride ?? null,
    vehicleMountableOverride: item.vehicleMountableOverride,
    botInstallableOverride: item.botInstallableOverride,
    botActionsOverride: item.botActionsOverride ?? undefined,
    maxUsesOverride: item.maxUsesOverride ?? null,
    modifiesAttributeOverride:
      item.modifiesAttributeOverride as Prisma.UniqueItemUncheckedCreateInput["modifiesAttributeOverride"],
    attributeModOverride: item.attributeModOverride ?? null,
    modifiesSkillOverride:
      item.modifiesSkillOverride as Prisma.UniqueItemUncheckedCreateInput["modifiesSkillOverride"],
    skillModOverride: item.skillModOverride ?? null,
    isSpeedAlteredOverride: item.isSpeedAlteredOverride,
    attackMeleeBonusOverride: item.attackMeleeBonusOverride ?? null,
    attackRangeBonusOverride: item.attackRangeBonusOverride ?? null,
    attackThrowBonusOverride: item.attackThrowBonusOverride ?? null,
    defenceMeleeBonusOverride: item.defenceMeleeBonusOverride ?? null,
    defenceRangeBonusOverride: item.defenceRangeBonusOverride ?? null,
    gridAttackBonusOverride: item.gridAttackBonusOverride ?? null,
    gridDefenceBonusOverride: item.gridDefenceBonusOverride ?? null,
    effectiveRangeOverride: item.effectiveRangeOverride ?? null,
    maxRangeOverride: item.maxRangeOverride ?? null,
  };
}

function uniqueVehicleData(
  vehicle: ImportedCharacter["uniqueVehicles"][number]
): Prisma.UniqueVehicleUncheckedCreateInput {
  return {
    id: vehicle.id,
    ownerUserId: vehicle.ownerUserId,
    gameId: null,
    sourceType: vehicle.sourceType,
    vehicleId: vehicle.vehicleId,
    nameOverride: vehicle.nameOverride,
    brandOverride: vehicle.brandOverride,
    yearOverride: vehicle.yearOverride ?? null,
    imageKeyOverride: vehicle.imageKeyOverride,
    confCostOverride: vehicle.confCostOverride ?? null,
    costInfoOverride: vehicle.costInfoOverride,
    descriptionOverride: vehicle.descriptionOverride,
    notesOverride: vehicle.notesOverride,
    maxHpOverride: vehicle.maxHpOverride ?? null,
    travelSpeedKmhOverride: vehicle.travelSpeedKmhOverride ?? null,
    combatSpeedMetresOverride: vehicle.combatSpeedMetresOverride ?? null,
    manoeuvrabilityOverride: vehicle.manoeuvrabilityOverride ?? null,
    accelerationOverride: vehicle.accelerationOverride ?? null,
    weightOverride: vehicle.weightOverride ?? null,
    heightMetresOverride: vehicle.heightMetresOverride ?? null,
    maxCargoWeightKgOverride: vehicle.maxCargoWeightKgOverride ?? null,
    maxMountedItemsOverride: vehicle.maxMountedItemsOverride ?? null,
    maxPassengersOverride: vehicle.maxPassengersOverride ?? null,
    locomotionModesOverride: vehicle.locomotionModesOverride ?? undefined,
    vehicleSizeCategoryOverride: vehicle.vehicleSizeCategoryOverride,
    specialTag: vehicle.specialTag,
  };
}

function uniqueBotData(
  bot: ImportedCharacter["uniqueBots"][number]
): Prisma.UniqueBotUncheckedCreateInput {
  return {
    id: bot.id,
    ownerUserId: bot.ownerUserId,
    gameId: null,
    sourceType: bot.sourceType,
    botId: bot.botId,
    nameOverride: bot.nameOverride,
    imageKeyOverride: bot.imageKeyOverride,
    descriptionOverride: bot.descriptionOverride,
    confCostOverride: bot.confCostOverride ?? null,
    usageOverride: bot.usageOverride,
    notesOverride: bot.notesOverride,
    maxHpOverride: bot.maxHpOverride ?? null,
    maxCargoWeightKgOverride: bot.maxCargoWeightKgOverride ?? null,
    maxInstalledItemsOverride: bot.maxInstalledItemsOverride ?? null,
    speedOverride: bot.speedOverride ?? null,
    maxCarryWeightOverride: bot.maxCarryWeightOverride ?? null,
    heightMetresOverride: bot.heightMetresOverride ?? null,
    weightOverride: bot.weightOverride ?? null,
    processingPowerOverride: bot.processingPowerOverride ?? null,
    processingPowerMaxPotentialOverride:
      bot.processingPowerMaxPotentialOverride ?? null,
    physicalPowerOverride: bot.physicalPowerOverride ?? null,
    physicalPowerMaxPotentialOverride:
      bot.physicalPowerMaxPotentialOverride ?? null,
    finesseCapacityOverride: bot.finesseCapacityOverride ?? null,
    finesseCapacityMaxPotentialOverride:
      bot.finesseCapacityMaxPotentialOverride ?? null,
    gridProtectionOverride: bot.gridProtectionOverride ?? null,
    gridProtectionMaxPotentialOverride:
      bot.gridProtectionMaxPotentialOverride ?? null,
    batteryCapacityOverride: bot.batteryCapacityOverride ?? null,
    batteryMaxPotentialOverride: bot.batteryMaxPotentialOverride ?? null,
    attackMeleeOverride: bot.attackMeleeOverride ?? null,
    attackRangeOverride: bot.attackRangeOverride ?? null,
    defenceMeleeOverride: bot.defenceMeleeOverride ?? null,
    defenceRangeOverride: bot.defenceRangeOverride ?? null,
    defenceGridOverride: bot.defenceGridOverride ?? null,
    numberOfReactionsOverride: bot.numberOfReactionsOverride ?? null,
    actionsOverride: bot.actionsOverride ?? undefined,
    additionalActionsOverride: bot.additionalActionsOverride ?? undefined,
  };
}

async function insertImportedCharacter(
  draft: ImportedCharacter
): Promise<void> {
  const characterId = draft.characterId;
  await prisma.$transaction(async (tx) => {
    for (const item of draft.uniqueItems) {
      await tx.uniqueItem.create({ data: uniqueItemData(item) });
    }
    for (const vehicle of draft.uniqueVehicles) {
      await tx.uniqueVehicle.create({ data: uniqueVehicleData(vehicle) });
    }
    for (const bot of draft.uniqueBots) {
      await tx.uniqueBot.create({ data: uniqueBotData(bot) });
    }
    await tx.character.create({
      data: {
        id: characterId,
        generalInformation: draft.sheet.generalInformation,
        combatInformation: draft.sheet.combatInformation,
        health: draft.sheet.health,
        innateAttributes: draft.sheet.innateAttributes,
        learnedSkills: draft.sheet.learnedSkills,
        notes: draft.sheet.notes,
        activeVehicleCharacterId: draft.activeVehicleCharacterId,
      },
    });
    await tx.characterUser.create({
      data: { characterId, userId: draft.ownerUserId },
    });
    for (const path of draft.paths) {
      await tx.pathCharacter.create({
        data: {
          characterId,
          pathId: path.pathId,
          rank: path.rank,
          favouriteWeaponSourceType: path.favouriteWeaponSourceType,
          favouriteWeaponItemId: path.favouriteWeaponItemId,
        },
      });
    }
    for (const feature of draft.features) {
      await tx.featureCharacter.create({
        data: {
          characterId,
          featureId: feature.featureId,
          grade: feature.grade,
        },
      });
    }
    for (const holding of draft.wallet) {
      await tx.characterCurrency.create({
        data: {
          characterId,
          currencyId: holding.currencyId,
          quantity: holding.quantity,
        },
      });
    }
    for (const vehicle of draft.vehicles) {
      await tx.vehicleCharacter.create({
        data: {
          id: vehicle.id,
          characterId,
          sourceType: vehicle.sourceType,
          vehicleId: vehicle.recordId,
          customName: vehicle.customName,
          currentHp: vehicle.currentHp,
          maxHpBonus: vehicle.maxHpBonus,
          isBeyondRepair: vehicle.isBeyondRepair,
          parkedAt: vehicle.parkedAt,
          notes: vehicle.notes,
          passengerCharacterIds: [],
        },
      });
    }
    for (const bot of draft.bots) {
      await tx.botCharacter.create({
        data: {
          id: bot.id,
          characterId,
          sourceType: bot.sourceType,
          botId: bot.recordId,
          customName: bot.customName,
          currentHp: bot.currentHp,
          maxHpBonus: bot.maxHpBonus,
          notes: bot.notes,
          processingPowerUpgrade: bot.processingPowerUpgrade,
          physicalPowerUpgrade: bot.physicalPowerUpgrade,
          finesseCapacityUpgrade: bot.finesseCapacityUpgrade,
          gridProtectionUpgrade: bot.gridProtectionUpgrade,
          batteryUpgrade: bot.batteryUpgrade,
          batteryUsed: bot.batteryUsed,
          isBeyondRepair: bot.isBeyondRepair,
          reactionsRemaining: bot.reactionsRemaining,
        },
      });
    }
    for (const item of draft.inventory) {
      await tx.itemCharacter.create({
        data: {
          id: item.id,
          characterId,
          sourceType: item.sourceType,
          itemId: item.recordId,
          quantity: item.quantity,
          currentUses: item.currentUses,
          isEquipped: item.isEquipped,
          equipSlots: item.equipSlots,
          botEquipSlots: item.botEquipSlots,
          customName: item.customName,
          status: item.status,
          itemLocation: item.itemLocation,
          stashGameId: null,
        },
      });
    }
    for (const mount of draft.mounts) {
      await tx.vehicleMountedItem.create({
        data: {
          vehicleCharacterId: mount.vehicleCharacterId,
          itemCharacterId: mount.itemCharacterId,
          mountSlot: mount.mountSlot,
        },
      });
    }
    for (const install of draft.installs) {
      await tx.botInstalledItem.create({
        data: {
          botCharacterId: install.botCharacterId,
          itemCharacterId: install.itemCharacterId,
        },
      });
    }
  });
}

export function prismaCharacterPortGateway(): CharacterPortGateway {
  return {
    loadCharacter,
    missingOfficialIds,
    readImage,
    writeImage,
    insertImportedCharacter,
  };
}
