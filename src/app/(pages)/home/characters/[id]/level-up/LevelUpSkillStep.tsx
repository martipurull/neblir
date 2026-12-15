import type { UseFormReturn } from "react-hook-form";
import { Button } from "@/app/components/shared/Button";
import type { LevelUpGeneralSkillRow } from "./generalSkillRanks";
import type { LevelUpFormValues } from "./types";

type Props = {
  form: UseFormReturn<LevelUpFormValues>;
  targetLevel: number;
  rows: LevelUpGeneralSkillRow[];
  selectedSkill: LevelUpFormValues["skillImprovement"];
};

export function LevelUpSkillStep({
  form,
  targetLevel,
  rows,
  selectedSkill,
}: Props) {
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
        {rows.map((row) => {
          const selected = selectedSkill === row.skill;
          return (
            <Button
              key={row.skill}
              type="button"
              variant="lightSkillDiceRow"
              fullWidth={false}
              role="radio"
              aria-checked={selected}
              disabled={!row.choosable}
              className={`w-full ${
                row.choosable ? "hover:bg-black/5" : "cursor-not-allowed"
              } ${selected ? "bg-customPrimary/15" : ""}`}
              onClick={() => {
                form.setValue("skillImprovement", row.skill, {
                  shouldDirty: true,
                });
                form.clearErrors("skillImprovement");
              }}
            >
              <span className={row.choosable ? "text-black" : "text-black/40"}>
                {row.name}
                {row.hint ? (
                  <span className="ml-2 text-[10px] font-normal uppercase tracking-wide text-black/40">
                    {row.hint}
                  </span>
                ) : null}
              </span>
              <span
                className={`shrink-0 tabular-nums font-medium ${
                  row.choosable ? "text-black" : "text-black/40"
                }`}
              >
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
