import { describe, expect, it } from "vitest";
import { botPlacedStackMembers } from "@/app/components/character/botPlacementSection/botPlacedStackMembers";
import {
  copyChargeLabel,
  projectInventoryStackRows,
} from "@/app/lib/itemHolding";
import type { BotPlacedItem } from "@/app/lib/types/bot";

function placed(
  itemCharacterId: string,
  overrides: Partial<BotPlacedItem> = {}
): BotPlacedItem {
  return {
    itemCharacterId,
    sourceType: "GLOBAL_ITEM",
    itemId: "battery-pack",
    status: "FUNCTIONAL",
    weightKg: 1.5,
    customName: null,
    item: {
      id: "battery-pack",
      name: "Battery Pack",
      weight: 1.5,
      botInstallable: false,
      equipSlotCost: null,
      equipSlotTypes: [],
    },
    botEquipSlots: [],
    botActions: [],
    ...overrides,
  };
}

describe("botPlacedStackMembers", () => {
  it("carries each copy's charges and max uses from inventory so an open Stack shows per-copy charges", () => {
    const members = botPlacedStackMembers(
      [placed("ic-2"), placed("ic-1")],
      "cargo",
      "bot-1",
      [
        { id: "ic-1", currentUses: 5, item: { maxUses: 5 } },
        { id: "ic-2", currentUses: 2, item: { maxUses: 5 } },
      ]
    );

    const rows = projectInventoryStackRows(members);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.kind).toBe("stack");
    if (rows[0]?.kind !== "stack") return;
    expect(rows[0].holdings.map((copy) => copy.id)).toEqual(["ic-1", "ic-2"]);
    expect(rows[0].holdings.map((copy) => copyChargeLabel(copy))).toEqual([
      "5 / 5",
      "2 / 5",
    ]);
  });

  it("leaves no charge label when the inventory item has no max uses", () => {
    const [member] = botPlacedStackMembers(
      [placed("ic-1")],
      "carried",
      "bot-1",
      [{ id: "ic-1", currentUses: 0, item: { maxUses: null } }]
    );

    expect(member?.itemLocation).toBe("bot-carried:bot-1");
    expect(member ? copyChargeLabel(member) : "missing").toBeNull();
  });
});
