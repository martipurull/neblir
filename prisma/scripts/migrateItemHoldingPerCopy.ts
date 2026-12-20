/**
 * Expands every item holding with quantity above 1 into one holding per copy.
 *
 * Dry run by default. Requires --expect-db=<name> matching MONGODB_URI.
 * See docs/migrations/item-holding-per-copy.md.
 *
 *   npm run prisma:migrate:item-holding-per-copy -- --expect-db=<name>
 */

import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { MongoClient, ObjectId, type Db } from "mongodb";
import {
  parseBotItemLocation,
  parseVehicleMountedItemLocation,
} from "@/app/lib/constants/inventory";
import { getEquippedInstanceCount } from "@/app/lib/equipUtils";
import {
  expandItemHoldingStack,
  type ItemHoldingCopy,
  type ItemHoldingSlotTypes,
  type StoredItemHoldingStack,
} from "@/app/lib/itemHolding";

export type ResolvedHoldingItem = ItemHoldingSlotTypes & {
  maxUses?: number | null;
};

export type MigrationHolding = StoredItemHoldingStack;

export type PlannedStackExpansion = {
  holding: MigrationHolding;
  copies: ItemHoldingCopy[];
  itemResolved: boolean;
  maxUses: number | null;
  equipSlotTypes: string[] | null;
};

export type CharacterItemCount = {
  characterId: string;
  sourceType: string;
  itemId: string;
  quantityBefore: number;
  copiesAfter: number;
};

export type ChargeSplitReport = {
  holdingId: string;
  pool: number;
  maxUses: number | null;
  perCopy: number[];
};

export type SlotAssignmentReport = {
  holdingId: string;
  slotsBefore: string[];
  botSlotsBefore: string[];
  slotsPerCopy: string[][];
  botSlotsPerCopy: string[][];
  leftoverSlots: string[];
  leftoverBotSlots: string[];
};

export type OverCapReport = {
  kind: "vehicle" | "bot";
  holdingId: string;
  count: number;
  cap: number;
};

export type ItemHoldingMigrationReport = {
  dryRun: boolean;
  pruneOld: boolean;
  holdingsScanned: number;
  stacksToExpand: number;
  copiesToCreate: number;
  totalCopiesAfter: number;
  perCharacterItem: CharacterItemCount[];
  chargeSplits: ChargeSplitReport[];
  slotAssignments: SlotAssignmentReport[];
  overCap: OverCapReport[];
  unresolvedItems: { holdingId: string; sourceType: string; itemId: string }[];
  documentsInserted?: number;
  documentsUpdated?: number;
  quantityFieldsRemoved?: number;
  holdingsWithQuantityOne?: number;
  invariant?: {
    ok: boolean;
    mismatches: CharacterItemCount[];
    remainingStacks: number;
  };
};

export type ExpansionPlan = {
  holdingsScanned: number;
  stacks: PlannedStackExpansion[];
};

type CliArgs = {
  expectDb: string | undefined;
  reportPath: string | undefined;
  apply: boolean;
  pruneOld: boolean;
};

type ItemCharacterDocument = {
  _id: ObjectId;
  characterId: ObjectId;
  sourceType: string;
  itemId: ObjectId;
  quantity?: number;
  currentUses?: number;
  isEquipped?: boolean;
  equipSlots?: string[];
  botEquipSlots?: string[];
  customName?: string | null;
  status?: string;
  itemLocation?: string | null;
  stashGameId?: ObjectId | null;
};

