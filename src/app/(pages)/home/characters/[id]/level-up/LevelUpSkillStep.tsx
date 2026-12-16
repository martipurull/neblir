import type { UseFormReturn } from "react-hook-form";
import { Button } from "@/app/components/shared/Button";
import type { LevelUpGeneralSkillChoice } from "./generalSkillRanks";
import type { LevelUpFormValues } from "./types";

function skillRankRowVariant(choosable: boolean, selected: boolean) {
  if (!choosable) return "lightSkillRankRowCapped" as const;
  if (selected) return "lightSkillRankRowSelected" as const;
  return "lightSkillRankRow" as const;
}

type Props = {
  form: UseFormReturn<LevelUpFormValues>;
  targetLevel: number;
  skills: LevelUpGeneralSkillChoice;
};

export function LevelUpSkillStep({ form, targetLevel, skills }: Props) {
  return (
    <div className="space-y-4">
      <p id="level-up-skill-prompt" className="text-sm text-black/70">
        Choose one learned skill to improve by +1 at level {targetLevel}.
      </p>
      <div
        role="radiogroup"
        aria-labelledby="level-up-skill-prompt"
        className="divide-y divide-black/15 overflow-hidden rounded border border-black/20"
      >
        {skills.rows.map((row) => {
          const selected = skills.choice === row.skill;
          return (
            <Button
              key={row.skill}
              type="button"
              variant={skillRankRowVariant(row.choosable, selected)}
              fullWidth={false}
              role="radio"
              aria-checked={selected}
              disabled={!row.choosable}
              onClick={() => {
                form.setValue("skillImprovement", row.skill, {
                  shouldDirty: true,
                });
                form.clearErrors("skillImprovement");
              }}
            >
              <span>
                {row.name}
                {row.hint ? (
                  <span className="ml-2 text-[10px] font-normal uppercase tracking-wide">
                    {row.hint}
                  </span>
                ) : null}
              </span>
              <span className="shrink-0 font-medium tabular-nums">
                {row.rank}
              </span>
            </Button>
          );
        })}
      </div>
      {form.formState.errors.skillImprovement?.message && (
        <p className="text-sm text-neblirDanger-600" role="alert">
          {form.formState.errors.skillImprovement.message}
        </p>
      )}
    </div>
  );
}
