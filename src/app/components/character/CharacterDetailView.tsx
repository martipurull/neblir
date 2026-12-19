"use client";

import {
  CharacterSectionCarousel,
  type CharacterSectionSlide,
} from "@/app/components/character/CharacterSectionCarousel";
import { CharacterSectionGrid } from "@/app/components/character/CharacterSectionGrid";
import { CharacterSummaryHeader } from "@/app/components/character/CharacterSummaryHeader";
import { DedicatedDiceRollModal } from "@/app/components/character/DedicatedDiceRollModal";
import { CombatDamageRollModal } from "@/app/components/character/CombatDamageRollModal";
import { DiceRollModal } from "@/app/components/character/DiceRollModal";
import { InitiativeOrderModal } from "@/app/components/combat/InitiativeOrderModal";
import { InitiativeRollModal } from "@/app/components/combat/InitiativeRollModal";
import type { DiceSelectionItem } from "@/app/lib/types/dice-roll";
import { isSameDiceSelection } from "@/app/lib/types/dice-roll";
import type { CharacterDetail } from "@/app/lib/types/character";
import { getGmRollPrivacyForCharacter } from "@/app/lib/roll-privacy";
import { useCharacterStatUpdates } from "@/hooks/use-character-stat-updates";
import { useImageUrls } from "@/hooks/use-image-urls";
import { useReactionTracking } from "@/hooks/use-reaction-tracking";
import { useActiveGameId } from "@/hooks/use-active-game-id";
import { useCharacterGameDetails } from "@/hooks/use-character-game-details";
import { useUser } from "@/hooks/use-user";
import { resolveCharacterCarouselWrap } from "@/hooks/use-carousel";
import { applyCharacterSectionOrder } from "@/app/lib/characterSectionOrder";
import type { KeyedMutator } from "swr";
import { useCallback, useMemo, useState } from "react";
import {
  getGeneralSection,
  getHealthSection,
  getAttributesSection,
  getSkillsSection,
  getCombatSection,
  getPathsSection,
  getFeaturesSection,
  getInventorySection,
  getVehiclesSection,
  getBotsSection,
  getWalletSection,
  getNotesSection,
} from "@/app/(pages)/home/characters/[id]/sections";

export type CharacterDetailViewProps = {
  character: CharacterDetail;
  readOnly?: boolean;
  /**
   * Owner-only chrome: Character actions, notes, favourite weapon, unique
   * create. Defaults to `!readOnly`.
   */
  authorship?: boolean;
  /** Locks the active game context for the game-scoped sheet. */
  fixedGameId?: string | null;
  mutateAction?: KeyedMutator<CharacterDetail | null>;
};

export function resolveCharacterLayoutMode(
  mode: "horizontal" | "vertical" | null | undefined
): "horizontal" | "vertical" {
  return mode ?? "horizontal";
}