export function databaseNameFromMongoUri(mongoUri: string): string {
  let parsed: URL;
  try {
    parsed = new URL(mongoUri);
  } catch {
    throw new Error("MONGODB_URI is not a valid URI");
  }
  const name = decodeURIComponent(parsed.pathname.replace(/^\//, "")).split(
    "/"
  )[0];
  if (!name) {
    throw new Error("MONGODB_URI has no database name");
  }
  return name;
}

export function assertExpectedDatabase(args: {
  mongoUri: string;
  expectDb: string | undefined;
}): string {
  if (args.expectDb == null || args.expectDb.trim() === "") {
    throw new Error("--expect-db=<name> is required");
  }
  const actual = databaseNameFromMongoUri(args.mongoUri);
  if (actual !== args.expectDb) {
    throw new Error(
      `--expect-db=${args.expectDb} does not match the database named in MONGODB_URI (${actual})`
    );
  }
  return actual;
}

export function parseMigrateItemHoldingPerCopyArgs(argv: string[]): CliArgs {
  let expectDb: string | undefined;
  let reportPath: string | undefined;
  let apply = false;
  let pruneOld = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg == null) continue;
    if (arg.startsWith("--expect-db=")) {
      expectDb = arg.slice("--expect-db=".length);
      continue;
    }
    if (arg === "--expect-db") {
      expectDb = argv[index + 1];
      index += 1;
      continue;
    }
    if (arg.startsWith("--report=")) {
      reportPath = arg.slice("--report=".length);
      continue;
    }
    if (arg === "--report") {
      reportPath = argv[index + 1];
      index += 1;
      continue;
    }
    if (arg === "--apply") {
      apply = true;
      continue;
    }
    if (arg === "--prune-old") {
      pruneOld = true;
    }
  }

  return { expectDb, reportPath, apply, pruneOld };
}

function holdingQuantity(holding: { quantity?: number | null }): number {
  return holding.quantity ?? 1;
}

function leftoverSlots(
  slotsPerCopy: string[][],
  slotTypes: string[] | null | undefined
): string[] {
  const leftovers: string[] = [];
  for (const slots of slotsPerCopy) {
    if (slots.length === 0) continue;
    if (getEquippedInstanceCount(slots, slotTypes ?? []) === 0) {
      leftovers.push(...slots);
    }
  }
  return leftovers;
}

export function planItemHoldingExpansions(args: {
  holdings: MigrationHolding[];
  resolveItem: (
    sourceType: string,
    itemId: string
  ) => ResolvedHoldingItem | null;
}): ExpansionPlan {
  const stacks: PlannedStackExpansion[] = [];
  for (const holding of args.holdings) {
    if (holdingQuantity(holding) <= 1) continue;
    const item = args.resolveItem(holding.sourceType, holding.itemId);
    const copies = expandItemHoldingStack(holding, item);
    stacks.push({
      holding,
      copies,
      itemResolved: item != null,
      maxUses: item?.maxUses ?? null,
      equipSlotTypes: item?.equipSlotTypes ?? null,
    });
  }
  return { holdingsScanned: args.holdings.length, stacks };
}

function characterItemKey(
  characterId: string,
  sourceType: string,
  itemId: string
): string {
  return `${characterId}:${sourceType}:${itemId}`;
}

export function characterItemCounts(
  holdings: MigrationHolding[],
  stacks: PlannedStackExpansion[]
): CharacterItemCount[] {
  const copiesByHoldingId = new Map(
    stacks.map((stack) => [stack.holding.id, stack.copies.length] as const)
  );
  const counts = new Map<string, CharacterItemCount>();
  for (const holding of holdings) {
    const key = characterItemKey(
      holding.characterId,
      holding.sourceType,
      holding.itemId
    );
    const current = counts.get(key) ?? {
      characterId: holding.characterId,
      sourceType: holding.sourceType,
      itemId: holding.itemId,
      quantityBefore: 0,
      copiesAfter: 0,
    };
    current.quantityBefore += holdingQuantity(holding);
    current.copiesAfter += copiesByHoldingId.get(holding.id) ?? 1;
    counts.set(key, current);
  }
  return [...counts.values()];
}

function copiesAfterExpansion(
  holdings: MigrationHolding[],
  stacks: PlannedStackExpansion[]
): MigrationHolding[] {
  const expandedById = new Map(
    stacks.map((stack) => [stack.holding.id, stack.copies] as const)
  );
  const copies: MigrationHolding[] = [];
  for (const holding of holdings) {
    const expanded = expandedById.get(holding.id);
    if (!expanded) {
      copies.push({ ...holding, quantity: 1 });
      continue;
    }
    for (const copy of expanded) {
      copies.push({
        id: copy.id ?? `${holding.id}:copy`,
        characterId: copy.characterId,
        sourceType: copy.sourceType,
        itemId: copy.itemId,
        quantity: 1,
        currentUses: copy.currentUses,
        equipSlots: copy.equipSlots,
        botEquipSlots: copy.botEquipSlots,
        customName: copy.customName,
        status: copy.status,
        itemLocation: copy.itemLocation,
        stashGameId: copy.stashGameId,
      });
    }
  }
  return copies;
}

