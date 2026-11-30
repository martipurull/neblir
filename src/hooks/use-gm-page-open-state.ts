import { useCallback, useMemo, useSyncExternalStore } from "react";

/** Existing tab memory. The prefix stays so a reload keeps choices already stored. */
const STORAGE_PREFIX = "neblir:gm-npc-open:v1:";
const EMPTY_RAW = "";

const listeners = new Set<() => void>();

function emitGmPageOpenState() {
  for (const listener of listeners) listener();
}

function subscribeGmPageOpenState(onStoreChange: () => void) {
  listeners.add(onStoreChange);
  return () => {
    listeners.delete(onStoreChange);
  };
}

function storageKeyForGame(gameId: string) {
  return `${STORAGE_PREFIX}${gameId}`;
}

function readGmPageOpenRaw(gameId: string): string {
  try {
    return sessionStorage.getItem(storageKeyForGame(gameId)) ?? EMPTY_RAW;
  } catch {
    return EMPTY_RAW;
  }
}

function parseGmPageOpenState(raw: string): Record<string, boolean> {
  if (raw === "") return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return {};
    }
    const parsed: Record<string, boolean> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (typeof entry === "boolean") parsed[key] = entry;
    }
    return parsed;
  } catch {
    return {};
  }
}

/** Open or closed flags for one game, remembered in this browser tab. */
export function useGmPageOpenState(gameId: string) {
  const raw = useSyncExternalStore(
    subscribeGmPageOpenState,
    () => readGmPageOpenRaw(gameId),
    () => EMPTY_RAW
  );
  const openByKey = useMemo(() => parseGmPageOpenState(raw), [raw]);

  const setOpen = useCallback(
    (key: string, open: boolean) => {
      const next = {
        ...parseGmPageOpenState(readGmPageOpenRaw(gameId)),
        [key]: open,
      };
      try {
        sessionStorage.setItem(storageKeyForGame(gameId), JSON.stringify(next));
      } catch {
        return;
      }
      emitGmPageOpenState();
    },
    [gameId]
  );

  return { openByKey, setOpen };
}
