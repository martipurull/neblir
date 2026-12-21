import { getInventoryEntryCarriedWeight } from "@/app/lib/carryWeightUtils";
import {
  getInventoryEntryDisplayName,
  isItemCarried,
  isVehicleItemLocation,
  MAX_ITEM_HOLDING_COUNT,
  parseBotItemLocation,
  parseVehicleMountedItemLocation,
} from "@/app/lib/constants/inventory";
import { getEquippedInstanceCount } from "@/app/lib/equipUtils";
import { foldSharedName } from "@/app/lib/sharedNameFold";
import type { ItemStatus } from "@/app/lib/types/item";

/** A count typed into a stepper, from 1 to 99. Anything unreadable is 1. */
export function parseItemHoldingCountInput(raw: string): number {
  const count = Number.parseInt(raw, 10);
  if (!Number.isFinite(count) || count < 1) return 1;
  return Math.min(count, MAX_ITEM_HOLDING_COUNT);
}

/**
 * A count typed into How many, from 1 to the Stack size and at most 99.
 * Anything unreadable is 1.
 */
export function copyCountForStack(raw: string, stackSize: number): number {
  return Math.min(parseItemHoldingCountInput(raw), Math.max(1, stackSize));
}

/** A copy's charges, "current / max", or null when the item has no max uses. */
export function copyChargeLabel(holding: {
  currentUses?: number | null;
  item?: { maxUses?: number | null } | null;
}): string | null {
  const maxUses = holding.item?.maxUses;
  if (maxUses == null) return null;
  return `${holding.currentUses ?? 0} / ${maxUses}`;
}

export class ItemHoldingCountError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ItemHoldingCountError";
  }
}

export type ItemHoldingStackMember = {
  id: string;
  sourceType: string;
  itemId: string;
  itemLocation?: string | null;
  status: ItemStatus | string;
  customName?: string | null;
  equipSlots?: string[] | null;
  botEquipSlots?: string[] | null;
  currentUses?: number | null;
};

export type StoredItemHoldingStack = {
  id: string;
  characterId: string;
  sourceType: string;
  itemId: string;
  quantity: number;
  currentUses?: number | null;
  equipSlots?: string[] | null;
  botEquipSlots?: string[] | null;
  customName?: string | null;
  status: ItemStatus | string;
  itemLocation?: string | null;
  stashGameId?: string | null;
};

export type ItemHoldingSlotTypes = {
  equipSlotTypes?: string[] | null;
};

export type ItemHoldingLayoutMember = ItemHoldingStackMember & {
  item?: {
    name?: string | null;
    weight?: number | null;
    equipSlotTypes?: string[] | null;
  } | null;
};

export type InventoryStackOpenStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
};

export type InventoryStackOpenState = Readonly<Record<string, boolean>>;

type InventoryHoldingLayoutRow<T> = {
  kind: "holding";
  holding: T;
};

type InventoryStackLayoutRow<T> = {
  kind: "stack";
  stackKey: string;
  holdings: T[];
  holdingCount: number;
  totalWeightKg: number;
  open: boolean;
};

export type InventoryLayoutRow<T> =
  | InventoryHoldingLayoutRow<T>
  | InventoryStackLayoutRow<T>;

export type EquipPickerChoice<T> = {
  holding: T;
  label: string;
};

export type ItemHoldingCopy = {
  id: string | null;
  characterId: string;
  sourceType: string;
  itemId: string;
  quantity: 1;
  currentUses: number;
  isEquipped: boolean;
  equipSlots: string[];
  botEquipSlots: string[];
  customName: string | null;
  status: ItemStatus | string;
  itemLocation: string | null;
  stashGameId: string | null;
};

function occupiesSlot(holding: {
  equipSlots?: string[] | null;
  botEquipSlots?: string[] | null;
}): boolean {
  return (
    (holding.equipSlots?.length ?? 0) > 0 ||
    (holding.botEquipSlots?.length ?? 0) > 0
  );
}

function isMountedOrInstalled(
  itemLocation: string | null | undefined
): boolean {
  return (
    parseVehicleMountedItemLocation(itemLocation) != null ||
    parseBotItemLocation(itemLocation)?.place === "installed"
  );
}

/** Trimmed nickname, or empty when the holding has none. */
export function itemHoldingNickname(
  customName: string | null | undefined
): string {
  return customName?.trim() ?? "";
}

function whereaboutsKey(itemLocation: string | null | undefined): string {
  if (isItemCarried({ itemLocation })) return "carried";
  const trimmed = itemLocation?.trim() ?? "";
  if (isVehicleItemLocation(trimmed) || parseBotItemLocation(trimmed)) {
    return `exact:${trimmed}`;
  }
  return `stash:${foldSharedName(trimmed)}`;
}

