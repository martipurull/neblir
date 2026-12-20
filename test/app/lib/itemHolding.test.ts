import { describe, expect, it } from "vitest";
import {
  botItemLocation,
  vehicleCargoItemLocation,
} from "@/app/lib/constants/inventory";
import {
  copiesForCount,
  expandItemHoldingStack,
  holdingsShareStack,
  ItemHoldingCountError,
  type ItemHoldingCopy,
  type ItemHoldingStackMember,
  type StoredItemHoldingStack,
} from "@/app/lib/itemHolding";

function member(
  partial: Partial<ItemHoldingStackMember> & Pick<ItemHoldingStackMember, "id">
): ItemHoldingStackMember {
  return {
    sourceType: "GLOBAL_ITEM",
    itemId: "grenade",
    itemLocation: "carried",
    status: "FUNCTIONAL",
    customName: null,
    equipSlots: [],
    botEquipSlots: [],
    currentUses: 0,
    ...partial,
  };
}

function storedStack(
  partial: Partial<StoredItemHoldingStack> = {}
): StoredItemHoldingStack {
  return {
    id: "hold-1",
    characterId: "char-1",
    sourceType: "GLOBAL_ITEM",
    itemId: "grenade",
    quantity: 1,
    currentUses: 0,
    equipSlots: [],
    botEquipSlots: [],
    customName: null,
    status: "FUNCTIONAL",
    itemLocation: "carried",
    stashGameId: null,
    ...partial,
  };
}

describe("holdingsShareStack", () => {
  it("puts two unequipped copies of the same item, place, status, and nickname in one Stack", () => {
    expect(
      holdingsShareStack(
        member({ id: "a", currentUses: 3 }),
        member({ id: "b", currentUses: 1 })
      )
    ).toBe(true);
  });

  it("splits Stacks when source type or item differs", () => {
    const base = member({ id: "a" });
    expect(
      holdingsShareStack(base, member({ id: "b", sourceType: "CUSTOM_ITEM" }))
    ).toBe(false);
    expect(
      holdingsShareStack(base, member({ id: "b", itemId: "pistol" }))
    ).toBe(false);
  });

  it("treats Stash spellings that share a fold as one whereabouts", () => {
    expect(
      holdingsShareStack(
        member({ id: "a", itemLocation: "Indira's Flat" }),
        member({ id: "b", itemLocation: "indira flat" })
      )
    ).toBe(true);
  });

  it("keeps vehicle and bot places apart unless the location is exact", () => {
    expect(
      holdingsShareStack(
        member({
          id: "a",
          itemLocation: vehicleCargoItemLocation("rover"),
        }),
        member({
          id: "b",
          itemLocation: vehicleCargoItemLocation("rover"),
        })
      )
    ).toBe(true);
    expect(
      holdingsShareStack(
        member({
          id: "a",
          itemLocation: vehicleCargoItemLocation("rover"),
        }),
        member({
          id: "b",
          itemLocation: vehicleCargoItemLocation("bike"),
        })
      )
    ).toBe(false);
    expect(
      holdingsShareStack(
        member({
          id: "a",
          itemLocation: botItemLocation("cargo", "scout"),
        }),
        member({
          id: "b",
          itemLocation: botItemLocation("carried", "scout"),
        })
      )
    ).toBe(false);
  });

  it("splits Stacks when status or nickname differs", () => {
    const base = member({ id: "a" });
    expect(
      holdingsShareStack(base, member({ id: "b", status: "BROKEN" }))
    ).toBe(false);
    expect(
      holdingsShareStack(base, member({ id: "b", customName: "Lucky" }))
    ).toBe(false);
  });

  it("keeps a copy that occupies a slot out of the Stack", () => {
    const unequipped = member({ id: "a" });
    expect(
      holdingsShareStack(unequipped, member({ id: "b", equipSlots: ["HAND"] }))
    ).toBe(false);
    expect(
      holdingsShareStack(
        unequipped,
        member({ id: "b", botEquipSlots: ["HAND"] })
      )
    ).toBe(false);
    expect(
      holdingsShareStack(
        member({ id: "a", equipSlots: ["HAND"] }),
        member({ id: "b", equipSlots: ["HAND"] })
      )
    ).toBe(false);
  });

  it("does not treat carried and a Stash as the same whereabouts", () => {
    expect(
      holdingsShareStack(
        member({ id: "a", itemLocation: "carried" }),
        member({ id: "b", itemLocation: "Indira's Flat" })
      )
    ).toBe(false);
  });
});

