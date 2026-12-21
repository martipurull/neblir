import {
  BOT_ALREADY_ON_BOT_MESSAGE,
  carriedHoldingWrite,
  holdingPlaceWrite,
  isItemInVehicleCargo,
  parseBotItemLocation,
  vehicleCargoItemLocation,
} from "@/app/lib/constants/inventory";
import { getInventoryEntryCarriedWeight } from "@/app/lib/carryWeightUtils";
import {
  copiesForCount,
  ItemHoldingCountError,
  type ItemHoldingStackMember,
} from "@/app/lib/itemHolding";
import type { VehicleCargoItem } from "@/app/lib/types/vehicle";
import { prisma } from "./client";
import {
  hydrateItemCharacters,
  type HydratedItemCharacter,
} from "./itemCharacter";
import { findMountedItemByItemCharacterId } from "./vehicleMountedItem";
import { VehicleDomainError } from "./vehicleDomainError";

export class VehicleCargoConflictError extends VehicleDomainError {
  constructor(message: string, status: 404 | 409 = 409) {
    super(message, status);
    this.name = "VehicleCargoConflictError";
  }
}

function toCargoItem(entry: HydratedItemCharacter): VehicleCargoItem {
  const quantity = entry.quantity ?? 1;
  const unitWeight = entry.item?.weight ?? 0;
  return {
    itemCharacterId: entry.id,
    quantity,
    customName: entry.customName,
    status: entry.status,
    weightKg: unitWeight * quantity,
    item: entry.item
      ? {
          id: entry.item.id,
          name: entry.item.name,
          type: entry.item.type,
          imageKey: entry.item.imageKey,
          weight: entry.item.weight,
        }
      : null,
  };
}

async function listCargoForVehicle(
  vehicleCharacterId: string,
  ownerCharacterId: string
): Promise<{ cargoItems: VehicleCargoItem[]; cargoWeightKg: number }> {
  const location = vehicleCargoItemLocation(vehicleCharacterId);
  const rows = await prisma.itemCharacter.findMany({
    where: {
      characterId: ownerCharacterId,
      itemLocation: location,
    },
  });
  const hydrated = await hydrateItemCharacters(rows);
  return cargoFromHydratedHoldings(hydrated);
}

function cargoFromHydratedHoldings(hydrated: HydratedItemCharacter[]): {
  cargoItems: VehicleCargoItem[];
  cargoWeightKg: number;
} {
  const cargoItems = hydrated.map(toCargoItem);
  const cargoWeightKg = cargoItems.reduce(
    (sum, item) => sum + item.weightKg,
    0
  );
  return { cargoItems, cargoWeightKg };
}

export function cargoByVehicleFromHydratedInventory(
  vehicles: Array<{ id: string; characterId: string }>,
  hydratedInventory: HydratedItemCharacter[]
): Map<string, { cargoItems: VehicleCargoItem[]; cargoWeightKg: number }> {
  const result = new Map<
    string,
    { cargoItems: VehicleCargoItem[]; cargoWeightKg: number }
  >();
  for (const vehicle of vehicles) {
    const cargoHoldings = hydratedInventory.filter(
      (row) =>
        row.characterId === vehicle.characterId &&
        isItemInVehicleCargo(row, vehicle.id)
    );
    result.set(vehicle.id, cargoFromHydratedHoldings(cargoHoldings));
  }
  return result;
}

export async function listCargoForVehicles(
  vehicles: Array<{ id: string; characterId: string }>
): Promise<
  Map<string, { cargoItems: VehicleCargoItem[]; cargoWeightKg: number }>
> {
  const result = new Map<
    string,
    { cargoItems: VehicleCargoItem[]; cargoWeightKg: number }
  >();
  for (const vehicle of vehicles) {
    result.set(vehicle.id, { cargoItems: [], cargoWeightKg: 0 });
  }
  if (vehicles.length === 0) return result;

  await Promise.all(
    vehicles.map(async (vehicle) => {
      const cargo = await listCargoForVehicle(vehicle.id, vehicle.characterId);
      result.set(vehicle.id, cargo);
    })
  );
  return result;
}

function cargoCopiesForCount<T extends ItemHoldingStackMember>(
  holdings: readonly T[],
  openedId: string,
  count: number
): T[] {
  try {
    return copiesForCount({ openedId, holdings, count });
  } catch (error) {
    if (error instanceof ItemHoldingCountError) {
      throw new VehicleCargoConflictError(error.message);
    }
    throw error;
  }
}

