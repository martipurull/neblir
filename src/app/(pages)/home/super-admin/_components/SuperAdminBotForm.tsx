"use client";

import { Button } from "@/app/components/shared/Button";
import { ErrorState } from "@/app/components/shared/ErrorState";
import { InfoCard } from "@/app/components/shared/InfoCard";
import { LoadingState } from "@/app/components/shared/LoadingState";
import { NumberInput } from "@/app/components/shared/NumberInput";
import { RangeSlider } from "@/app/components/shared/RangeSlider";
import { SelectDropdown } from "@/app/components/shared/SelectDropdown";
import {
  BOT_COMBAT_LABELS,
  BOT_COMBAT_VALUE_MAX,
  BOT_COMBAT_VALUE_MIN,
  BOT_COMBAT_VALUES,
  botReactionCapLabel,
  DEFAULT_BOT_COMBAT_STATS,
  readBotCombatStats,
  type BotCombatStats,
  type BotCombatValue,
} from "@/app/lib/botCombat";
import { botOpenEndedStatLabel } from "@/app/lib/botFieldLabels";
import {
  BOT_TEMPLATE_TRACK_FIELDS,
  DEFAULT_BOT_TRACK_STATS,
  readBotTrackStats,
  type BotTrackStatKey,
  type BotTrackStats,
} from "@/app/lib/botTracks";
import {
  botSchema,
  botUpdateSchema,
  type BotAccessType,
  type OfficialBot,
} from "@/app/lib/types/bot";
import { getCatalogueBot } from "@/lib/api/bots";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import {
  Controller,
  FormProvider,
  useForm,
  useFormContext,
  useWatch,
} from "react-hook-form";
import useSWR from "swr";
import {
  parseCreatedCatalogueId,
  superAdminCatalogueCreatedHref,
} from "../_utils/superAdminCatalogueCreated";
import { SuperAdminCatalogueDomainNav } from "./SuperAdminCatalogueDomainNav";
import { SuperAdminCatalogueImageBlock } from "./SuperAdminCatalogueImageBlock";
import { SuperAdminSectionShell } from "./SuperAdminSectionShell";
import { BotActionListEditor } from "@/app/components/character/BotActionListEditor";
import { optionalStoredRichHtml } from "@/app/lib/tiptap/richText";
import type { BotAction } from "@/app/lib/types/botAction";
import {
  SuperAdminLabeledField,
  SuperAdminRichTextField,
} from "./superAdminFormPrimitives";

type BotFormValues = {
  accessType: BotAccessType;
  name: string;
  imageKey: string;
  description: string;
  confCost: number;
  usage: string;
  notes: string;
  maxHp: number;
  maxCargoWeightKg?: number;
  maxInstalledItems?: number;
  speed: number;
  maxCarryWeight: number;
  heightMetres?: number;
  weight?: number;
} & BotTrackStats &
  BotCombatStats;

const accessOptions = [
  { value: "PLAYER", label: "Player" },
  { value: "GAME_MASTER", label: "Game master" },
];

function OfficialBotRangeField({
  name,
  label,
  min,
  max,
}: {
  name: BotTrackStatKey | BotCombatValue;
  label: string;
  min: number;
  max: number;
}) {
  const { control } = useFormContext<BotFormValues>();
  return (
    <Controller
      name={name}
      control={control}
      render={({ field }) => (
        <RangeSlider
          id={`official-bot-${name}`}
          label={label}
          value={typeof field.value === "number" ? field.value : min}
          allowedMin={min}
          allowedMax={max}
          onChange={field.onChange}
        />
      )}
    />
  );
}

function createDefaults(): BotFormValues {
  return {
    accessType: "PLAYER",
    name: "",
    imageKey: "",
    description: "",
    confCost: 0,
    usage: "",
    notes: "",
    maxHp: 1,
    maxCargoWeightKg: undefined,
    maxInstalledItems: undefined,
    speed: 0,
    maxCarryWeight: 0,
    heightMetres: undefined,
    weight: undefined,
    ...DEFAULT_BOT_TRACK_STATS,
    ...DEFAULT_BOT_COMBAT_STATS,
  };
}

function botToFormValues(bot: OfficialBot): BotFormValues {
  return {
    accessType: bot.accessType,
    name: bot.name,
    imageKey: bot.imageKey ?? "",
    description: bot.description,
    confCost: bot.confCost,
    usage: bot.usage ?? "",
    notes: bot.notes ?? "",
    maxHp: bot.maxHp,
    maxCargoWeightKg: bot.maxCargoWeightKg ?? undefined,
    maxInstalledItems: bot.maxInstalledItems ?? undefined,
    speed: bot.speed ?? 0,
    maxCarryWeight: bot.maxCarryWeight ?? 0,
    heightMetres: bot.heightMetres ?? undefined,
    weight: bot.weight ?? undefined,
    ...readBotTrackStats(bot),
    ...readBotCombatStats(bot),
  };
}