export function CharacterDetailView({
  character,
  readOnly = false,
  authorship,
  fixedGameId = null,
  mutateAction,
}: CharacterDetailViewProps) {
  const { user } = useUser();
  const isDeceased = character.health.status === "DECEASED";
  const hasAuthorship = authorship ?? !readOnly;
  const hasPlayControl = character.access?.canMutateInPlay ?? !readOnly;
  const canRoll = character.access?.canRoll ?? hasPlayControl;
  /** Status stays available under play control when deceased. */
  const sheetReadOnly = !hasPlayControl || isDeceased;
  const diceLocked = !canRoll || isDeceased;
  const noopMutate = useCallback(
    async () => character,
    [character]
  ) as KeyedMutator<CharacterDetail | null>;

  const {
    updateHealth,
    updateArmour,
    healthWritePending,
    settledCrisisHealth,
  } = useCharacterStatUpdates(
    character.id,
    character,
    mutateAction ?? noopMutate
  );
  const reactionTracking = useReactionTracking(
    character,
    mutateAction ?? noopMutate
  );

  const [diceSelection, setDiceSelection] = useState<DiceSelectionItem[]>([]);
  const [singleAttributeRollSelection, setSingleAttributeRollSelection] =
    useState<[DiceSelectionItem] | null>(null);
  const [initiativeRollOpen, setInitiativeRollOpen] = useState(false);
  const [initiativeOrderOpen, setInitiativeOrderOpen] = useState(false);
  const [initiativeOrderInitialGameId, setInitiativeOrderInitialGameId] =
    useState<string | null>(null);
  const [dedicatedDiceRollerOpen, setDedicatedDiceRollerOpen] = useState(false);
  const [damageRollOpen, setDamageRollOpen] = useState(false);

  const {
    activeGameId: storedActiveGameId,
    setActiveGameId,
    gameOptions: storedGameOptions,
  } = useActiveGameId(character.id, character.games);

  const activeGameId = fixedGameId ?? storedActiveGameId;
  const activeGameOptions = useMemo(() => {
    if (!fixedGameId) return storedGameOptions;
    const link = character.games?.find((g) => g.gameId === fixedGameId);
    if (!link) return [];
    return [
      {
        value: fixedGameId,
        label: link.game?.name ?? fixedGameId,
      },
    ];
  }, [character.games, fixedGameId, storedGameOptions]);

  const {
    gameDetails: initiativeGameDetails,
    loading: initiativeGamesLoading,
    refetch: refetchInitiativeGames,
  } = useCharacterGameDetails(
    sheetReadOnly ? null : character.id,
    character.games
  );

  const activeGameDetail = useMemo(() => {
    if (!activeGameId) return null;
    return initiativeGameDetails.find((g) => g.id === activeGameId) ?? null;
  }, [initiativeGameDetails, activeGameId]);

  const rollPrivacy = useMemo(
    () => getGmRollPrivacyForCharacter(activeGameDetail, character.id),
    [activeGameDetail, character.id]
  );

  const handleDiceSelect = useCallback(
    (item: DiceSelectionItem) => {
      if (diceLocked) return;
      setSingleAttributeRollSelection(null);
      setDiceSelection((prev) => {
        const idx = prev.findIndex((s) => isSameDiceSelection(s, item));
        if (idx >= 0) {
          return prev.filter((_, i) => i !== idx);
        }
        if (prev.length >= 2) return prev;
        if (
          prev.length === 1 &&
          prev[0].type === "skill" &&
          item.type === "skill"
        ) {
          return prev;
        }
        return [...prev, item];
      });
    },
    [diceLocked]
  );

  const handleSingleAttributeRoll = useCallback(
    (item: DiceSelectionItem) => {
      if (diceLocked || item.type !== "attribute") return;
      setSingleAttributeRollSelection([item]);
    },
    [diceLocked]
  );

  const imageEntries = useMemo(
    () => [
      {
        id: character.id,
        imageKey: character.generalInformation.avatarKey,
      },
    ],
    [character]
  );
  const imageUrls = useImageUrls(imageEntries);
  const avatarKey = character.generalInformation.avatarKey;
  const avatarUrl = avatarKey ? imageUrls[character.id] : null;

  const sections: CharacterSectionSlide[] = useMemo(() => {
    const list: CharacterSectionSlide[] = [
      getAttributesSection(
        character,
        diceLocked ? undefined : diceSelection,
        diceLocked ? undefined : handleDiceSelect,
        diceLocked ? undefined : handleSingleAttributeRoll,
        diceLocked
      ),
      getSkillsSection(
        character,
        diceLocked ? undefined : diceSelection,
        diceLocked ? undefined : handleDiceSelect,
        diceLocked
      ),
      getCombatSection(character, {
        onRefundReaction: reactionTracking.refundReaction,
        usedReactions: sheetReadOnly ? 0 : reactionTracking.usedReactions,
        initiative: {
          gameDetails: initiativeGameDetails,
          gamesLoading: initiativeGamesLoading,
          onOpenRoll: () => setInitiativeRollOpen(true),
          onOpenOrder: () => {
            setInitiativeOrderInitialGameId(null);
            setInitiativeOrderOpen(true);
          },
        },
        onOpenDamageRoll: diceLocked
          ? undefined
          : () => setDamageRollOpen(true),
        readOnly: sheetReadOnly,
      }),
      getGeneralSection(character),
      getHealthSection(character, {
        readOnly: sheetReadOnly,
        statusEditable: hasPlayControl,
        gameId: activeGameId,
        rollIsPrivate: rollPrivacy.defaultPrivateRoll,
        mutate: hasPlayControl ? mutateAction : undefined,
        healthWritePending: sheetReadOnly ? false : healthWritePending,
        settledCrisisHealth: sheetReadOnly ? null : settledCrisisHealth,
      }),
    ];
    const pathsSection = getPathsSection(character, {
      readOnly: !hasAuthorship || sheetReadOnly,
      mutate: hasAuthorship && !sheetReadOnly ? mutateAction : undefined,
    });
    if (pathsSection) list.push(pathsSection);
    const featuresSection = getFeaturesSection(character);
    if (featuresSection) list.push(featuresSection);
    list.push(
      getInventorySection(character, activeGameId, {
        mutate: sheetReadOnly ? undefined : mutateAction,
        readOnly: sheetReadOnly,
        allowUniqueCreate: hasAuthorship && !sheetReadOnly,
        rollPrivacy,
      })
    );
    list.push(
      getVehiclesSection(character, activeGameId, {
        mutate: sheetReadOnly ? undefined : mutateAction,
        readOnly: sheetReadOnly,
        allowUniqueCreate: hasAuthorship && !sheetReadOnly,
      })
    );
    list.push(
      getBotsSection(character, {
        mutate: sheetReadOnly ? undefined : mutateAction,
        readOnly: sheetReadOnly,
        activeGameId,
        allowUniqueCreate: hasAuthorship && !sheetReadOnly,
        viewerUserId: user?.id ?? null,
        rollPrivacy,
        initiativeGameDetails,
        initiativeGamesLoading,
        onInitiativeRegisteredAction: async () => {
          await refetchInitiativeGames();
        },
      })
    );
    list.push(
      getWalletSection(
        character,
        character.id,
        sheetReadOnly ? undefined : mutateAction,
        sheetReadOnly
      )
    );
    if (hasAuthorship && mutateAction) {
      list.push(getNotesSection(character, mutateAction));
    }
    return applyCharacterSectionOrder(list, user?.characterSectionOrder);
  }, [
    character,
    sheetReadOnly,
    diceLocked,
    hasAuthorship,
    hasPlayControl,
    diceSelection,
    handleDiceSelect,
    handleSingleAttributeRoll,
    mutateAction,
    reactionTracking.refundReaction,
    reactionTracking.usedReactions,
    initiativeGameDetails,
    initiativeGamesLoading,
    refetchInitiativeGames,
    activeGameId,
    rollPrivacy,
    healthWritePending,
    settledCrisisHealth,
    user?.characterSectionOrder,
    user?.id,
  ]);

  const effectiveLayoutMode = resolveCharacterLayoutMode(
    user?.characterLayoutMode
  );
  const effectiveCarouselWrap = resolveCharacterCarouselWrap(
    user?.characterCarouselWrap
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <CharacterSummaryHeader
        character={character}
        activeGameId={activeGameId}
        activeGameOptions={activeGameOptions}
        onActiveGameChange={setActiveGameId}
        avatarUrl={avatarUrl}
        avatarKey={avatarKey}
        usedReactions={
          sheetReadOnly ? undefined : reactionTracking.usedReactions
        }
        onUseReaction={sheetReadOnly ? undefined : reactionTracking.useReaction}
        onHealthUpdate={sheetReadOnly ? undefined : updateHealth}
        onArmourUpdate={sheetReadOnly ? undefined : updateArmour}
        mutate={sheetReadOnly ? undefined : mutateAction}
        onOpenDiceRoller={
          diceLocked ? undefined : () => setDedicatedDiceRollerOpen(true)
        }
        readOnly={sheetReadOnly}
        showCharacterActions={hasAuthorship}
        rollPrivacy={rollPrivacy}
        className="shrink-0"
      />
      {effectiveLayoutMode === "vertical" ? (
        <CharacterSectionGrid sections={sections} className="min-h-0 flex-1" />
      ) : (
        <CharacterSectionCarousel
          sections={sections}
          wrapAtEdges={effectiveCarouselWrap}
          className="min-h-0 flex-1"
        />
      )}

      {!diceLocked &&
        (diceSelection.length === 2 || singleAttributeRollSelection) && (
          <DiceRollModal
            isOpen
            onClose={() => {
              setDiceSelection([]);
              setSingleAttributeRollSelection(null);
            }}
            character={character}
            gameId={activeGameId}
            rollPrivacy={rollPrivacy}
            selection={
              singleAttributeRollSelection ??
              ([diceSelection[0], diceSelection[1]] as [
                DiceSelectionItem,
                DiceSelectionItem,
              ])
            }
          />
        )}

      {!diceLocked && (
        <DedicatedDiceRollModal
          isOpen={dedicatedDiceRollerOpen}
          onClose={() => setDedicatedDiceRollerOpen(false)}
          character={character}
          gameId={activeGameId}
          rollPrivacy={rollPrivacy}
        />
      )}

      {!diceLocked && damageRollOpen && (
        <CombatDamageRollModal
          character={character}
          gameId={activeGameId}
          rollPrivacy={rollPrivacy}
          onClose={() => setDamageRollOpen(false)}
        />
      )}

      {!diceLocked && (
        <>
          <InitiativeRollModal
            isOpen={initiativeRollOpen}
            onClose={() => setInitiativeRollOpen(false)}
            character={character}
            gameDetails={initiativeGameDetails}
            onRegistered={async () => {
              await refetchInitiativeGames();
              if (mutateAction) await mutateAction();
            }}
            onNavigateToShowOrder={(gameId) => {
              setInitiativeRollOpen(false);
              setInitiativeOrderInitialGameId(gameId);
              setInitiativeOrderOpen(true);
            }}
          />
          <InitiativeOrderModal
            isOpen={initiativeOrderOpen}
            onClose={() => {
              setInitiativeOrderOpen(false);
              setInitiativeOrderInitialGameId(null);
            }}
            gameDetails={initiativeGameDetails}
            initialGameId={initiativeOrderInitialGameId}
          />
        </>
      )}
    </div>
  );
}