export function buildExpansionReport(args: {
  holdings: MigrationHolding[];
  plan: ExpansionPlan;
  overCap: OverCapReport[];
  dryRun: boolean;
}): ItemHoldingMigrationReport {
  const copiesToCreate = args.plan.stacks.reduce(
    (sum, stack) => sum + Math.max(0, stack.copies.length - 1),
    0
  );
  const totalCopiesAfter = args.holdings.reduce(
    (sum, holding) => sum + holdingQuantity(holding),
    0
  );

  return {
    dryRun: args.dryRun,
    pruneOld: false,
    holdingsScanned: args.plan.holdingsScanned,
    stacksToExpand: args.plan.stacks.length,
    copiesToCreate,
    totalCopiesAfter,
    perCharacterItem: characterItemCounts(args.holdings, args.plan.stacks),
    chargeSplits: args.plan.stacks.map((stack) => ({
      holdingId: stack.holding.id,
      pool: stack.holding.currentUses ?? 0,
      maxUses: stack.maxUses,
      perCopy: stack.copies.map((copy) => copy.currentUses),
    })),
    slotAssignments: args.plan.stacks.map((stack) => {
      const slotsPerCopy = stack.copies.map((copy) => copy.equipSlots);
      const botSlotsPerCopy = stack.copies.map((copy) => copy.botEquipSlots);
      return {
        holdingId: stack.holding.id,
        slotsBefore: stack.holding.equipSlots ?? [],
        botSlotsBefore: stack.holding.botEquipSlots ?? [],
        slotsPerCopy,
        botSlotsPerCopy,
        leftoverSlots: leftoverSlots(slotsPerCopy, stack.equipSlotTypes),
        leftoverBotSlots: leftoverSlots(
          botSlotsPerCopy,
          stack.equipSlotTypes?.filter(
            (type) => type === "HAND" || type === "BODY"
          ) ?? (stack.itemResolved ? [] : null)
        ),
      };
    }),
    overCap: args.overCap,
    unresolvedItems: args.plan.stacks
      .filter((stack) => !stack.itemResolved)
      .map((stack) => ({
        holdingId: stack.holding.id,
        sourceType: stack.holding.sourceType,
        itemId: stack.holding.itemId,
      })),
  };
}

function idString(value: ObjectId | string | null | undefined): string | null {
  if (value == null) return null;
  return String(value);
}

function toMigrationHolding(doc: ItemCharacterDocument): MigrationHolding {
  return {
    id: String(doc._id),
    characterId: String(doc.characterId),
    sourceType: doc.sourceType,
    itemId: String(doc.itemId),
    quantity: holdingQuantity(doc),
    currentUses: doc.currentUses ?? 0,
    equipSlots: doc.equipSlots ?? [],
    botEquipSlots: doc.botEquipSlots ?? [],
    customName: doc.customName ?? null,
    status: doc.status ?? "FUNCTIONAL",
    itemLocation: doc.itemLocation ?? null,
    stashGameId: idString(doc.stashGameId),
  };
}

type CatalogueItemDocument = {
  _id: ObjectId;
  equipSlotTypes?: string[];
  maxUses?: number | null;
};

type UniqueItemDocument = {
  _id: ObjectId;
  sourceType?: string;
  itemId?: ObjectId | null;
  equipSlotTypesOverride?: unknown;
  maxUsesOverride?: number | null;
};

function slotTypesFromResolved(item: {
  equipSlotTypes?: unknown;
  maxUses?: unknown;
}): ResolvedHoldingItem {
  return {
    equipSlotTypes: Array.isArray(item.equipSlotTypes)
      ? (item.equipSlotTypes as string[])
      : [],
    maxUses: typeof item.maxUses === "number" ? item.maxUses : null,
  };
}