async function requireOwnedVehicle(
  vehicleCharacterId: string,
  ownerCharacterId: string
): Promise<void> {
  const vehicle = await prisma.vehicleCharacter.findFirst({
    where: { id: vehicleCharacterId, characterId: ownerCharacterId },
  });
  if (!vehicle) {
    throw new VehicleCargoConflictError(
      "Vehicle not found for this character",
      404
    );
  }
}

/**
 * Stows the opened copy and, for a count above 1, the oldest other copies in
 * its Stack. Capacity is checked against the total weight of the copies moved.
 */
export async function stowItemAsVehicleCargo(args: {
  ownerCharacterId: string;
  vehicleCharacterId: string;
  itemCharacterId: string;
  count: number;
  maxCargoWeightKg: number | null | undefined;
}): Promise<void> {
  await requireOwnedVehicle(args.vehicleCharacterId, args.ownerCharacterId);

  const holdings = await prisma.itemCharacter.findMany({
    where: { characterId: args.ownerCharacterId },
  });
  const item = holdings.find((row) => row.id === args.itemCharacterId);
  if (!item) {
    throw new VehicleCargoConflictError(
      "Item not found in this character's inventory",
      404
    );
  }

  const targetLocation = vehicleCargoItemLocation(args.vehicleCharacterId);
  if (item.itemLocation === targetLocation) {
    throw new VehicleCargoConflictError(
      "That item is already in this vehicle's cargo"
    );
  }

  if (parseBotItemLocation(item.itemLocation)) {
    throw new VehicleCargoConflictError(BOT_ALREADY_ON_BOT_MESSAGE);
  }

  const mounted = await findMountedItemByItemCharacterId(args.itemCharacterId);
  if (mounted) {
    throw new VehicleCargoConflictError(
      "Detach the mounted item before stowing it as cargo"
    );
  }

  const copies = cargoCopiesForCount(holdings, item.id, args.count);

  if (args.maxCargoWeightKg != null) {
    const cargoRows = holdings.filter((row) =>
      isItemInVehicleCargo(row, args.vehicleCharacterId)
    );
    const hydrated = await hydrateItemCharacters([...cargoRows, ...copies]);
    const { cargoWeightKg } = cargoFromHydratedHoldings(
      hydrated.slice(0, cargoRows.length)
    );
    const movedWeightKg = hydrated.slice(cargoRows.length).reduce(
      (sum, copy) =>
        sum +
        // Cargo weight is full weight, without worn relief.
        getInventoryEntryCarriedWeight({ ...copy, equipSlots: [] }),
      0
    );
    if (cargoWeightKg + movedWeightKg > args.maxCargoWeightKg + 1e-9) {
      throw new VehicleCargoConflictError(
        `Stowing ${copies.length === 1 ? "this item" : `${copies.length} copies`} would exceed cargo capacity (${args.maxCargoWeightKg} kg)`
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.itemCharacter.updateMany({
      where: { id: { in: copies.map((copy) => copy.id) } },
      data: {
        ...holdingPlaceWrite(targetLocation, null),
        isEquipped: false,
        equipSlots: [],
      },
    });
  });
}

/**
 * Returns the opened cargo copy and, for a count above 1, the oldest other
 * copies in its Stack to carried.
 */
export async function retrieveItemFromVehicleCargo(args: {
  ownerCharacterId: string;
  vehicleCharacterId: string;
  itemCharacterId: string;
  count: number;
}): Promise<void> {
  await requireOwnedVehicle(args.vehicleCharacterId, args.ownerCharacterId);

  const cargoRows = await prisma.itemCharacter.findMany({
    where: {
      characterId: args.ownerCharacterId,
      itemLocation: vehicleCargoItemLocation(args.vehicleCharacterId),
    },
  });
  if (!cargoRows.some((row) => row.id === args.itemCharacterId)) {
    throw new VehicleCargoConflictError(
      "Cargo item not found on this vehicle",
      404
    );
  }
  const copies = cargoCopiesForCount(
    cargoRows,
    args.itemCharacterId,
    args.count
  );

  await prisma.$transaction(async (tx) => {
    await tx.itemCharacter.updateMany({
      where: { id: { in: copies.map((copy) => copy.id) } },
      data: carriedHoldingWrite(),
    });
  });
}
