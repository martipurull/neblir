"use client";

import { Button } from "@/app/components/shared/Button";
import type { ReactNode } from "react";

/**
 * A list-sized roll row. A rollable row keeps its name and summary, and adds
 * a border and the word Roll. A blocked row stays a plain readout.
 */
export function BotRollCue({
  rollable,
  embedded = false,
  ariaLabel,
  onRoll,
  children,
}: {
  rollable: boolean;
  /** Inside a track card that already has padding. Battery and Upgrade stay outside. */
  embedded?: boolean;
  ariaLabel: string;
  onRoll: () => void;
  children: ReactNode;
}) {
  if (!rollable) {
    return (
      <div className={embedded ? "flex flex-col" : "flex flex-col px-3 py-2"}>
        {children}
      </div>
    );
  }

  return (
    <Button
      type="button"
      variant="modalRollListRow"
      aria-label={ariaLabel}
      onClick={onRoll}
    >
      <span className="flex min-w-0 flex-1 flex-col items-start">
        {children}
      </span>
      <span className="shrink-0 text-xs font-medium text-white">Roll</span>
    </Button>
  );
}