function uniqueSlotTypes(
  uniqueItem: UniqueItemDocument,
  template: CatalogueItemDocument | undefined
): ResolvedHoldingItem {
  const overrideSlots = uniqueItem.equipSlotTypesOverride;
  const equipSlotTypes = Array.isArray(overrideSlots)
    ? (overrideSlots as string[])
    : (template?.equipSlotTypes ?? []);
  const maxUses =
    uniqueItem.maxUsesOverride != null
      ? uniqueItem.maxUsesOverride
      : (template?.maxUses ?? null);
  return { equipSlotTypes, maxUses };
}

async function loadItemResolver(db: Db) {
  const [official, custom, unique] = await Promise.all([
    db.collection<CatalogueItemDocument>("Item").find({}).toArray(),
    db.collection<CatalogueItemDocument>("CustomItem").find({}).toArray(),
    db.collection<UniqueItemDocument>("UniqueItem").find({}).toArray(),
  ]);
  const officialById = new Map(
    official.map((row) => [String(row._id), row] as const)
  );
  const customById = new Map(
    custom.map((row) => [String(row._id), row] as const)
  );
  const uniqueById = new Map(
    unique.map((row) => [String(row._id), row] as const)
  );

  return (sourceType: string, itemId: string): ResolvedHoldingItem | null => {
    if (sourceType === "GLOBAL_ITEM") {
      const row = officialById.get(itemId);
      return row ? slotTypesFromResolved(row) : null;
    }
    if (sourceType === "CUSTOM_ITEM") {
      const row = customById.get(itemId);
      return row ? slotTypesFromResolved(row) : null;
    }
    if (sourceType === "UNIQUE_ITEM") {
      const uniqueItem = uniqueById.get(itemId);
      if (!uniqueItem) return null;
      if (uniqueItem.sourceType === "STANDALONE" || uniqueItem.itemId == null) {
        return uniqueSlotTypes(uniqueItem, undefined);
      }
      const template =
        uniqueItem.sourceType === "GLOBAL_ITEM"
          ? officialById.get(String(uniqueItem.itemId))
          : customById.get(String(uniqueItem.itemId));
      return uniqueSlotTypes(uniqueItem, template);
    }
    return null;
  };
}

function documentId(row: { id?: unknown; _id?: unknown }): string {
  if (row.id != null) return String(row.id);
  return String(row._id);
}

