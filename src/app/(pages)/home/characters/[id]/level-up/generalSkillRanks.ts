import type { LevelUpGeneralSkill } from "@/app/lib/levelUpPaths";
import { GENERAL_SKILL_OPTIONS } from "./constants";
import type { LevelUpFormValues } from "./types";

const GENERAL_SKILL_CAP = 5;
const AT_CAP_HINT = "(cannot go above 5)";

type LevelUpGeneralSkillRow = {
  skill: LevelUpGeneralSkill;
  name: string;
  rank: number;
  choosable: boolean;
  hint: string | null;
};

export type LevelUpGeneralSkillChoice = {
  rows: LevelUpGeneralSkillRow[];
  choice: LevelUpGeneralSkill | "";
};

export function levelUpGeneralSkillChoice(
  ranks: Partial<Record<LevelUpGeneralSkill, number>>,
  currentChoice: LevelUpFormValues["skillImprovement"]
): LevelUpGeneralSkillChoice {
  const rows = GENERAL_SKILL_OPTIONS.map((option) => {
    const rank = ranks[option.value] ?? 0;
    const choosable = rank < GENERAL_SKILL_CAP;
    return {
      skill: option.value,
      name: option.label,
      rank,
      choosable,
      hint: choosable ? null : AT_CAP_HINT,
    };
  }).sort((left, right) =>
    left.name.localeCompare(right.name, undefined, { sensitivity: "base" })
  );

  const current = rows.find((row) => row.skill === currentChoice);
  return {
    rows,
    choice: current?.choosable ? current.skill : "",
  };
}