describe("copiesForCount", () => {
  const stack = [
    member({ id: "c" }),
    member({ id: "a" }),
    member({ id: "b" }),
    member({ id: "other", itemId: "pistol" }),
  ];

  it("moves the opened copy first, then the rest of its Stack oldest first", () => {
    expect(
      copiesForCount({
        openedId: "c",
        holdings: stack,
        count: 3,
      }).map((holding) => holding.id)
    ).toEqual(["c", "a", "b"]);
  });

  it("takes only the opened copy when the count is 1", () => {
    expect(
      copiesForCount({
        openedId: "b",
        holdings: stack,
        count: 1,
      }).map((holding) => holding.id)
    ).toEqual(["b"]);
  });

  it("after the opened copy, takes the oldest remaining copies in the Stack", () => {
    expect(
      copiesForCount({
        openedId: "c",
        holdings: stack,
        count: 2,
      }).map((holding) => holding.id)
    ).toEqual(["c", "a"]);
  });

  it("refuses a count larger than the Stack, below 1, or above 99", () => {
    expect(() =>
      copiesForCount({ openedId: "a", holdings: stack, count: 4 })
    ).toThrow(ItemHoldingCountError);
    expect(() =>
      copiesForCount({ openedId: "a", holdings: stack, count: 0 })
    ).toThrow(ItemHoldingCountError);
    expect(() =>
      copiesForCount({ openedId: "a", holdings: stack, count: 100 })
    ).toThrow(ItemHoldingCountError);
  });
});