async function loadCapacities(db: Db): Promise<{
  vehicleCapByHoldingId: Map<string, number | null>;
  botCapByHoldingId: Map<string, number | null>;
}> {
  const [
    vehicles,
    customVehicles,
    uniqueVehicles,
    vehicleHoldings,
    bots,
    customBots,
    uniqueBots,
    botHoldings,
  ] = await Promise.all([
    db.collection("Vehicle").find({}).toArray(),
    db.collection("CustomVehicle").find({}).toArray(),
    db.collection("UniqueVehicle").find({}).toArray(),
    db.collection("VehicleCharacter").find({}).toArray(),
    db.collection("Bot").find({}).toArray(),
    db.collection("CustomBot").find({}).toArray(),
    db.collection("UniqueBot").find({}).toArray(),
    db.collection("BotCharacter").find({}).toArray(),
  ]);

  const vehicleById = new Map(
    vehicles.map((row) => [documentId(row), row] as const)
  );
  const customVehicleById = new Map(
    customVehicles.map((row) => [documentId(row), row] as const)
  );
  const uniqueVehicleById = new Map(
    uniqueVehicles.map((row) => [documentId(row), row] as const)
  );
  const botById = new Map(bots.map((row) => [documentId(row), row] as const));
  const customBotById = new Map(
    customBots.map((row) => [documentId(row), row] as const)
  );
  const uniqueBotById = new Map(
    uniqueBots.map((row) => [documentId(row), row] as const)
  );

  const vehicleCapByHoldingId = new Map<string, number | null>();
  for (const holding of vehicleHoldings) {
    const sourceType = String(holding.sourceType ?? "");
    const vehicleId = String(holding.vehicleId ?? "");
    let cap: number | null = null;
    if (sourceType === "GLOBAL_VEHICLE") {
      const row = vehicleById.get(vehicleId);
      cap =
        typeof row?.maxMountedItems === "number" ? row.maxMountedItems : null;
    } else if (sourceType === "CUSTOM_VEHICLE") {
      const row = customVehicleById.get(vehicleId);
      cap =
        typeof row?.maxMountedItems === "number" ? row.maxMountedItems : null;
    } else if (sourceType === "UNIQUE_VEHICLE" || sourceType === "STANDALONE") {
      const unique = uniqueVehicleById.get(vehicleId);
      if (unique) {
        if (typeof unique.maxMountedItemsOverride === "number") {
          cap = unique.maxMountedItemsOverride;
        } else if (unique.sourceType === "GLOBAL_VEHICLE" && unique.vehicleId) {
          const row = vehicleById.get(String(unique.vehicleId));
          cap =
            typeof row?.maxMountedItems === "number"
              ? row.maxMountedItems
              : null;
        } else if (unique.sourceType === "CUSTOM_VEHICLE" && unique.vehicleId) {
          const row = customVehicleById.get(String(unique.vehicleId));
          cap =
            typeof row?.maxMountedItems === "number"
              ? row.maxMountedItems
              : null;
        }
      }
    }
    vehicleCapByHoldingId.set(documentId(holding), cap);
  }

  const botCapByHoldingId = new Map<string, number | null>();
  for (const holding of botHoldings) {
    const sourceType = String(holding.sourceType ?? "OFFICIAL");
    const botId = String(holding.botId ?? "");
    let cap: number | null = null;
    if (sourceType === "CUSTOM") {
      const row = customBotById.get(botId);
      cap =
        typeof row?.maxInstalledItems === "number"
          ? row.maxInstalledItems
          : null;
    } else if (sourceType === "UNIQUE") {
      const unique = uniqueBotById.get(botId);
      if (unique) {
        if (typeof unique.maxInstalledItemsOverride === "number") {
          cap = unique.maxInstalledItemsOverride;
        } else if (unique.sourceType === "CUSTOM" && unique.botId) {
          const row = customBotById.get(String(unique.botId));
          cap =
            typeof row?.maxInstalledItems === "number"
              ? row.maxInstalledItems
              : null;
        } else if (unique.botId) {
          const row = botById.get(String(unique.botId));
          cap =
            typeof row?.maxInstalledItems === "number"
              ? row.maxInstalledItems
              : null;
        }
      }
    } else {
      const row = botById.get(botId);
      cap =
        typeof row?.maxInstalledItems === "number"
          ? row.maxInstalledItems
          : null;
    }
    botCapByHoldingId.set(documentId(holding), cap);
  }

  return { vehicleCapByHoldingId, botCapByHoldingId };
}

export function overCapAfterExpansion(args: {
  copies: MigrationHolding[];
  vehicleCapByHoldingId: Map<string, number | null>;
  botCapByHoldingId: Map<string, number | null>;
}): OverCapReport[] {
  const vehicleCounts = new Map<string, number>();
  const botCounts = new Map<string, number>();
  for (const copy of args.copies) {
    const vehicleId = parseVehicleMountedItemLocation(copy.itemLocation);
    if (vehicleId) {
      vehicleCounts.set(vehicleId, (vehicleCounts.get(vehicleId) ?? 0) + 1);
    }
    const botPlace = parseBotItemLocation(copy.itemLocation);
    if (botPlace?.place === "installed") {
      botCounts.set(
        botPlace.botCharacterId,
        (botCounts.get(botPlace.botCharacterId) ?? 0) + 1
      );
    }
  }

  const overCap: OverCapReport[] = [];
  for (const [holdingId, count] of vehicleCounts) {
    const cap = args.vehicleCapByHoldingId.get(holdingId);
    if (cap != null && count > cap) {
      overCap.push({ kind: "vehicle", holdingId, count, cap });
    }
  }
  for (const [holdingId, count] of botCounts) {
    const cap = args.botCapByHoldingId.get(holdingId);
    if (cap != null && count > cap) {
      overCap.push({ kind: "bot", holdingId, count, cap });
    }
  }
  return overCap;
}

