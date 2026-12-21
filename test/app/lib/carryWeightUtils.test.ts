import { describe, expect, it } from "vitest";
import {
  getCarriedWeight,
  getInventoryEntryCarriedWeight,
  getWornGearCarryWeightSavings,
  itemHoldingWeightKg,
  WORN_GEAR_CARRY_WEIGHT_FACTOR,
} from "@/app/lib/carryWeightUtils";

describe("itemHoldingWeightKg", () => {
  it("returns one copy's item weight", () => {
    expect(itemHoldingWeightKg({ item: { weight: 0.4 } })).toBe(0.4);
  });

  it("returns 0 when the holding has no item weight", () => {
    expect(itemHoldingWeightKg({ item: null })).toBe(0);
    expect(itemHoldingWeightKg({ item: { weight: null } })).toBe(0);
  });
});

describe("getInventoryEntryCarriedWeight", () => {
  it("uses one copy's full weight when that copy is not worn on relief slots", () => {
    expect(
      getInventoryEntryCarriedWeight({
        equipSlots: [],
        item: { weight: 4, equipSlotTypes: ["HEAD"] },
      })
    ).toBe(4);
  });

  it("counts one copy even when a leftover quantity field is present", () => {
    const holding = {
      quantity: 3,
      equipSlots: [] as string[],
      item: { weight: 4, equipSlotTypes: ["HEAD"] },
    };
    expect(getInventoryEntryCarriedWeight(holding)).toBe(4);
  });

  it("halves one copy's weight when that copy is worn on a relief slot", () => {
    expect(
      getInventoryEntryCarriedWeight({
        equipSlots: ["HEAD"],
        item: { weight: 2, equipSlotTypes: ["HEAD"] },
      })
    ).toBe(2 * WORN_GEAR_CARRY_WEIGHT_FACTOR);
  });

  it("halves grade-3 body armour with one BODY equip tag", () => {
    expect(
      getInventoryEntryCarriedWeight({
        equipSlots: ["BODY"],
        item: { weight: 10, equipSlotTypes: ["BODY"] },
      })
    ).toBe(10 * WORN_GEAR_CARRY_WEIGHT_FACTOR);
  });
});

describe("getCarriedWeight", () => {
  it("sums each copy's weight, with worn-gear half weight per equipped copy", () => {
    const total = getCarriedWeight([
      {
        itemLocation: "carried",
        equipSlots: [],
        item: { weight: 4, equipSlotTypes: ["HEAD"] },
      },
      {
        itemLocation: "carried",
        equipSlots: [],
        item: { weight: 4, equipSlotTypes: ["HEAD"] },
      },
      {
        itemLocation: "carried",
        equipSlots: ["HEAD"],
        item: { weight: 2, equipSlotTypes: ["HEAD"] },
      },
      {
        itemLocation: "carried",
        equipSlots: [],
        item: { weight: 2, equipSlotTypes: ["HEAD"] },
      },
      {
        itemLocation: "carried",
        equipSlots: [],
        item: { weight: 2, equipSlotTypes: ["HEAD"] },
      },
      {
        itemLocation: "carried",
        equipSlots: ["HAND"],
        item: { weight: 3, equipSlotTypes: ["HAND"] },
      },
      {
        itemLocation: "locker",
        equipSlots: [],
        item: { weight: 100 },
      },
    ]);
    expect(total).toBe(4 + 4 + 2 * WORN_GEAR_CARRY_WEIGHT_FACTOR + 2 + 2 + 3);
  });

  it("sums carried entries with worn-gear relief", () => {
    const total = getCarriedWeight([
      {
        itemLocation: "carried",
        equipSlots: ["HEAD"],
        item: { weight: 4, equipSlotTypes: ["HEAD"] },
      },
      {
        itemLocation: "carried",
        equipSlots: ["HAND"],
        item: { weight: 3, equipSlotTypes: ["HAND"] },
      },
      {
        itemLocation: "locker",
        equipSlots: [],
        item: { weight: 100 },
      },
    ]);
    expect(total).toBe(4 * WORN_GEAR_CARRY_WEIGHT_FACTOR + 3);
  });
});

describe("getWornGearCarryWeightSavings", () => {
  it("reports savings from worn gear", () => {
    const inventory = [
      {
        itemLocation: "carried",
        equipSlots: ["BODY"],
        item: { weight: 10, equipSlotTypes: ["BODY"] },
      },
    ];
    expect(getWornGearCarryWeightSavings(inventory)).toBe(5);
  });

  it("counts savings per worn copy", () => {
    const inventory = [
      {
        itemLocation: "carried",
        equipSlots: ["BODY"],
        item: { weight: 10, equipSlotTypes: ["BODY"] },
      },
      {
        itemLocation: "carried",
        equipSlots: [],
        item: { weight: 10, equipSlotTypes: ["BODY"] },
      },
    ];
    expect(getWornGearCarryWeightSavings(inventory)).toBe(5);
  });
});
