import { describe, expect, it } from "vitest";
import { levelUpGeneralSkillChoice } from "@/app/(pages)/home/characters/[id]/level-up/generalSkillRanks";

const BASE_LETTER_NAMES = [
  "Acrobatics",
  "Aim",
  "Driving",
  "General Knowledge",
  "GRID",
  "History",
  "Manipulation & Negotiation",
  "Mechanics",
  "Medicine",
  "Melee",
  "Performance",
  "Research",
  "Science",
  "Software",
  "Streetwise",
  "Survival",
] as const;

const BASE_LETTER_SKILLS = [
  "acrobatics",
  "aim",
  "driving",
  "generalKnowledge",
  "GRID",
  "history",
  "manipulationNegotiation",
  "mechanics",
  "medicine",
  "melee",
  "performance",
  "research",
  "science",
  "software",
  "streetwise",
  "survival",
] as const;

describe("levelUpGeneralSkillChoice", () => {
  it("returns the sixteen general skills in base-letter order", () => {
    const { rows } = levelUpGeneralSkillChoice({}, "");

    expect(rows).toHaveLength(16);
    expect(rows.map((row) => row.name)).toEqual([...BASE_LETTER_NAMES]);
    expect(rows.map((row) => row.skill)).toEqual([...BASE_LETTER_SKILLS]);
    expect(rows.map((row) => row.name).slice(3, 6)).toEqual([
      "General Knowledge",
      "GRID",
      "History",
    ]);
  });

  it("shows a stored rank of 0 and lets the Owner choose it", () => {
    const { rows } = levelUpGeneralSkillChoice({ acrobatics: 0 }, "");

    expect(rows.find((row) => row.name === "Acrobatics")).toMatchObject({
      skill: "acrobatics",
      rank: 0,
      choosable: true,
      hint: null,
    });
  });

  it("lets the Owner choose a stored rank of 4", () => {
    const { rows } = levelUpGeneralSkillChoice({ aim: 4 }, "");

    expect(rows.find((row) => row.name === "Aim")).toMatchObject({
      skill: "aim",
      rank: 4,
      choosable: true,
      hint: null,
    });
  });

  it("keeps a stored rank of 5 on the list, not choosable, with the cap hint", () => {
    const { rows } = levelUpGeneralSkillChoice({ GRID: 5 }, "");

    expect(rows.find((row) => row.name === "GRID")).toEqual({
      skill: "GRID",
      name: "GRID",
      rank: 5,
      choosable: false,
      hint: "(cannot go above 5)",
    });
  });

  it("returns a restored skill below 5 as the choice", () => {
    const { choice } = levelUpGeneralSkillChoice({ melee: 3 }, "melee");

    expect(choice).toBe("melee");
  });

  it("clears a restored skill that is already at 5", () => {
    const { choice, rows } = levelUpGeneralSkillChoice(
      { science: 5 },
      "science"
    );

    expect(choice).toBe("");
    expect(rows.find((row) => row.skill === "science")).toMatchObject({
      choosable: false,
      hint: "(cannot go above 5)",
    });
  });

  it("reads a missing rank as 0", () => {
    const { rows } = levelUpGeneralSkillChoice({ aim: 2 }, "");

    expect(rows.find((row) => row.name === "Medicine")).toMatchObject({
      skill: "medicine",
      rank: 0,
      choosable: true,
      hint: null,
    });
  });
});