describe("expandItemHoldingStack", () => {
  it("returns one copy per quantity, keeping the original id on the first copy", () => {
    const copies = expandItemHoldingStack(
      storedStack({
        quantity: 3,
        itemLocation: "Indira's Flat",
        stashGameId: "game-1",
        customName: "Lucky",
        status: "BROKEN",
      }),
      { equipSlotTypes: ["HAND"] }
    );

    expect(copies).toHaveLength(3);
    expect(copies[0]?.id).toBe("hold-1");
    expect(copies[1]?.id).toBeNull();
    expect(copies[2]?.id).toBeNull();
    for (const copy of copies) {
      expect(copy.quantity).toBe(1);
      expect(copy.itemLocation).toBe("Indira's Flat");
      expect(copy.stashGameId).toBe("game-1");
      expect(copy.customName).toBe("Lucky");
      expect(copy.status).toBe("BROKEN");
      expect(copy.characterId).toBe("char-1");
      expect(copy.sourceType).toBe("GLOBAL_ITEM");
      expect(copy.itemId).toBe("grenade");
    }
  });

  it("splits charges evenly and gives the remainder to the earliest copies", () => {
    const copies = expandItemHoldingStack(
      storedStack({ quantity: 5, currentUses: 6 }),
      { equipSlotTypes: ["HAND"] }
    );
    expect(copies.map((copy) => copy.currentUses)).toEqual([2, 1, 1, 1, 1]);
  });

  it("gives every copy 0 charges when the pool is 0", () => {
    const copies = expandItemHoldingStack(
      storedStack({ quantity: 3, currentUses: 0 }),
      { equipSlotTypes: ["HAND"] }
    );
    expect(copies.map((copy) => copy.currentUses)).toEqual([0, 0, 0]);
  });

  it("splits stored charges when the item has no max uses", () => {
    const copies = expandItemHoldingStack(
      storedStack({ quantity: 3, currentUses: 4 }),
      { equipSlotTypes: ["HAND"] }
    );
    expect(copies.map((copy) => copy.currentUses)).toEqual([2, 1, 1]);
  });

  it("gives one Hand slot to each of the first copies", () => {
    const copies = expandItemHoldingStack(
      storedStack({
        quantity: 3,
        equipSlots: ["HAND", "HAND"],
      }),
      { equipSlotTypes: ["HAND"] }
    );
    expect(slotState(copies)).toEqual([
      { equipSlots: ["HAND"], isEquipped: true },
      { equipSlots: ["HAND"], isEquipped: true },
      { equipSlots: [], isEquipped: false },
    ]);
  });

  it("gives a Body and Head suit one full set per copy", () => {
    const copies = expandItemHoldingStack(
      storedStack({
        quantity: 2,
        equipSlots: ["BODY", "HEAD", "BODY", "HEAD"],
      }),
      { equipSlotTypes: ["BODY", "HEAD"] }
    );
    expect(slotState(copies)).toEqual([
      { equipSlots: ["BODY", "HEAD"], isEquipped: true },
      { equipSlots: ["BODY", "HEAD"], isEquipped: true },
    ]);
  });

  it("gives leftover slots that do not make a full set to one more copy", () => {
    const copies = expandItemHoldingStack(
      storedStack({
        quantity: 3,
        equipSlots: ["BODY", "HEAD", "BODY"],
      }),
      { equipSlotTypes: ["BODY", "HEAD"] }
    );
    expect(slotState(copies)).toEqual([
      { equipSlots: ["BODY", "HEAD"], isEquipped: true },
      { equipSlots: ["BODY"], isEquipped: true },
      { equipSlots: [], isEquipped: false },
    ]);
  });

  it("assigns bot Hands and Body with the same full-set rule", () => {
    const copies = expandItemHoldingStack(
      storedStack({
        quantity: 3,
        itemLocation: botItemLocation("carried", "scout"),
        botEquipSlots: ["HAND", "HAND"],
      }),
      { equipSlotTypes: ["HAND"] }
    );
    expect(
      copies.map((copy) => ({
        botEquipSlots: copy.botEquipSlots,
        isEquipped: copy.isEquipped,
      }))
    ).toEqual([
      { botEquipSlots: ["HAND"], isEquipped: false },
      { botEquipSlots: ["HAND"], isEquipped: false },
      { botEquipSlots: [], isEquipped: false },
    ]);
  });

  it("gives one bot Body slot to each of the first copies", () => {
    const copies = expandItemHoldingStack(
      storedStack({
        quantity: 3,
        itemLocation: botItemLocation("carried", "scout"),
        botEquipSlots: ["BODY", "BODY"],
      }),
      { equipSlotTypes: ["BODY"] }
    );
    expect(copies.map((copy) => copy.botEquipSlots)).toEqual([
      ["BODY"],
      ["BODY"],
      [],
    ]);
  });

  it("counts a Body and Head suit on a bot by its Body slot", () => {
    const copies = expandItemHoldingStack(
      storedStack({
        quantity: 3,
        itemLocation: botItemLocation("carried", "scout"),
        botEquipSlots: ["BODY", "BODY"],
      }),
      { equipSlotTypes: ["BODY", "HEAD"] }
    );
    expect(copies.map((copy) => copy.botEquipSlots)).toEqual([
      ["BODY"],
      ["BODY"],
      [],
    ]);
  });

  it("still expands a holding whose item does not resolve", () => {
    const copies = expandItemHoldingStack(
      storedStack({
        quantity: 3,
        currentUses: 4,
        equipSlots: ["HAND", "BODY"],
        botEquipSlots: ["HAND"],
      }),
      null
    );
    expect(copies.map((copy) => copy.currentUses)).toEqual([2, 1, 1]);
    expect(copies.map((copy) => copy.equipSlots)).toEqual([
      ["HAND"],
      ["BODY"],
      [],
    ]);
    expect(copies.map((copy) => copy.botEquipSlots)).toEqual([
      ["HAND"],
      [],
      [],
    ]);
    expect(copies.map((copy) => copy.isEquipped)).toEqual([true, true, false]);
    expect(copies[0]?.id).toBe("hold-1");
  });
});

function slotState(copies: ItemHoldingCopy[]) {
  return copies.map((copy) => ({
    equipSlots: copy.equipSlots,
    isEquipped: copy.isEquipped,
  }));
}
