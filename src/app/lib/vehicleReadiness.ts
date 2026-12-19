import type { VehicleDerivedStatus } from "@/app/lib/types/vehicle";

/** Operational above 0 HP. Broken down at 0. Beyond repair wins over HP. */
export function getDerivedVehicleStatus(entry: {
  currentHp: number;
  isBeyondRepair?: boolean | null;
}): VehicleDerivedStatus {
  if (entry.isBeyondRepair) return "BEYOND_REPAIR";
  if (entry.currentHp <= 0) return "BROKEN_DOWN";
  return "OPERATIONAL";
}

export function canVehicleBeRidden(entry: {
  currentHp: number;
  isBeyondRepair?: boolean | null;
}): boolean {
  return getDerivedVehicleStatus(entry) === "OPERATIONAL";
}
