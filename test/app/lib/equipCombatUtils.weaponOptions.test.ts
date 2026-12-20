import { describe, expect, it } from "vitest";
import type { ItemCharacter } from "@/app/lib/types/character";
import { getAttackModifierArrays } from "@/app/lib/equipCombatUtils";
import { makeCharacter } from "./characterDetailFixture";

function gun(args: { id: string; currentUses: number }): ItemCharacter {
  return {
    id: args.id,
    characterId: "char-1",
    sourceType: "GLOBAL_ITEM",
    itemId: "siike-gun",
    quantity: 1,
    currentUses: args.currentUses,
    isEquipped: true,
    equipSlots: ["HAND"],
    customName: null,
    status: "FUNCTIONAL",
    itemLocation: "carried",
    item: {
      name: "Siike Gun",
      attackRoll: ["RANGE"],
      maxUses: 6,
      damage: { numberOfDice: 2, diceType: 6, damageType: ["BULLET"] },
    },
  };
}

describe("getAttackModifierArrays", () => {
  it("gives each equipped copy its own option and holding id", () => {
    const character = makeCharacter({
      inventory: [
        gun({ id: "gun-b", currentUses: 6 }),
        gun({ id: "gun-a", currentUses: 4 }),
      ],
    });

    const range = getAttackModifierArrays(character).range.filter(
      (option) => option.itemCharacterId != null
    );
    expect(range.map((option) => option.weaponName)).toEqual([
      "Siike Gun 2 (6/6)",
      "Siike Gun 1 (4/6)",
    ]);
    expect(range.map((option) => option.itemCharacterId)).toEqual([
      "gun-b",
      "gun-a",
    ]);
  });
});