function copyWriteDocument(
  copy: ItemHoldingCopy,
  original: ItemCharacterDocument
): Omit<ItemCharacterDocument, "_id"> {
  return {
    characterId: original.characterId,
    sourceType: original.sourceType,
    itemId: original.itemId,
    quantity: 1,
    currentUses: copy.currentUses,
    isEquipped: copy.isEquipped,
    equipSlots: copy.equipSlots,
    botEquipSlots: copy.botEquipSlots,
    customName: copy.customName,
    status: copy.status,
    itemLocation: copy.itemLocation ?? "carried",
    stashGameId: original.stashGameId ?? null,
  };
}

async function applyExpansions(args: {
  client: MongoClient;
  db: Db;
  documents: ItemCharacterDocument[];
  plan: ExpansionPlan;
}): Promise<{ inserted: number; updated: number }> {
  const documentsById = new Map(
    args.documents.map((doc) => [String(doc._id), doc] as const)
  );
  const holdings = args.db.collection("ItemCharacter");
  const mounts = args.db.collection("VehicleMountedItem");
  const installs = args.db.collection("BotInstalledItem");

  let inserted = 0;
  let updated = 0;

  for (const stack of args.plan.stacks) {
    const original = documentsById.get(stack.holding.id);
    const first = stack.copies[0];
    if (!original || !first) continue;

    const extras = stack.copies.slice(1);
    let wrote = false;
    const session = args.client.startSession();
    try {
      await session.withTransaction(async () => {
        wrote = false;
        const current = await holdings.findOne(
          { _id: original._id },
          { session }
        );
        if (
          !current ||
          holdingQuantity(current as { quantity?: number | null }) <= 1
        ) {
          return;
        }

        await holdings.updateOne(
          { _id: original._id },
          { $set: copyWriteDocument(first, original) },
          { session }
        );

        if (extras.length === 0) {
          wrote = true;
          return;
        }

        const insertResult = await holdings.insertMany(
          extras.map((copy) => copyWriteDocument(copy, original)),
          { session }
        );

        const newIds = Object.values(insertResult.insertedIds);
        const mount = await mounts.findOne(
          { itemCharacterId: original._id },
          { session }
        );
        if (mount) {
          await mounts.insertMany(
            newIds.map((itemCharacterId) => ({
              vehicleCharacterId: mount.vehicleCharacterId,
              itemCharacterId,
              mountSlot: mount.mountSlot ?? null,
              createdAt: new Date(),
            })),
            { session }
          );
        }
        const install = await installs.findOne(
          { itemCharacterId: original._id },
          { session }
        );
        if (install) {
          await installs.insertMany(
            newIds.map((itemCharacterId) => ({
              botCharacterId: install.botCharacterId,
              itemCharacterId,
              createdAt: new Date(),
            })),
            { session }
          );
        }
        wrote = true;
      });
      if (wrote) {
        updated += 1;
        inserted += extras.length;
      }
    } finally {
      await session.endSession();
    }
  }

  return { inserted, updated };
}

function invariantMismatches(
  before: CharacterItemCount[],
  afterHoldings: MigrationHolding[]
): CharacterItemCount[] {
  const afterCounts = new Map<string, number>();
  for (const holding of afterHoldings) {
    const key = characterItemKey(
      holding.characterId,
      holding.sourceType,
      holding.itemId
    );
    afterCounts.set(key, (afterCounts.get(key) ?? 0) + 1);
  }
  return before
    .filter((row) => {
      const key = characterItemKey(row.characterId, row.sourceType, row.itemId);
      return (afterCounts.get(key) ?? 0) !== row.quantityBefore;
    })
    .map((row) => ({
      ...row,
      copiesAfter:
        afterCounts.get(
          characterItemKey(row.characterId, row.sourceType, row.itemId)
        ) ?? 0,
    }));
}

