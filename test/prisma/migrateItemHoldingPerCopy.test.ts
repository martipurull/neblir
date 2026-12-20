import { describe, expect, it } from "vitest";
import {
  assertExpectedDatabase,
  databaseNameFromMongoUri,
  planItemHoldingExpansions,
} from "../../prisma/scripts/migrateItemHoldingPerCopy";

describe("database name refusal", () => {
  it("reads the database named in MONGODB_URI", () => {
    expect(
      databaseNameFromMongoUri(
        "mongodb://localhost:27017/neblir-rehearsal?replicaSet=rs0"
      )
    ).toBe("neblir-rehearsal");
  });

  it("refuses when --expect-db does not equal the database in MONGODB_URI", () => {
    expect(() =>
      assertExpectedDatabase({
        mongoUri: "mongodb://localhost:27017/neblir-rehearsal?replicaSet=rs0",
        expectDb: "neblir-dev",
      })
    ).toThrow(/neblir-rehearsal/);
  });

  it("refuses when --expect-db is missing", () => {
    expect(() =>
      assertExpectedDatabase({
        mongoUri: "mongodb://localhost:27017/neblir-rehearsal?replicaSet=rs0",
        expectDb: undefined,
      })
    ).toThrow(/--expect-db/);
  });

  it("refuses a URI with no database name", () => {
    expect(() =>
      databaseNameFromMongoUri("mongodb://localhost:27017/?replicaSet=rs0")
    ).toThrow(/database/i);
  });
});

describe("stack expansion handoff", () => {
  it("expands a stack of 5 with a charge pool of 6 into copies 2, 1, 1, 1, 1", () => {
    const plan = planItemHoldingExpansions({
      holdings: [
        {
          id: "hold-1",
          characterId: "char-1",
          sourceType: "GLOBAL_ITEM",
          itemId: "grenade",
          quantity: 5,
          currentUses: 6,
          equipSlots: [],
          botEquipSlots: [],
          customName: null,
          status: "FUNCTIONAL",
          itemLocation: "carried",
          stashGameId: null,
        },
      ],
      resolveItem: () => ({ equipSlotTypes: ["HAND"], maxUses: 6 }),
    });

    expect(plan.stacks).toHaveLength(1);
    expect(plan.stacks[0]?.copies.map((copy) => copy.currentUses)).toEqual([
      2, 1, 1, 1, 1,
    ]);
    expect(plan.stacks[0]?.copies[0]?.id).toBe("hold-1");
    expect(plan.stacks[0]?.copies).toHaveLength(5);
    expect(plan.stacks[0]?.copies.every((copy) => copy.quantity === 1)).toBe(
      true
    );
  });

  it("skips a holding already at quantity 1", () => {
    const plan = planItemHoldingExpansions({
      holdings: [
        {
          id: "hold-1",
          characterId: "char-1",
          sourceType: "GLOBAL_ITEM",
          itemId: "grenade",
          quantity: 1,
          currentUses: 3,
          equipSlots: [],
          botEquipSlots: [],
          customName: null,
          status: "FUNCTIONAL",
          itemLocation: "carried",
          stashGameId: null,
        },
      ],
      resolveItem: () => ({ equipSlotTypes: [], maxUses: 3 }),
    });

    expect(plan.stacks).toHaveLength(0);
    expect(plan.holdingsScanned).toBe(1);
  });
});
