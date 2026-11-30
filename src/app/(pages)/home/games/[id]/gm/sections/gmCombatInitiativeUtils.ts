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

export function buildInitiativeImageEntries(
  initiativeOrder: InitiativeEntry[]
): Array<{ id: string; imageKey: string | null }> {
  return initiativeOrder.flatMap((entry) =>
    entry.imageKey === undefined
      ? []
      : [{ id: entry.combatantId, imageKey: entry.imageKey }]
  );
}