/** Stable key for one Stack: item, whereabouts fold, status, and nickname. */
export function itemHoldingStackKey(
  holding: Pick<
    ItemHoldingStackMember,
    "sourceType" | "itemId" | "itemLocation" | "status" | "customName"
  >
): string {
  return [
    holding.sourceType,
    holding.itemId,
    whereaboutsKey(holding.itemLocation),
    holding.status,
    itemHoldingNickname(holding.customName),
  ].join("\0");
}

function holdingMayJoinStack(holding: ItemHoldingStackMember): boolean {
  return !occupiesSlot(holding) && !isMountedOrInstalled(holding.itemLocation);
}

function rowAnchorHolding<T extends ItemHoldingLayoutMember>(
  row: InventoryLayoutRow<T>
): T | undefined {
  return row.kind === "stack" ? row.holdings[0] : row.holding;
}

function compareLayoutRows<T extends ItemHoldingLayoutMember>(
  left: InventoryLayoutRow<T>,
  right: InventoryLayoutRow<T>
): number {
  const leftHolding = rowAnchorHolding(left);
  const rightHolding = rowAnchorHolding(right);
  const leftName = leftHolding ? getInventoryEntryDisplayName(leftHolding) : "";
  const rightName = rightHolding
    ? getInventoryEntryDisplayName(rightHolding)
    : "";
  const byName = leftName.localeCompare(rightName, undefined, {
    sensitivity: "base",
  });
  if (byName !== 0) return byName;
  const leftId =
    left.kind === "stack"
      ? (left.holdings[0]?.id ?? left.stackKey)
      : left.holding.id;
  const rightId =
    right.kind === "stack"
      ? (right.holdings[0]?.id ?? right.stackKey)
      : right.holding.id;
  return leftId.localeCompare(rightId);
}

function stackTotalWeightKg<T extends ItemHoldingLayoutMember>(
  holdings: readonly T[]
): number {
  return holdings.reduce(
    (sum, holding) =>
      sum +
      getInventoryEntryCarriedWeight({
        equipSlots: holding.equipSlots ?? undefined,
        item: holding.item,
      }),
    0
  );
}

/**
 * Inventory-card rows for one section: a Stack of identical copies, or a
 * plain holding. A Stack with no remembered choice is closed. Copies inside
 * a Stack are oldest first by id.
 */
export function projectInventoryStackRows<T extends ItemHoldingLayoutMember>(
  holdings: readonly T[],
  options?: { openByKey?: InventoryStackOpenState }
): InventoryLayoutRow<T>[] {
  const openByKey = options?.openByKey ?? {};
  const buckets = new Map<string, T[]>();
  const singles: T[] = [];

  for (const holding of holdings) {
    if (!holdingMayJoinStack(holding)) {
      singles.push(holding);
      continue;
    }
    const stackKey = itemHoldingStackKey(holding);
    const bucket = buckets.get(stackKey);
    if (bucket) bucket.push(holding);
    else buckets.set(stackKey, [holding]);
  }

  const rows: InventoryLayoutRow<T>[] = [];
  for (const holding of singles) {
    rows.push({ kind: "holding", holding });
  }
  for (const [stackKey, bucket] of buckets) {
    const copies = [...bucket].sort((left, right) =>
      compareItemHoldingIds(left.id, right.id)
    );
    if (copies.length === 1) {
      const only = copies[0];
      if (only) rows.push({ kind: "holding", holding: only });
      continue;
    }
    rows.push({
      kind: "stack",
      stackKey,
      holdings: copies,
      holdingCount: copies.length,
      totalWeightKg: stackTotalWeightKg(copies),
      open: openByKey[stackKey] ?? false,
    });
  }

  return rows.sort(compareLayoutRows);
}

/**
 * Picker choices (Equip slot, Mount item, Stow as cargo): one option per Stack,
 * labelled with its count, and a single copy as its own option. Choosing a
 * Stack acts on its oldest copy.
 */
export function projectStackPickerChoices<T extends ItemHoldingLayoutMember>(
  holdings: readonly T[]
): EquipPickerChoice<T>[] {
  return projectInventoryStackRows(holdings).flatMap((row) => {
    if (row.kind === "holding") {
      return [
        {
          holding: row.holding,
          label: getInventoryEntryDisplayName(row.holding),
        },
      ];
    }
    const oldest = row.holdings[0];
    if (!oldest) return [];
    return [
      {
        holding: oldest,
        label: `${getInventoryEntryDisplayName(oldest)} (${row.holdingCount})`,
      },
    ];
  });
}

