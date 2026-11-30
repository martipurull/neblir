"use client";

import { RichTextField } from "@/app/components/shared/RichTextField";
import { TextArea } from "@/app/components/shared/TextArea";
import { TextField } from "@/app/components/shared/TextField";
import type { ComponentPropsWithoutRef } from "react";
import {
  Controller,
  type Control,
  type FieldPath,
  type FieldValues,
  type UseFormRegister,
} from "react-hook-form";
import { superAdminRichEditorScrollClass } from "../_utils/superAdminRichTextEditor";

export function SuperAdminLabeledField<T extends FieldValues>({
  id,
  label,
  register,
  name,
  type = "text",
  placeholder,
  rows,
  step,
  min,
  max,
  disabled = false,
}: {
  id: string;
  label: string;
  register: UseFormRegister<T>;
  name: FieldPath<T>;
  type?: string;
  placeholder?: string;
  rows?: number;
  step?: ComponentPropsWithoutRef<"input">["step"];
  min?: ComponentPropsWithoutRef<"input">["min"];
  max?: ComponentPropsWithoutRef<"input">["max"];
  disabled?: boolean;
}) {
  return (
    <div className="mb-6">
      <label htmlFor={id} className="mb-1 block font-bold text-black">
        {label}
      </label>
      {rows ? (
        <TextArea
          {...register(name)}
          id={id}
          rows={rows}
          placeholder={placeholder}
          disabled={disabled}
        />
      ) : (
        <TextField
          {...register(name)}
          id={id}
          type={type}
          placeholder={placeholder}
          step={step}
          min={min}
          max={max}
          disabled={disabled}
        />
      )}
    </div>
  );
}

export function SuperAdminRichTextField<T extends FieldValues>({
  id,
  label,
  name,
  control,
  disabled = false,
}: {
  id: string;
  label: string;
  name: FieldPath<T>;
  control: Control<T>;
  disabled?: boolean;
}) {
  return (
    <div className="mb-6">
      <label htmlFor={id} className="mb-1 block font-bold text-black">
        {label}
      </label>
      <Controller
        name={name}
        control={control}
        render={({ field }) => (
          <RichTextField
            id={id}
            value={typeof field.value === "string" ? field.value : ""}
            onChange={field.onChange}
            onBlur={field.onBlur}
            minHeightClass="min-h-24"
            editorContentClassName={superAdminRichEditorScrollClass}
            disabled={disabled}
          />
        )}
      />
    </div>
  );
}
