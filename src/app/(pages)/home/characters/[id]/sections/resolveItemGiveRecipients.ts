import type { SelectDropdownOption } from "@/app/components/shared/SelectDropdown";
import { isGiveItemRecipientInGame } from "@/app/lib/gmUtils";
import type { CharacterDetail, ItemCharacter } from "@/app/lib/types/character";
import { getGameById } from "@/lib/api/game";

/**
 * Characters in the holder's linked games who may receive a copy of `entry`.
 * Custom and unique items with a game stay within that game.
 */
export async function resolveItemGiveRecipientsForCharacter(
  character: Pick<CharacterDetail, "id" | "games">,
  entry: ItemCharacter
): Promise<SelectDropdownOption[]> {
  const linked = character.games?.map((game) => game.gameId) ?? [];
  let restrictGameId: string | null = null;
  if (
    entry.sourceType === "CUSTOM_ITEM" ||
    entry.sourceType === "UNIQUE_ITEM"
  ) {
    const gameId = (entry.item as { gameId?: string } | null)?.gameId;
    if (gameId) restrictGameId = gameId;
  }

  const gameIdSet = new Set(linked);
  if (restrictGameId != null) gameIdSet.add(restrictGameId);
  const gameIds = [...gameIdSet];
  if (gameIds.length === 0) return [];

  const games = await Promise.all(gameIds.map((id) => getGameById(id)));
  const restrictSet =
    restrictGameId != null
      ? new Set(
          (
            games.find((game) => game?.id === restrictGameId)?.characters ?? []
          ).map((membership) => membership.character.id)
        )
      : null;

  const byId = new Map<string, string>();
  for (const game of games) {
    if (!game) continue;
    for (const membership of game.characters ?? []) {
      const candidate = membership.character;
      if (!isGiveItemRecipientInGame(membership, game, character.id)) continue;
      if (restrictSet != null && !restrictSet.has(candidate.id)) continue;
      const label =
        [candidate.name, candidate.surname ?? ""]
          .filter((part) => String(part).trim())
          .join(" ")
          .trim() || candidate.id;
      if (!byId.has(candidate.id)) {
        byId.set(candidate.id, label);
      }
    }
  }

  return [...byId.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((left, right) => left.label.localeCompare(right.label));
}
