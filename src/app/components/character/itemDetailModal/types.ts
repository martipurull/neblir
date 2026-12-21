import type {
  CharacterDetail,
  ItemCharacter,
  ResolvedItem,
} from "@/app/lib/types/character";
import type { RollPrivacyOptions } from "@/app/lib/roll-privacy";
import type { SelectDropdownOption } from "@/app/components/shared/SelectDropdown";
import type { KeyedMutator } from "swr";

export type InventoryEntry = ItemCharacter;

export type ResolvedItemNonNull = NonNullable<ResolvedItem>;

type ItemDetailEquipControl = {
  carriedInventory: InventoryEntry[];
  onEquip: (entry: InventoryEntry) => void | Promise<void>;
  onUnequip: (entry: InventoryEntry) => void | Promise<void>;
  equippingId: string | null;
  unequippingId: string | null;
};

export interface ItemDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  entry: InventoryEntry;
  characterId: string;
  gameId?: string | null;
  mutate: KeyedMutator<CharacterDetail | null>;
  /** When set, user can give copies of this item to another character (same-game rules enforced server-side). */
  resolveGiveRecipients?: (
    entry: InventoryEntry
  ) => Promise<SelectDropdownOption[]>;
  /** When set, shows equip / unequip controls (carried items only). */
  equipControl?: ItemDetailEquipControl;
  rollPrivacy?: RollPrivacyOptions;
  /** When set, shows an edit control for owned unique items. */
  onEditUniqueItem?: () => void;
  /** VehicleCharacter id → name for cargo/mount location labels. */
  vehicleNamesById?: Readonly<Record<string, string>>;
  /** Bot holding id → name for bot placement location labels. */
  botNamesById?: Readonly<Record<string, string>>;
  /** Stash names loaded for the inventory section. Opening an item does not reload them. */
  stashNames?: readonly string[];
  /** Copies in this copy's Stack, counting it. How many shows only above 1. */
  stackSize?: number;
}
