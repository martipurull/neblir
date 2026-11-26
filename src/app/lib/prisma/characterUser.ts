import { prisma } from "./client";

export async function characterBelongsToUser(
  characterId: string,
  userId: string
) {
  const characterUser = await prisma.characterUser.findFirst({
    where: { characterId, userId },
  });
  return !!characterUser;
}

export async function listCharacterOwnerIds(characterId: string) {
  const rows = await prisma.characterUser.findMany({
    where: { characterId },
    select: { userId: true },
  });
  return rows.map((row) => row.userId);
}
