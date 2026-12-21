"use client";

import type { ReactNode } from "react";
import { Button } from "./Button";

type StackToggleProps = {
  /** Display name of the Stack, used in the chevron's accessible label. */
  name: string;
  count: number;
  open: boolean;
  /** Id of the list of copies the toggle opens. */
  panelId: string;
  onToggle: () => void;
  surface?: "page" | "modal";
  /** Name block inside the row hit area. */
  children: ReactNode;
};

/** A Stack's chevron and name, both of which open and close its copies. */
export function StackToggle({
  name,
  count,
  open,
  panelId,
  onToggle,
  surface = "page",
  children,
}: StackToggleProps) {
  return (
    <>
      <Button
        type="button"
        variant={
          surface === "modal" ? "modalChevronExpand" : "lightChevronExpand"
        }
        fullWidth={false}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? `Collapse ${name}` : `Expand ${name}, ${count}`}
        onClick={onToggle}
      >
        <span aria-hidden="true">{open ? "▾" : "▸"}</span>
      </Button>
      <Button
        type="button"
        variant={surface === "modal" ? "modalListRowHit" : "lightRowHit"}
        fullWidth={false}
        className="min-w-0"
        onClick={onToggle}
      >
        {children}
      </Button>
    </>
  );
}
