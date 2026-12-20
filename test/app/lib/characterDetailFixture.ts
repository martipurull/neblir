import type { CharacterDetail } from "@/app/lib/types/character";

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

/** Minimal character sheet for combat and weapon-option tests. */
export function makeCharacter(
  overrides: Partial<CharacterDetail> = {}
): CharacterDetail {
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
    inventory: [],
    ...overrides,
  };
}