/**
 * Two holdings form one Stack only when identity matches and neither occupies
 * a slot, a vehicle mount, or a bot install.
 */
export function holdingsShareStack(
  left: ItemHoldingStackMember,
  right: ItemHoldingStackMember
): boolean {
  if (!holdingMayJoinStack(left) || !holdingMayJoinStack(right)) return false;
  return itemHoldingStackKey(left) === itemHoldingStackKey(right);
}

/** Oldest-first holding order: lexicographic id. */
export function compareItemHoldingIds(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function stackForOpened<T extends ItemHoldingStackMember>(
  opened: T,
  holdings: readonly T[]
): T[] {
  return holdings.filter(
    (holding) => holding.id === opened.id || holdingsShareStack(opened, holding)
  );
}

/** Copies in the opened copy's Stack, counting it. 0 when it is no longer held. */
export function stackSizeForCopy<T extends ItemHoldingStackMember>(
  openedId: string,
  holdings: readonly T[]
): number {
  const opened = holdings.find((holding) => holding.id === openedId);
  return opened ? stackForOpened(opened, holdings).length : 0;
}

/**
 * Copies a count moves: the opened copy first, then the rest of its Stack
 * oldest first by id. Refuses a count below 1, above 99, or larger than the Stack.
 */
export function copiesForCount<T extends ItemHoldingStackMember>(args: {
  openedId: string;
  holdings: readonly T[];
  count: number;
}): T[] {
  const opened = args.holdings.find((holding) => holding.id === args.openedId);
  if (!opened) {
    throw new ItemHoldingCountError("That copy is no longer in this inventory");
  }
  if (
    !Number.isInteger(args.count) ||
    args.count < 1 ||
    args.count > MAX_ITEM_HOLDING_COUNT
  ) {
    throw new ItemHoldingCountError("Count must be from 1 to 99");
  }
  const stack = stackForOpened(opened, args.holdings);
  if (args.count > stack.length) {
    throw new ItemHoldingCountError("Count is larger than this Stack");
  }
  const rest = stack
    .filter((holding) => holding.id !== opened.id)
    .sort((left, right) => compareItemHoldingIds(left.id, right.id));
  return [opened, ...rest].slice(0, args.count);
}

export type CopiesForCountResult<T> =
  | { ok: true; copies: T[]; message?: never }
  | { ok: false; message: string; copies?: never };

/** {@link copiesForCount}, with a refused count returned as its message. */
export function tryCopiesForCount<T extends ItemHoldingStackMember>(args: {
  openedId: string;
  holdings: readonly T[];
  count: number;
}): CopiesForCountResult<T> {
  try {
    return { ok: true, copies: copiesForCount(args) };
  } catch (error) {
    if (error instanceof ItemHoldingCountError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}

function splitCharges(pool: number, copyCount: number): number[] {
  const safePool = Math.max(0, pool);
  const base = Math.floor(safePool / copyCount);
  const remainder = safePool % copyCount;
  return Array.from({ length: copyCount }, (_, index) =>
    index < remainder ? base + 1 : base
  );
}

function uniqueSlotTypes(
  equipSlotTypes: string[] | null | undefined
): string[] {
  return [...new Set(equipSlotTypes?.filter(Boolean) ?? [])];
}

function takeFullSet(
  remaining: string[],
  uniqueTypes: readonly string[]
): string[] | null {
  const next = [...remaining];
  const taken: string[] = [];
  for (const type of uniqueTypes) {
    const index = next.indexOf(type);
    if (index < 0) return null;
    taken.push(next[index] ?? type);
    next.splice(index, 1);
  }
  remaining.splice(0, remaining.length, ...next);
  return taken;
}

function assignSlotsOnePerCopy(
  slots: readonly string[],
  copyCount: number
): string[][] {
  const copies = Array.from({ length: copyCount }, () => [] as string[]);
  slots.forEach((slot, index) => {
    const copyIndex = Math.min(index, copyCount - 1);
    copies[copyIndex]?.push(slot);
  });
  return copies;
}

function botEquipSlotTypes(
  equipSlotTypes: string[] | null | undefined
): string[] {
  const types = uniqueSlotTypes(equipSlotTypes);
  if (types.length === 0) return [];
  return types.filter((type) => type === "HAND" || type === "BODY");
}

function assignOccupiedSlots(
  slots: readonly string[],
  copyCount: number,
  item: ItemHoldingSlotTypes | null,
  equipSlotTypes: string[] | null | undefined
): string[][] {
  if (item == null) return assignSlotsOnePerCopy(slots, copyCount);
  return assignSlotsByFullSets(slots, equipSlotTypes, copyCount);
}

function assignSlotsByFullSets(
  slots: readonly string[],
  equipSlotTypes: string[] | null | undefined,
  copyCount: number
): string[][] {
  const copies = Array.from({ length: copyCount }, () => [] as string[]);
  const remaining = [...slots];
  const types = uniqueSlotTypes(equipSlotTypes);

  if (types.length === 0) {
    return assignSlotsOnePerCopy(slots, copyCount);
  }

  let copyIndex = 0;
  while (
    copyIndex < copyCount &&
    getEquippedInstanceCount(remaining, types) > 0
  ) {
    const fullSet = takeFullSet(remaining, types);
    if (!fullSet) break;
    copies[copyIndex] = fullSet;
    copyIndex += 1;
  }

  if (remaining.length > 0) {
    const leftoverIndex = Math.min(copyIndex, copyCount - 1);
    copies[leftoverIndex]?.push(...remaining);
  }
  return copies;
}

function copyFromStack(
  holding: StoredItemHoldingStack,
  index: number,
  currentUses: number,
  equipSlots: string[],
  botEquipSlots: string[]
): ItemHoldingCopy {
  return {
    id: index === 0 ? holding.id : null,
    characterId: holding.characterId,
    sourceType: holding.sourceType,
    itemId: holding.itemId,
    quantity: 1,
    currentUses,
    isEquipped: equipSlots.length > 0,
    equipSlots,
    botEquipSlots,
    customName: holding.customName ?? null,
    status: holding.status,
    itemLocation: holding.itemLocation ?? null,
    stashGameId: holding.stashGameId ?? null,
  };
}

/**
 * Turns a stored stack with a quantity into one holding per copy.
 * The first copy keeps the original id. Charges split evenly, remainder first.
 */
export function expandItemHoldingStack(
  holding: StoredItemHoldingStack,
  item: ItemHoldingSlotTypes | null
): ItemHoldingCopy[] {
  const copyCount = Math.max(1, holding.quantity);
  const charges = splitCharges(holding.currentUses ?? 0, copyCount);
  const storedEquipSlots = holding.equipSlots ?? [];
  const storedBotEquipSlots = holding.botEquipSlots ?? [];
  const equipSlotsByCopy = assignOccupiedSlots(
    storedEquipSlots,
    copyCount,
    item,
    item?.equipSlotTypes
  );
  const botEquipSlotsByCopy = assignOccupiedSlots(
    storedBotEquipSlots,
    copyCount,
    item,
    botEquipSlotTypes(item?.equipSlotTypes)
  );

  return Array.from({ length: copyCount }, (_, index) =>
    copyFromStack(
      holding,
      index,
      charges[index] ?? 0,
      equipSlotsByCopy[index] ?? [],
      botEquipSlotsByCopy[index] ?? []
    )
  );
}

const STACK_OPEN_SESSION_PREFIX = "neblir:inventory-stack-open:v1:";

function inventoryStackOpenSessionKey(characterId: string): string {
  return `${STACK_OPEN_SESSION_PREFIX}${characterId}`;
}

export function parseInventoryStackOpen(raw: string): Record<string, boolean> {
  if (raw === "") return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return {};
    }
    const parsed: Record<string, boolean> = {};
    for (const [stackKey, open] of Object.entries(value)) {
      if (typeof open === "boolean") parsed[stackKey] = open;
    }
    return parsed;
  } catch {
    return {};
  }
}

/** Open or closed Stacks remembered for this character. Another character is empty. */
export function readInventoryStackOpen(
  storage: InventoryStackOpenStorage,
  characterId: string
): Record<string, boolean> {
  return parseInventoryStackOpen(
    storage.getItem(inventoryStackOpenSessionKey(characterId)) ?? ""
  );
}

export function readInventoryStackOpenRaw(
  storage: InventoryStackOpenStorage,
  characterId: string
): string {
  return storage.getItem(inventoryStackOpenSessionKey(characterId)) ?? "";
}

/** Remember one Stack on this character. Other Stacks already stored stay. */
export function writeInventoryStackOpen(
  storage: InventoryStackOpenStorage,
  characterId: string,
  stackKey: string,
  open: boolean
): void {
  const next = {
    ...readInventoryStackOpen(storage, characterId),
    [stackKey]: open,
  };
  storage.setItem(
    inventoryStackOpenSessionKey(characterId),
    JSON.stringify(next)
  );
}
