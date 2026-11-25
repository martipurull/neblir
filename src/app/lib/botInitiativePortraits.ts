import { botHoldingSource } from "@/app/lib/botHoldingView";
import { getBotsByIds } from "@/app/lib/prisma/bot";
import { listBotCharacterRowsForCharacters } from "@/app/lib/prisma/botCharacter";
import { listUniqueBotPortraitSources } from "@/app/lib/prisma/uniqueBot";

export type BotInitiativePortrait = {
  holdingId: string;
  imageKeyOverride: string | null;
  templateImageKey: string | null;
};

/**
 * Portrait sources for bot holdings on the given characters.
 * A unique holding keeps its override and template image separate.
 * Official holdings use the template image. Custom templates have no image.
 */
export async function loadBotInitiativePortraits(
  characterIds: string[]
): Promise<BotInitiativePortrait[]> {
  const rows = await listBotCharacterRowsForCharacters(characterIds);
  if (rows.length === 0) return [];

  const officialIds = [
    ...new Set(
      rows
        .filter((row) => botHoldingSource(row) === "OFFICIAL")
        .map((row) => row.botId)
    ),
  ];
  const uniqueIds = [
    ...new Set(
      rows
        .filter((row) => botHoldingSource(row) === "UNIQUE")
        .map((row) => row.botId)
    ),
  ];
  const [official, unique] = await Promise.all([
    officialIds.length > 0 ? getBotsByIds(officialIds) : Promise.resolve([]),
    listUniqueBotPortraitSources(uniqueIds),
  ]);
  const officialImageById = new Map(
    official.map((bot) => [bot.id, bot.imageKey ?? null])
  );
  const uniqueById = new Map(unique.map((row) => [row.id, row]));

  return rows.map((row) => {
    const source = botHoldingSource(row);
    if (source === "UNIQUE") {
      const portrait = uniqueById.get(row.botId);
      return {
        holdingId: row.id,
        imageKeyOverride: portrait?.imageKeyOverride ?? null,
        templateImageKey: portrait?.templateImageKey ?? null,
      };
    }
    if (source === "OFFICIAL") {
      return {
        holdingId: row.id,
        imageKeyOverride: null,
        templateImageKey: officialImageById.get(row.botId) ?? null,
      };
    }
    return {
      holdingId: row.id,
      imageKeyOverride: null,
      templateImageKey: null,
    };
  });
}