async function pruneOldQuantity(args: {
  db: Db;
  apply: boolean;
}): Promise<ItemHoldingMigrationReport> {
  const holdings = args.db.collection<ItemCharacterDocument>("ItemCharacter");
  const remainingStacks = await holdings.countDocuments({
    quantity: { $gt: 1 },
  });
  if (remainingStacks > 0) {
    throw new Error(
      `--prune-old refuses to run while ${remainingStacks} holding(s) still have quantity above 1`
    );
  }
  const withQuantityOne = await holdings.countDocuments({ quantity: 1 });
  let removed = 0;
  if (args.apply) {
    const result = await holdings.updateMany(
      { quantity: 1 },
      { $unset: { quantity: "" } }
    );
    removed = result.modifiedCount;
  }
  return {
    dryRun: !args.apply,
    pruneOld: true,
    holdingsScanned: await holdings.countDocuments({}),
    stacksToExpand: 0,
    copiesToCreate: 0,
    totalCopiesAfter: await holdings.countDocuments({}),
    perCharacterItem: [],
    chargeSplits: [],
    slotAssignments: [],
    overCap: [],
    unresolvedItems: [],
    holdingsWithQuantityOne: withQuantityOne,
    quantityFieldsRemoved: args.apply ? removed : 0,
  };
}

function emitReport(
  report: ItemHoldingMigrationReport,
  reportPath: string | undefined
) {
  console.log(JSON.stringify(report, null, 2));
  if (reportPath) writeReport(reportPath, report);
}

function writeReport(reportPath: string, report: ItemHoldingMigrationReport) {
  const resolved = path.resolve(
    reportPath.replace(/^~(?=$|\/)/, process.env.HOME ?? "~")
  );
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, `${JSON.stringify(report, null, 2)}\n`);
}

export async function runItemHoldingPerCopyMigration(args: {
  mongoUri: string;
  argv: string[];
}): Promise<ItemHoldingMigrationReport> {
  const cli = parseMigrateItemHoldingPerCopyArgs(args.argv);
  assertExpectedDatabase({ mongoUri: args.mongoUri, expectDb: cli.expectDb });

  const client = new MongoClient(args.mongoUri);
  await client.connect();
  try {
    const db = client.db();
    if (cli.pruneOld) {
      const report = await pruneOldQuantity({ db, apply: cli.apply });
      emitReport(report, cli.reportPath);
      return report;
    }

    const documents = await db
      .collection<ItemCharacterDocument>("ItemCharacter")
      .find({})
      .toArray();
    const holdings = documents.map(toMigrationHolding);
    const resolveItem = await loadItemResolver(db);
    const plan = planItemHoldingExpansions({ holdings, resolveItem });
    const capacities = await loadCapacities(db);
    const copies = copiesAfterExpansion(holdings, plan.stacks);
    const overCap = overCapAfterExpansion({
      copies,
      vehicleCapByHoldingId: capacities.vehicleCapByHoldingId,
      botCapByHoldingId: capacities.botCapByHoldingId,
    });
    const report = buildExpansionReport({
      holdings,
      plan,
      overCap,
      dryRun: !cli.apply,
    });

    if (cli.apply) {
      const writes = await applyExpansions({
        client,
        db,
        documents,
        plan,
      });
      report.documentsInserted = writes.inserted;
      report.documentsUpdated = writes.updated;
      const afterDocuments = await db
        .collection<ItemCharacterDocument>("ItemCharacter")
        .find({})
        .toArray();
      const afterHoldings = afterDocuments.map(toMigrationHolding);
      const mismatches = invariantMismatches(
        report.perCharacterItem,
        afterHoldings
      );
      const remainingStacks = afterHoldings.filter(
        (holding) => holdingQuantity(holding) > 1
      ).length;
      report.invariant = {
        ok: mismatches.length === 0 && remainingStacks === 0,
        mismatches,
        remainingStacks,
      };
      if (!report.invariant.ok) {
        emitReport(report, cli.reportPath);
        throw new Error(
          `Invariant check failed for ${mismatches.length} character/item pair(s) and ${remainingStacks} remaining stack(s)`
        );
      }
    }

    emitReport(report, cli.reportPath);
    return report;
  } finally {
    await client.close();
  }
}

async function main() {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error("MONGODB_URI environment variable is not set");
  }
  await runItemHoldingPerCopyMigration({
    mongoUri,
    argv: process.argv.slice(2),
  });
}

function isDirectRun(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(path.resolve(entry)).href;
  } catch {
    return entry.includes("migrateItemHoldingPerCopy");
  }
}

if (isDirectRun()) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
