import { describe, expect, it } from "vitest";
import {
  botItemLocation,
  vehicleCargoItemLocation,
  vehicleMountedItemLocation,
} from "@/app/lib/constants/inventory";
import {
  copiesForCount,
  copyChargeLabel,
  copyCountForStack,
  expandItemHoldingStack,
  holdingsShareStack,
  ItemHoldingCountError,
  itemHoldingStackKey,
  parseItemHoldingCountInput,
  projectInventoryStackRows,
  projectStackPickerChoices,
  readInventoryStackOpen,
  stackSizeForCopy,
  tryCopiesForCount,
  writeInventoryStackOpen,
  type InventoryStackOpenStorage,
  type ItemHoldingCopy,
  type ItemHoldingLayoutMember,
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

  it("never stacks copies mounted on one vehicle or installed in one bot", () => {
    const mounted = vehicleMountedItemLocation("rover");
    expect(
      holdingsShareStack(
        member({ id: "a", itemLocation: mounted }),
        member({ id: "b", itemLocation: mounted })
      )
    ).toBe(false);
    const installed = botItemLocation("installed", "scout");
    expect(
      holdingsShareStack(
        member({ id: "a", itemLocation: installed }),
        member({ id: "b", itemLocation: installed })
      )
    ).toBe(false);
  });
});

describe("stackSizeForCopy", () => {
  const holdings = [
    member({ id: "a" }),
    member({ id: "b" }),
    member({ id: "c", itemLocation: "Indira's Flat" }),
    member({ id: "d", equipSlots: ["HAND"] }),
  ];

  it("counts the opened copy and every copy that shares its Stack", () => {
    expect(stackSizeForCopy("a", holdings)).toBe(2);
    expect(stackSizeForCopy("c", holdings)).toBe(1);
  });

  it("counts an equipped copy alone", () => {
    expect(stackSizeForCopy("d", holdings)).toBe(1);
  });

  it("is 0 when the copy is no longer held", () => {
    expect(stackSizeForCopy("gone", holdings)).toBe(0);
  });
});

