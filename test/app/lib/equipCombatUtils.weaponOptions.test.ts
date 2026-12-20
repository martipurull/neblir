import { describe, expect, it } from "vitest";
import type { CharacterDetail, ItemCharacter } from "@/app/lib/types/character";
import { getAttackModifierArrays } from "@/app/lib/equipCombatUtils";

const baseAttributes = {
  intelligence: { investigation: 1, memory: 1, deduction: 1 },
  wisdom: { sense: 1, perception: 1, insight: 1 },
  personality: { persuasion: 1, deception: 1, mentality: 1 },
  strength: { athletics: 1, resilience: 1, bruteForce: 1 },
  dexterity: { manual: 1, stealth: 1, agility: 1 },
  constitution: {
    resistanceInternal: 1,
    resistanceExternal: 1,
    stamina: 1,
  },
};

function makeCharacter(inventory: ItemCharacter[]): CharacterDetail {
  return {
    id: "char-1",
    generalInformation: {
      name: "Nova",
      surname: "Voss",
      age: 28,
      religion: "ATHEIST",
      profession: "Scout",
      race: "HUMAN",
      birthplace: "Orbit",
      level: 1,
      height: 170,
      weight: 70,
    },
    health: {
      innatePhysicalHealth: 6,
      rolledPhysicalHealth: 10,
      maxPhysicalHealth: 16,
      currentPhysicalHealth: 16,
      seriousPhysicalInjuries: 0,
      innateMentalHealth: 6,
      rolledMentalHealth: 10,
      maxMentalHealth: 16,
      currentMentalHealth: 16,
      seriousTrauma: 0,
      status: "ALIVE",
    },
    combatInformation: {
      initiativeMod: 2,
      speed: 12,
      reactionsPerRound: 1,
      reactionsRemaining: 1,
      armourMod: 0,
      armourMaxHP: 0,
      armourCurrentHP: 0,
      rangeAttackMod: 1,
      meleeAttackMod: 1,
      throwAttackMod: 1,
      rangeDefenceMod: 1,
      meleeDefenceMod: 1,
    },
    innateAttributes: baseAttributes,
    learnedSkills: {
      generalSkills: {
        mechanics: 0,
        software: 0,
        generalKnowledge: 0,
        history: 0,
        driving: 0,
        acrobatics: 0,
        aim: 0,
        melee: 0,
        GRID: 0,
        research: 0,
        medicine: 0,
        science: 0,
        survival: 0,
        streetwise: 0,
        performance: 0,
        manipulationNegotiation: 0,
      },
      specialSkills: [],
    },
    features: [],
    inventory,
  };
}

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
    const character = makeCharacter([
      gun({ id: "gun-b", currentUses: 6 }),
      gun({ id: "gun-a", currentUses: 4 }),
    ]);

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
