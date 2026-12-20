import {
  isItemCarried,
  isVehicleItemLocation,
  parseBotItemLocation,
} from "@/app/lib/constants/inventory";
import { getEquippedInstanceCount } from "@/app/lib/equipUtils";
import { foldSharedName } from "@/app/lib/sharedNameFold";
import type { ItemStatus } from "@/app/lib/types/item";

/** Highest count a move, gift, or discard may take from one Stack. */
const MAX_ITEM_HOLDING_COUNT = 99;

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

function nicknameKey(customName: string | null | undefined): string {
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

/** Two holdings form one Stack only when identity matches and neither occupies a slot. */
export function holdingsShareStack(
  left: ItemHoldingStackMember,
  right: ItemHoldingStackMember
): boolean {
  if (occupiesSlot(left) || occupiesSlot(right)) return false;
  return (
    left.sourceType === right.sourceType &&
    left.itemId === right.itemId &&
    whereaboutsKey(left.itemLocation) === whereaboutsKey(right.itemLocation) &&
    left.status === right.status &&
    nicknameKey(left.customName) === nicknameKey(right.customName)
  );
}

function compareHoldingIds(left: string, right: string): number {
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
    .sort((left, right) => compareHoldingIds(left.id, right.id));
  return [opened, ...rest].slice(0, args.count);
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