describe("copyCountForStack", () => {
  it("reads a typed count up to the Stack size", () => {
    expect(copyCountForStack("2", 5)).toBe(2);
    expect(copyCountForStack("5", 5)).toBe(5);
  });

  it("caps the count at the Stack size and at 99", () => {
    expect(copyCountForStack("8", 5)).toBe(5);
    expect(copyCountForStack("150", 120)).toBe(99);
  });

  it("falls back to 1 for an empty, zero, or unreadable count", () => {
    expect(copyCountForStack("", 5)).toBe(1);
    expect(copyCountForStack("0", 5)).toBe(1);
    expect(copyCountForStack("abc", 5)).toBe(1);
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

describe("tryCopiesForCount", () => {
  const stack = [member({ id: "b" }), member({ id: "a" })];

  it("returns the copies in copy order", () => {
    const result = tryCopiesForCount({
      openedId: "b",
      holdings: stack,
      count: 2,
    });
    expect(result.ok && result.copies.map((holding) => holding.id)).toEqual([
      "b",
      "a",
    ]);
  });

  it("returns the refusal message instead of throwing", () => {
    expect(
      tryCopiesForCount({ openedId: "a", holdings: stack, count: 3 })
    ).toEqual({ ok: false, message: "Count is larger than this Stack" });
    expect(
      tryCopiesForCount({ openedId: "gone", holdings: stack, count: 1 })
    ).toEqual({
      ok: false,
      message: "That copy is no longer in this inventory",
    });
  });
});

describe("copyChargeLabel", () => {
  it("shows a copy's charges against the item's max uses", () => {
    expect(copyChargeLabel({ currentUses: 2, item: { maxUses: 5 } })).toBe(
      "2 / 5"
    );
  });

  it("counts missing charges as 0", () => {
    expect(copyChargeLabel({ currentUses: null, item: { maxUses: 3 } })).toBe(
      "0 / 3"
    );
  });

  it("has no label for an item without max uses", () => {
    expect(copyChargeLabel({ currentUses: 2, item: { maxUses: null } })).toBe(
      null
    );
    expect(copyChargeLabel({ currentUses: 2, item: null })).toBe(null);
  });
});

describe("parseItemHoldingCountInput", () => {
  it("reads a typed count from 1 to 99", () => {
    expect(parseItemHoldingCountInput("5")).toBe(5);
    expect(parseItemHoldingCountInput("99")).toBe(99);
  });

  it("caps a count above 99 at 99", () => {
    expect(parseItemHoldingCountInput("100")).toBe(99);
    expect(parseItemHoldingCountInput("999")).toBe(99);
  });

  it("falls back to 1 for an empty, zero, negative, or non-numeric count", () => {
    expect(parseItemHoldingCountInput("")).toBe(1);
    expect(parseItemHoldingCountInput("0")).toBe(1);
    expect(parseItemHoldingCountInput("-3")).toBe(1);
    expect(parseItemHoldingCountInput("abc")).toBe(1);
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

function layoutHolding(
  partial: Partial<ItemHoldingLayoutMember> &
    Pick<ItemHoldingLayoutMember, "id">
): ItemHoldingLayoutMember {
  return {
    ...member(partial),
    item: { name: "Grenade", weight: 1, equipSlotTypes: [] },
    ...partial,
  };
}

function memoryStorage(): InventoryStackOpenStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe("projectInventoryStackRows", () => {
  it("groups two identical carried copies into one closed Stack with Qty 2", () => {
    const rows = projectInventoryStackRows([
      layoutHolding({ id: "b" }),
      layoutHolding({ id: "a" }),
    ]);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: "stack",
      holdingCount: 2,
      open: false,
    });
  });

  it("shows a single copy as a plain holding row", () => {
    const rows = projectInventoryStackRows([layoutHolding({ id: "solo" })]);
    expect(rows).toEqual([
      { kind: "holding", holding: expect.objectContaining({ id: "solo" }) },
    ]);
  });

  it("keeps an equipped, damaged, or nicknamed copy outside the Stack", () => {
    const rows = projectInventoryStackRows([
      layoutHolding({ id: "plain-b" }),
      layoutHolding({ id: "plain-a" }),
      layoutHolding({ id: "worn", equipSlots: ["HAND"] }),
      layoutHolding({ id: "broken", status: "BROKEN" }),
      layoutHolding({ id: "lucky", customName: "Lucky" }),
    ]);

    expect(
      rows.map((row) =>
        row.kind === "stack"
          ? { kind: "stack", ids: row.holdings.map((holding) => holding.id) }
          : { kind: "holding", id: row.holding.id }
      )
    ).toEqual([
      { kind: "holding", id: "broken" },
      { kind: "stack", ids: ["plain-a", "plain-b"] },
      { kind: "holding", id: "worn" },
      { kind: "holding", id: "lucky" },
    ]);
  });

  it("keeps copies whose only difference is charges in one Stack", () => {
    const rows = projectInventoryStackRows([
      layoutHolding({ id: "full", currentUses: 6 }),
      layoutHolding({ id: "half", currentUses: 2 }),
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "stack", holdingCount: 2 });
  });

  it("lists Stack copies oldest first and sorts rows alphabetically", () => {
    const rows = projectInventoryStackRows([
      layoutHolding({
        id: "zinc-b",
        itemId: "zinc",
        item: { name: "Zinc", weight: 1 },
      }),
      layoutHolding({
        id: "apple",
        itemId: "apple",
        item: { name: "Apple", weight: 1 },
      }),
      layoutHolding({
        id: "zinc-a",
        itemId: "zinc",
        item: { name: "Zinc", weight: 1 },
      }),
    ]);

    expect(rows.map((row) => row.kind)).toEqual(["holding", "stack"]);
    expect(rows[0]).toMatchObject({
      kind: "holding",
      holding: { id: "apple" },
    });
    expect(rows[1]).toMatchObject({
      kind: "stack",
      holdings: [{ id: "zinc-a" }, { id: "zinc-b" }],
    });
  });

  it("shows the total weight of a closed Stack, with worn-gear half weight per copy", () => {
    const rows = projectInventoryStackRows([
      layoutHolding({
        id: "hat-a",
        item: { name: "Hat", weight: 2, equipSlotTypes: ["HEAD"] },
      }),
      layoutHolding({
        id: "hat-b",
        item: { name: "Hat", weight: 2, equipSlotTypes: ["HEAD"] },
      }),
    ]);
    expect(rows[0]).toMatchObject({
      kind: "stack",
      totalWeightKg: 4,
    });
  });

  it("opens a Stack when that key is remembered open", () => {
    const copies = [layoutHolding({ id: "a" }), layoutHolding({ id: "b" })];
    const stackKey = itemHoldingStackKey(copies[0]!);
    const rows = projectInventoryStackRows(copies, {
      openByKey: { [stackKey]: true },
    });
    expect(rows[0]).toMatchObject({ kind: "stack", open: true, stackKey });
  });

  it("groups Stash copies by the drawer fold", () => {
    const rows = projectInventoryStackRows([
      layoutHolding({ id: "b", itemLocation: "Indira's Flat" }),
      layoutHolding({ id: "a", itemLocation: "indira flat" }),
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: "stack",
      holdingCount: 2,
      holdings: [{ id: "a" }, { id: "b" }],
    });
  });

  it("stacks copies in one vehicle's cargo and keeps another vehicle's cargo apart", () => {
    const rows = projectInventoryStackRows([
      layoutHolding({
        id: "c",
        itemLocation: vehicleCargoItemLocation("bike"),
      }),
      layoutHolding({
        id: "b",
        itemLocation: vehicleCargoItemLocation("rover"),
      }),
      layoutHolding({
        id: "a",
        itemLocation: vehicleCargoItemLocation("rover"),
      }),
    ]);

    expect(
      rows.map((row) =>
        row.kind === "stack"
          ? { kind: "stack", ids: row.holdings.map((holding) => holding.id) }
          : { kind: "holding", id: row.holding.id }
      )
    ).toEqual([
      { kind: "stack", ids: ["a", "b"] },
      { kind: "holding", id: "c" },
    ]);
  });

  it("stacks bot cargo and bot-carried copies apart, with a bot-equipped copy as its own row", () => {
    const rows = projectInventoryStackRows([
      layoutHolding({
        id: "c",
        itemLocation: botItemLocation("cargo", "scout"),
      }),
      layoutHolding({
        id: "a",
        itemLocation: botItemLocation("cargo", "scout"),
      }),
      layoutHolding({
        id: "e",
        itemLocation: botItemLocation("carried", "scout"),
      }),
      layoutHolding({
        id: "d",
        itemLocation: botItemLocation("carried", "scout"),
      }),
      layoutHolding({
        id: "b",
        itemLocation: botItemLocation("carried", "scout"),
        botEquipSlots: ["HAND"],
      }),
    ]);

    expect(
      rows.map((row) =>
        row.kind === "stack"
          ? { kind: "stack", ids: row.holdings.map((holding) => holding.id) }
          : { kind: "holding", id: row.holding.id }
      )
    ).toEqual([
      { kind: "stack", ids: ["a", "c"] },
      { kind: "holding", id: "b" },
      { kind: "stack", ids: ["d", "e"] },
    ]);
  });

  it("never stacks mounted or bot-installed copies", () => {
    const mounted = projectInventoryStackRows([
      layoutHolding({
        id: "mount-b",
        itemLocation: vehicleMountedItemLocation("bike"),
      }),
      layoutHolding({
        id: "mount-a",
        itemLocation: vehicleMountedItemLocation("bike"),
      }),
    ]);
    expect(mounted.map((row) => row.kind)).toEqual(["holding", "holding"]);

    const installed = projectInventoryStackRows([
      layoutHolding({
        id: "install-b",
        itemLocation: botItemLocation("installed", "scout"),
      }),
      layoutHolding({
        id: "install-a",
        itemLocation: botItemLocation("installed", "scout"),
      }),
    ]);
    expect(installed.map((row) => row.kind)).toEqual(["holding", "holding"]);
  });
});

describe("projectStackPickerChoices", () => {
  it("shows one option per Stack labelled with its count and acts on the oldest copy", () => {
    const choices = projectStackPickerChoices([
      layoutHolding({ id: "c" }),
      layoutHolding({ id: "a" }),
      layoutHolding({ id: "b" }),
    ]);
    expect(choices).toEqual([
      {
        holding: layoutHolding({ id: "a" }),
        label: "Grenade (3)",
      },
    ]);
  });

  it("shows a single copy as its own option", () => {
    const choices = projectStackPickerChoices([
      layoutHolding({
        id: "solo",
        itemId: "pistol",
        item: { name: "Pistol", weight: 1, equipSlotTypes: ["HAND"] },
      }),
    ]);
    expect(choices).toEqual([
      {
        holding: layoutHolding({
          id: "solo",
          itemId: "pistol",
          item: { name: "Pistol", weight: 1, equipSlotTypes: ["HAND"] },
        }),
        label: "Pistol",
      },
    ]);
  });
});

describe("inventory Stack memory", () => {
  it("remembers an open Stack for this character and not for another", () => {
    const storage = memoryStorage();
    const stackKey = itemHoldingStackKey(layoutHolding({ id: "a" }));

    writeInventoryStackOpen(storage, "ada", stackKey, true);

    expect(readInventoryStackOpen(storage, "ada")).toEqual({
      [stackKey]: true,
    });
    expect(readInventoryStackOpen(storage, "bea")).toEqual({});
  });
});
