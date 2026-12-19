"use client";

import { ModalShell } from "@/app/components/shared/ModalShell";
import { RemoteAvatar } from "@/app/components/shared/RemoteAvatar";
import { SelectDropdown } from "@/app/components/shared/SelectDropdown";
import type { GameDetail } from "@/app/lib/types/game";
import { useImageUrls } from "@/hooks/use-image-urls";
import { useEffect, useMemo, useState } from "react";
export interface InitiativeOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  gameDetails: GameDetail[];
  /** When set (e.g. after rolling initiative), select this game when the modal opens. */
  initialGameId?: string | null;
  /** Stack above another open modal. Defaults to the shell's z-50. */
  zIndexClass?: string;
}

export function InitiativeOrderModal({
  isOpen,
  onClose,
  gameDetails,
  initialGameId,
  zIndexClass,
}: InitiativeOrderModalProps) {
  const [selectedGameId, setSelectedGameId] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    queueMicrotask(() => {
      if (initialGameId && gameDetails.some((g) => g.id === initialGameId)) {
        setSelectedGameId(initialGameId);
        return;
      }
      if (gameDetails.length === 1) {
        setSelectedGameId(gameDetails[0].id);
      } else if (gameDetails.length > 1) {
        setSelectedGameId((prev) =>
          prev && gameDetails.some((g) => g.id === prev)
            ? prev
            : (gameDetails[0]?.id ?? "")
        );
      }
    });
  }, [isOpen, gameDetails, initialGameId]);

  const selectedGame = gameDetails.find((g) => g.id === selectedGameId);
  const initiativeOrder = selectedGame?.initiativeOrder;
  const order = initiativeOrder ?? [];
  const portraitEntries = useMemo(
    () =>
      (initiativeOrder ?? []).flatMap((entry) =>
        entry.imageKey === undefined
          ? []
          : [{ id: entry.combatantId, imageKey: entry.imageKey }]
      ),
    [initiativeOrder]
  );
  const imageUrls = useImageUrls(portraitEntries);

  const dropdownOptions = useMemo(
    () =>
      gameDetails.map((g) => ({
        value: g.id,
        label: g.name,
      })),
    [gameDetails]
  );

  if (!isOpen) return null;

  return (
    <ModalShell
      isOpen
      onClose={onClose}
      title="Initiative order"
      titleId="initiative-order-modal-title"
      maxWidthClass="max-w-md"
      zIndexClass={zIndexClass}
    >
      {gameDetails.length === 0 ? (
        <p className="mt-4 text-sm text-white/80">
          This character is not in any game.
        </p>
      ) : (
        <>
          {gameDetails.length > 1 && (
            <div className="mt-4">
              <SelectDropdown
                id="initiative-order-game"
                label="Game"
                placeholder="Select a game"
                value={selectedGameId}
                options={dropdownOptions}
                onChange={setSelectedGameId}
              />
            </div>
          )}

          {gameDetails.length === 1 && (
            <p className="mt-4 text-sm text-white/80">
              <span className="font-medium text-white">
                {gameDetails[0].name}
              </span>
            </p>
          )}

          <ul className="mt-4 max-h-64 divide-y divide-white/15 overflow-y-auto rounded border border-white/15">
            {order.length === 0 ? (
              <li className="px-3 py-3 text-sm text-white/60">
                No initiative recorded for this game (or the GM cleared it).
              </li>
            ) : (
              order.map((entry, index) => {
                const label = entry.displayName ?? "Combatant";
                return (
                  <li
                    key={`${entry.combatantType}:${entry.combatantId}-${index}`}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 text-sm text-white"
                  >
                    <span className="shrink-0 font-medium tabular-nums text-white/90">
                      {index + 1}.
                    </span>
                    {entry.imageKey !== undefined ? (
                      <RemoteAvatar
                        imageKey={entry.imageKey}
                        imageUrl={imageUrls[entry.combatantId]}
                        alt={label}
                        size={32}
                        className="h-8 w-8"
                      />
                    ) : null}
                    <span className="min-w-0 flex-1 truncate text-left">
                      {label}{" "}
                      {entry.displaySurname ? (
                        <span className="text-white/80">
                          {entry.displaySurname}
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 tabular-nums text-white/90">
                      {entry.totalInitiative}
                    </span>
                  </li>
                );
              })
            )}
          </ul>
        </>
      )}
    </ModalShell>
  );
}
