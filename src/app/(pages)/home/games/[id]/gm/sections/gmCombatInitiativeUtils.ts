import type {
  EnemyInstanceRow,
  GameCharacterRow,
  InitiativeEntry,
} from "./gmCombatInitiativeTypes";

export function buildCharacterById(
  rows: GameCharacterRow[] | null | undefined
): Map<string, GameCharacterRow["character"]> {
  const map = new Map<string, GameCharacterRow["character"]>();
  for (const row of rows ?? []) {
    map.set(row.character.id, row.character);
  }
  return map;
}

export function buildEnemyById(
  rows: EnemyInstanceRow[] | null | undefined
): Map<string, EnemyInstanceRow> {
  const map = new Map<string, EnemyInstanceRow>();
  for (const row of rows ?? []) {
    map.set(row.id, row);
  }
  return map;
}

export function initiativePortraitImageKey(
  entry: InitiativeEntry,
  character: { avatarKey?: string | null } | undefined,
  enemy: { imageKey?: string | null } | undefined
): string | null {
  if (entry.imageKey !== undefined) return entry.imageKey;
  if (entry.combatantType === "ENEMY") return enemy?.imageKey ?? null;
  if (entry.combatantType === "CHARACTER") return character?.avatarKey ?? null;
  return null;
}

export function buildInitiativeImageEntries(
  initiativeOrder: InitiativeEntry[],
  characterById: Map<string, GameCharacterRow["character"]>,
  enemyById: Map<string, EnemyInstanceRow>
): Array<{ id: string; imageKey: string | null }> {
  return initiativeOrder.map((entry) => ({
    id: entry.combatantId,
    imageKey: initiativePortraitImageKey(
      entry,
      entry.combatantType === "CHARACTER"
        ? characterById.get(entry.combatantId)
        : undefined,
      entry.combatantType === "ENEMY"
        ? enemyById.get(entry.combatantId)
        : undefined
    ),
  }));
}
