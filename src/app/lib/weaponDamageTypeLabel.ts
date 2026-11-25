import { formatStoredToken } from "@/app/lib/formatStoredToken";

/** Human-readable label for an `ItemWeaponDamageType` enum value. */
export function weaponDamageTypeLabel(value: string): string {
  return formatStoredToken(value);
}
