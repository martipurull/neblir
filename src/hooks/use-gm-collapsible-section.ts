import { useCallback } from "react";
import { useGmPageOpenState } from "./use-gm-page-open-state";

/**
 * Keys in the shared per-game tab memory.
 * A colon cannot survive an NPC group fold, so these never match a group.
 */
const SECTION_STORAGE_KEY = {
  npcs: "section:npcs",
  enemies: "section:enemies",
} as const;

export type GmCollapsibleSectionName = keyof typeof SECTION_STORAGE_KEY;

/** Open or closed state for the NPCs or Enemies section on the Game master page. */
export function useGmCollapsibleSection(
  gameId: string,
  section: GmCollapsibleSectionName
) {
  const { openByKey, setOpen } = useGmPageOpenState(gameId);
  const storageKey = SECTION_STORAGE_KEY[section];
  const open = openByKey[storageKey] ?? true;
  const panelId = `gm-${section}-section-${gameId}`;
  const toggle = useCallback(() => {
    setOpen(storageKey, !open);
  }, [open, setOpen, storageKey]);

  return { open, panelId, toggle };
}
