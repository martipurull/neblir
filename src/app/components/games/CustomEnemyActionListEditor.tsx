"use client";

import { Button } from "@/app/components/shared/Button";
import { FieldLabel } from "@/app/components/shared/FieldLabel";
import { ModalNumberField } from "@/app/components/games/shared/ModalNumberField";
import { RichTextField } from "@/app/components/shared/RichTextField";
import {
  SelectDropdown,
  type SelectDropdownOption,
} from "@/app/components/shared/SelectDropdown";
import { TextField } from "@/app/components/shared/TextField";
import { formatStoredToken } from "@/app/lib/formatStoredToken";
import type { CustomEnemyActionDraft } from "@/app/components/games/useCreateCustomEnemyModal";
import { weaponDamageTypeSchema } from "@/app/lib/types/item";

const DAMAGE_TYPE_OPTIONS: SelectDropdownOption[] = [
  { value: "", label: "None" },
  ...weaponDamageTypeSchema.options.map((v) => ({
    value: v,
    label: formatStoredToken(v),
  })),
];

type WhichList = "actions" | "additionalActions";

type CustomEnemyActionListEditorProps = {
  which: WhichList;
  title: string;
  hint?: string;
  rows: CustomEnemyActionDraft[];
  disabled: boolean;
  onAdd: () => void;
  onRemove: (clientId: string) => void;
  onChange: (
    clientId: string,
    field: Exclude<keyof CustomEnemyActionDraft, "clientId">,
    value: string
  ) => void;
};

export function CustomEnemyActionListEditor({
  which,
  title,
  hint,
  rows,
  disabled,
  onAdd,
  onRemove,
  onChange,
}: CustomEnemyActionListEditorProps) {
  return (
    <section>
      <div className="mb-3">
        <div>
          <h3 className="text-sm font-semibold text-white/90">{title}</h3>
          {hint ? <p className="mt-0.5 text-xs text-white/55">{hint}</p> : null}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-white/60">
          None yet. Use the button above to add one.
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row, index) => {
            const prefix = `${which}-${row.clientId}`;
            return (
              <li
                key={row.clientId}
                className="rounded border border-white/20 bg-black/25 p-3"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-white/70">
                    {which === "actions" ? "Action" : "Additional"} {index + 1}
                  </span>
                  <Button
                    type="button"
                    variant="semanticDangerOutline"
                    fullWidth={false}
                    disabled={disabled}
                    className="!px-2 !py-1 !text-xs"
                    onClick={() => onRemove(row.clientId)}
                  >
                    Remove
                  </Button>
                </div>
                <div className="space-y-2">
                  <div>
                    <FieldLabel
                      id={`${prefix}-name`}
                      label="Action name"
                      required
                    />
                    <TextField
                      id={`${prefix}-name`}
                      type="text"
                      variant="dark"
                      value={row.name}
                      onChange={(e) =>
                        onChange(row.clientId, "name", e.target.value)
                      }
                      disabled={disabled}
                      placeholder="e.g. Bite"
                    />
                  </div>
                  <div>
                    <FieldLabel
                      id={`${prefix}-description`}
                      label="Description"
                    />
                    <RichTextField
                      id={`${prefix}-description`}
                      variant="dark"
                      value={row.description}
                      onChange={(value) =>
                        onChange(row.clientId, "description", value)
                      }
                      onBlur={() => {}}
                      minHeightClass="min-h-[7rem]"
                      disabled={disabled}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <ModalNumberField
                      id={`${prefix}-to-hit-dice-count`}
                      label="# d10 to hit"
                      value={row.numberOfDiceToHit}
                      onChange={(v) =>
                        onChange(row.clientId, "numberOfDiceToHit", v)
                      }
                      disabled={disabled}
                      required={false}
                      min={1}
                      step={1}
                    />
                    <ModalNumberField
                      id={`${prefix}-damage-dice-count`}
                      label="# damage dice"
                      value={row.numberOfDamageDice}
                      onChange={(v) =>
                        onChange(row.clientId, "numberOfDamageDice", v)
                      }
                      disabled={disabled}
                      required={false}
                      min={1}
                      step={1}
                    />
                  </div>
                  <p className="text-xs text-white/55">
                    To-hit rolls always use d10, so only the number of d10 is
                    needed.
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <ModalNumberField
                      id={`${prefix}-damage-die-size`}
                      label="Damage die size"
                      value={row.damageDiceType}
                      onChange={(v) =>
                        onChange(row.clientId, "damageDiceType", v)
                      }
                      disabled={disabled}
                      required={false}
                      min={1}
                      placeholder="e.g. 6 for d6"
                      step={1}
                    />
                  </div>
                  <SelectDropdown
                    id={`${prefix}-damage`}
                    label="Damage type"
                    surface="modal"
                    placeholder="None"
                    value={row.damageType}
                    options={DAMAGE_TYPE_OPTIONS}
                    disabled={disabled}
                    onChange={(v) => onChange(row.clientId, "damageType", v)}
                  />
                  <div>
                    <FieldLabel id={`${prefix}-notes`} label="Action notes" />
                    <RichTextField
                      id={`${prefix}-notes`}
                      variant="dark"
                      value={row.notes}
                      onChange={(value) =>
                        onChange(row.clientId, "notes", value)
                      }
                      onBlur={() => {}}
                      minHeightClass="min-h-[7rem]"
                      disabled={disabled}
                    />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-3">
        <Button
          type="button"
          variant="secondaryOutlineXs"
          fullWidth
          disabled={disabled}
          className="sm:!w-auto"
          onClick={onAdd}
        >
          Add {which === "actions" ? "action" : "additional action"}
        </Button>
      </div>
    </section>
  );
}