function optionalPlainText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function SuperAdminBotForm({
  editBotId,
}: {
  editBotId?: string;
} = {}) {
  const isEdit = Boolean(editBotId?.trim());
  const { data, error, isLoading } = useSWR<OfficialBot>(
    isEdit && editBotId ? `/api/bots/${editBotId}` : null,
    () => getCatalogueBot(editBotId ?? "")
  );

  if (isEdit && isLoading) {
    return (
      <SuperAdminSectionShell
        title="Edit bot"
        description="Update the official bot catalogue entry."
      >
        <SuperAdminCatalogueDomainNav domain="bots" active="browse" />
        <InfoCard className="mb-6">
          <LoadingState text="Loading bot…" />
        </InfoCard>
      </SuperAdminSectionShell>
    );
  }

  return (
    <SuperAdminBotFormFields
      key={data?.id ?? "create"}
      editBotId={editBotId}
      data={data ?? null}
      loadError={error}
    />
  );
}

function SuperAdminBotFormFields({
  editBotId,
  data,
  loadError: error,
}: {
  editBotId?: string;
  data: OfficialBot | null;
  loadError: unknown;
}) {
  const router = useRouter();
  const isEdit = Boolean(editBotId?.trim());
  const initialValues = data ? botToFormValues(data) : createDefaults();
  const imageKeyRef = useRef(initialValues.imageKey);
  const [status, setStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actions, setActions] = useState<BotAction[]>(data?.actions ?? []);
  const [additionalActions, setAdditionalActions] = useState<BotAction[]>(
    data?.additionalActions ?? []
  );

  const form = useForm<BotFormValues>({
    defaultValues: initialValues,
  });
  const watchedName = useWatch({ control: form.control, name: "name" });

  const onImageKey = useCallback(
    (key: string) => {
      imageKeyRef.current = key;
      form.setValue("imageKey", key, { shouldDirty: true });
    },
    [form]
  );

  const onSubmit = form.handleSubmit(async (values) => {
    setStatus(null);
    const description = optionalStoredRichHtml(values.description);
    if (!description) {
      setStatus("Description is required.");
      return;
    }
    const payload = {
      accessType: values.accessType,
      name: values.name.trim(),
      imageKey: optionalPlainText(imageKeyRef.current),
      description,
      confCost: values.confCost,
      usage: optionalStoredRichHtml(values.usage) ?? null,
      notes: optionalStoredRichHtml(values.notes) ?? null,
      maxHp: values.maxHp,
      maxCargoWeightKg: values.maxCargoWeightKg ?? null,
      maxInstalledItems: values.maxInstalledItems ?? null,
      speed: values.speed,
      maxCarryWeight: values.maxCarryWeight,
      heightMetres: values.heightMetres ?? null,
      weight: values.weight ?? null,
      processingPower: values.processingPower,
      processingPowerMaxPotential: values.processingPowerMaxPotential,
      physicalPower: values.physicalPower,
      physicalPowerMaxPotential: values.physicalPowerMaxPotential,
      finesseCapacity: values.finesseCapacity,
      finesseCapacityMaxPotential: values.finesseCapacityMaxPotential,
      gridProtection: values.gridProtection,
      gridProtectionMaxPotential: values.gridProtectionMaxPotential,
      batteryCapacity: values.batteryCapacity,
      batteryMaxPotential: values.batteryMaxPotential,
      attackMelee: values.attackMelee,
      attackRange: values.attackRange,
      defenceMelee: values.defenceMelee,
      defenceRange: values.defenceRange,
      defenceGrid: values.defenceGrid,
      numberOfReactions: values.numberOfReactions,
      actions,
      additionalActions,
    };
    const parsed = (isEdit ? botUpdateSchema : botSchema).safeParse(payload);
    if (!parsed.success) {
      setStatus(parsed.error.issues.map((issue) => issue.message).join(". "));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(isEdit ? `/api/bots/${editBotId}` : "/api/bots", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(
          typeof body?.message === "string"
            ? body.message
            : `Request failed (${res.status})`
        );
        return;
      }
      if (isEdit) {
        router.push("/home/super-admin/bots/browse");
        return;
      }
      const createdId = parseCreatedCatalogueId(body);
      if (!createdId) {
        setStatus("Bot was created but the response did not include an id.");
        return;
      }
      router.push(superAdminCatalogueCreatedHref("bot", createdId));
    } finally {
      setSubmitting(false);
    }
  });

  const trimmedWatchedName =
    typeof watchedName === "string" && watchedName.trim() !== ""
      ? watchedName.trim()
      : undefined;
  const previewAlt = trimmedWatchedName ?? data?.name ?? "Bot";

  return (
    <SuperAdminSectionShell
      title={
        isEdit
          ? data
            ? `Edit bot: ${data.name}`
            : "Edit bot"
          : "Create official bot"
      }
      description={
        isEdit
          ? "Update the official bot catalogue entry."
          : "Create a published bot template. A character holds the bot; the character is not an Owner of it."
      }
    >
      <SuperAdminCatalogueDomainNav
        domain="bots"
        active={isEdit ? "browse" : "create"}
      />

      {error ? (
        <InfoCard className="mb-6">
          <ErrorState
            message={error instanceof Error ? error.message : "Load failed"}
          />
        </InfoCard>
      ) : null}

      {!isEdit || data ? (
        <FormProvider {...form}>
          <form onSubmit={(event) => void onSubmit(event)} className="mt-4">
            <div className="mb-6">
              <SelectDropdown
                id="bot-access"
                label="Access"
                placeholder="Access"
                value={form.watch("accessType")}
                options={accessOptions}
                onChange={(value) =>
                  form.setValue("accessType", value as BotAccessType, {
                    shouldValidate: true,
                  })
                }
              />
            </div>

            <SuperAdminLabeledField
              id="bot-name"
              label="Name"
              register={form.register}
              name="name"
            />

            <div className="mb-6 grid gap-4 sm:grid-cols-2">
              <NumberInput
                name="confCost"
                label="Cost (CONF)"
                className="mb-0"
              />
              <NumberInput
                name="maxHp"
                label={botOpenEndedStatLabel("maxHp")}
                min={1}
                className="mb-0"
              />
              <NumberInput
                name="speed"
                label={botOpenEndedStatLabel("speed")}
                min={0}
                parseAs="int"
                className="mb-0"
              />
              <NumberInput
                name="maxCarryWeight"
                label={botOpenEndedStatLabel("maxCarry")}
                min={0}
                step="any"
                parseAs="float"
                className="mb-0"
              />
              <NumberInput
                name="heightMetres"
                label={botOpenEndedStatLabel("height")}
                min={0}
                step="any"
                parseAs="float"
                allowEmpty
                className="mb-0"
              />
              <NumberInput
                name="weight"
                label={botOpenEndedStatLabel("weight")}
                min={0}
                step="any"
                parseAs="float"
                allowEmpty
                className="mb-0"
              />
              <NumberInput
                name="maxCargoWeightKg"
                label={botOpenEndedStatLabel("cargo")}
                min={0}
                step="any"
                parseAs="float"
                allowEmpty
                className="mb-0"
              />
              <NumberInput
                name="maxInstalledItems"
                label={botOpenEndedStatLabel("installed")}
                min={0}
                parseAs="int"
                allowEmpty
                className="mb-0"
              />
            </div>

            <div className="mb-6 flex flex-col gap-3">
              {BOT_TEMPLATE_TRACK_FIELDS.map((field) => (
                <OfficialBotRangeField
                  key={field.key}
                  name={field.key}
                  label={field.label}
                  min={field.min}
                  max={field.max}
                />
              ))}
              {BOT_COMBAT_VALUES.map((key) => (
                <OfficialBotRangeField
                  key={key}
                  name={key}
                  label={BOT_COMBAT_LABELS[key]}
                  min={BOT_COMBAT_VALUE_MIN}
                  max={BOT_COMBAT_VALUE_MAX}
                />
              ))}
            </div>

            <NumberInput
              name="numberOfReactions"
              label={botReactionCapLabel()}
              min={0}
              parseAs="int"
            />

            <SuperAdminCatalogueImageBlock
              key={form.watch("imageKey") || "bot-image"}
              uploadType="bots"
              id="official-bot-image"
              label="Bot image (optional)"
              disabled={submitting}
              initialImageKey={form.watch("imageKey")}
              onImageKey={onImageKey}
              previewLayout="sheetPortrait"
              previewAlt={previewAlt}
            />

            <SuperAdminRichTextField
              id="bot-description"
              name="description"
              label="Description"
              control={form.control}
              disabled={submitting}
            />
            <SuperAdminRichTextField
              id="bot-usage"
              name="usage"
              label="Usage (optional)"
              control={form.control}
              disabled={submitting}
            />
            <SuperAdminRichTextField
              id="bot-notes"
              name="notes"
              label="Notes (optional)"
              control={form.control}
              disabled={submitting}
            />
            <BotActionListEditor
              idPrefix="official-bot-actions"
              title="Bot actions"
              variant="light"
              value={actions}
              disabled={submitting}
              onChange={setActions}
            />
            <BotActionListEditor
              idPrefix="official-bot-additional-actions"
              title="Bot additional actions"
              variant="light"
              value={additionalActions}
              disabled={submitting}
              onChange={setAdditionalActions}
            />

            {status ? (
              <InfoCard className="border-neblirDanger bg-paleBlue/20">
                <p className="text-sm text-black">{status}</p>
              </InfoCard>
            ) : null}

            <div className="mt-6">
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting
                  ? isEdit
                    ? "Saving…"
                    : "Creating…"
                  : isEdit
                    ? "Save changes"
                    : "Create bot"}
              </Button>
            </div>
          </form>
        </FormProvider>
      ) : null}
    </SuperAdminSectionShell>
  );
}
