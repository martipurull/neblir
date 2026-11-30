import {
  enemyInstanceDetailResponseSchema,
  type EnemyInstanceDetailResponse,
  type EnemyInstancePatch,
  type SpawnEnemyInstancesBody,
} from "@/app/lib/types/enemyInstance";
export type {
  EnemyInstanceDetailResponse,
  EnemyInstancePatch,
  SpawnEnemyInstancesBody,
} from "@/app/lib/types/enemyInstance";

type ApiErrorPayload = { message?: string; details?: string };

function getMessage(
  payload: ApiErrorPayload | undefined,
  status: number,
  fallback: string
) {
  return payload?.message ?? `${fallback} (${status})`;
}

export async function spawnEnemyInstances(
  gameId: string,
  body: SpawnEnemyInstancesBody
): Promise<void> {
  const response = await fetch(
    `/api/games/${encodeURIComponent(gameId)}/enemy-instances`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  if (!response.ok) {
    let payload: ApiErrorPayload | undefined;
    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(getMessage(payload, response.status, "Spawn failed"));
  }
}

export async function updateEnemyInstance(
  gameId: string,
  instanceId: string,
  patch: EnemyInstancePatch
): Promise<void> {
  const response = await fetch(
    `/api/games/${encodeURIComponent(gameId)}/enemy-instances/${encodeURIComponent(instanceId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }
  );
  if (!response.ok) {
    let payload: ApiErrorPayload | undefined;
    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(getMessage(payload, response.status, "Update failed"));
  }
}

export async function deleteEnemyInstances(
  gameId: string,
  instanceIds: string[]
): Promise<void> {
  const response = await fetch(
    `/api/games/${encodeURIComponent(gameId)}/enemy-instances`,
    {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instanceIds }),
    }
  );
  if (!response.ok && response.status !== 204) {
    let payload: ApiErrorPayload | undefined;
    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(getMessage(payload, response.status, "Delete failed"));
  }
}

export async function getEnemyInstance(
  gameId: string,
  instanceId: string
): Promise<EnemyInstanceDetailResponse> {
  const response = await fetch(
    `/api/games/${encodeURIComponent(gameId)}/enemy-instances/${encodeURIComponent(instanceId)}`,
    { method: "GET", cache: "no-store" }
  );
  if (!response.ok) {
    let payload: ApiErrorPayload | undefined;
    try {
      payload = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(getMessage(payload, response.status, "Fetch failed"));
  }
  const json: unknown = await response.json();
  const parsed = enemyInstanceDetailResponseSchema.safeParse(json);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(
      `Enemy instance response did not match expected shape: ${details}`
    );
  }
  return parsed.data;
}
