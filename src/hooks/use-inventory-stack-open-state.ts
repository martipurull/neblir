import {
  parseInventoryStackOpen,
  readInventoryStackOpenRaw,
  writeInventoryStackOpen,
} from "@/app/lib/itemHolding";
import { useCallback, useMemo, useSyncExternalStore } from "react";

const EMPTY_RAW = "";

const listeners = new Set<() => void>();

function emitInventoryStackOpenState() {
  for (const listener of listeners) listener();
}

function subscribeInventoryStackOpenState(onStoreChange: () => void) {
  listeners.add(onStoreChange);
  return () => {
    listeners.delete(onStoreChange);
  };
}

function readRaw(characterId: string): string {
  try {
    return readInventoryStackOpenRaw(sessionStorage, characterId);
  } catch {
    return EMPTY_RAW;
  }
}

/** Open or closed inventory Stacks for one character, in this browser tab only. */
export function useInventoryStackOpenState(characterId: string) {
  const raw = useSyncExternalStore(
    subscribeInventoryStackOpenState,
    () => readRaw(characterId),
    () => EMPTY_RAW
  );
  const openByKey = useMemo(() => parseInventoryStackOpen(raw), [raw]);

  const setInventoryStackOpen = useCallback(
    (stackKey: string, open: boolean) => {
      try {
        writeInventoryStackOpen(sessionStorage, characterId, stackKey, open);
      } catch {
        return;
      }
      emitInventoryStackOpenState();
    },
    [characterId]
  );

  return { openByKey, setInventoryStackOpen };
}
