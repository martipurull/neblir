import {
  characterCreateResponseSchema,
  characterDetailSchema,
  type CharacterCreateResponse,
  type CharacterDetail,
  type CharacterNoteEntry,
} from "@/app/lib/types/character";
import {
  currencyExchangeCommitSchema,
  currencyExchangeQuoteSchema,
  walletListSchema,
  type CurrencyExchangeQuote,
  type WalletHolding,
} from "@/app/lib/types/item";
import type {
  CharacterCreationRequest,
  CharacterEditableUpdateRequest,
} from "@/app/api/characters/schemas";
import {
  soldierFavouriteWeaponChoiceListSchema,
  type SoldierFavouriteWeaponChoice,
  type SoldierFavouriteWeaponUpdate,
} from "@/app/lib/types/path";
import { responseShapeError } from "./responseShape";
import { getUserSafeApiError } from "@/lib/userSafeError";
import type {
  LevelUpAttributePath,
  LevelUpGeneralSkill,
} from "@/app/lib/levelUpPaths";
import type { Status } from "@prisma/client";

type ApiErrorPayload = { message?: string; details?: string };
export type { LevelUpAttributePath, LevelUpGeneralSkill };

export type CharacterCreateBody = CharacterCreationRequest & {
  initialFeatures?: Array<{ featureId: string; grade: number }>;
  gameId?: string;
  gameLinkIsPublic?: boolean;
};
export type CharacterEditableUpdateBody = CharacterEditableUpdateRequest;
export type CharacterLevelUpBody = {
  healthUpdate: { rolledPhysicalHealth: number; rolledMentalHealth: number };
  pathId: string;
  newFeatureIds: string[];
  incrementalFeatureIds: string[];
  skillImprovement: LevelUpGeneralSkill;
  attributeChanges?: Array<{
    from: LevelUpAttributePath;
    to: LevelUpAttributePath;
  }>;
};

export async function getCharacterById(
  id: string,
  signal?: AbortSignal
): Promise<CharacterDetail> {
  const response = await fetch(`/api/characters/${encodeURIComponent(id)}`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    signal,
  });

  if (!response.ok) {
    let body: ApiErrorPayload | undefined;
    try {
      body = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(
      getUserSafeApiError(response.status, body, "Failed to fetch character")
    );
  }

  const json = await response.json();
  const parsed = characterDetailSchema.safeParse(json);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(
      `Character response did not match expected shape: ${details}`
    );
  }
  return parsed.data;
}

export async function createCharacter(
  body: CharacterCreateBody
): Promise<CharacterCreateResponse> {
  const response = await fetch("/api/characters", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    let bodyPayload: ApiErrorPayload | undefined;
    try {
      bodyPayload = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(
      getUserSafeApiError(
        response.status,
        bodyPayload,
        "Failed to create character"
      )
    );
  }

  const json = await response.json();
  const parsed = characterCreateResponseSchema.safeParse(json);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(
      `Create character response did not match expected shape: ${details}`
    );
  }
  return parsed.data;
}

export async function deleteCharacter(id: string): Promise<void> {
  const response = await fetch(`/api/characters/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    let body: ApiErrorPayload | undefined;
    try {
      body = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(
      getUserSafeApiError(response.status, body, "Failed to delete character")
    );
  }
}

export async function updateCharacterEditableFields(
  id: string,
  body: CharacterEditableUpdateBody
): Promise<CharacterDetail> {
  const response = await fetch(`/api/characters/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    let bodyPayload: ApiErrorPayload | undefined;
    try {
      bodyPayload = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(
      getUserSafeApiError(
        response.status,
        bodyPayload,
        "Failed to update character"
      )
    );
  }

  const json = await response.json();
  const parsed = characterDetailSchema.safeParse(json);
  if (!parsed.success) {
    // If write succeeded but response shape is stale, fetch canonical detail and proceed.
    try {
      return await getCharacterById(id);
    } catch {
      const details = parsed.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ");
      throw new Error(
        `Update character response did not match expected shape: ${details}`
      );
    }
  }
  return parsed.data;
}

export async function levelUpCharacter(
  id: string,
  body: CharacterLevelUpBody
): Promise<CharacterDetail> {
  const response = await fetch(
    `/api/characters/${encodeURIComponent(id)}/level-up`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );

  if (!response.ok) {
    let bodyPayload: ApiErrorPayload | undefined;
    try {
      bodyPayload = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(
      getUserSafeApiError(
        response.status,
        bodyPayload,
        "Failed to level up character"
      )
    );
  }

  const json = await response.json();
  const parsed = characterDetailSchema.safeParse(json);
  if (!parsed.success) {
    // If write succeeded but response shape is stale, fetch canonical detail and proceed.
    try {
      return await getCharacterById(id);
    } catch {
      const details = parsed.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ");
      throw new Error(
        `Level up response did not match expected shape: ${details}`
      );
    }
  }

  return parsed.data;
}

type HealthUpdateBody = {
  currentPhysicalHealth?: number;
  currentMentalHealth?: number;
  seriousPhysicalInjuries?: number;
  seriousTrauma?: number;
  deathSaves?: { successes: number; failures: number };
  madnessSaves?: { successes: number; failures: number };
  status?: Status;
  physicalHitsAtZero?: number;
  mentalHitsAtZero?: number;
};

type CombatInfoUpdateBody = {
  armourCurrentHP?: number;
  armourMod?: number;
  reactionsRemaining?: number;
};

export async function updateCharacterHealth(
  id: string,
  body: HealthUpdateBody
): Promise<CharacterDetail> {
  const response = await fetch(
    `/api/characters/${encodeURIComponent(id)}/health`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );

  if (!response.ok) {
    let body: ApiErrorPayload | undefined;
    try {
      body = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(
      getUserSafeApiError(response.status, body, "Failed to update health")
    );
  }

  const json = await response.json();
  const parsed = characterDetailSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error("Character response did not match expected shape");
  }
  return parsed.data;
}

export async function updateCharacterCombatInfo(
  id: string,
  body: CombatInfoUpdateBody
): Promise<CharacterDetail> {
  const response = await fetch(
    `/api/characters/${encodeURIComponent(id)}/combat-info`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );

  if (!response.ok) {
    let body: ApiErrorPayload | undefined;
    try {
      body = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(
      getUserSafeApiError(response.status, body, "Failed to update combat info")
    );
  }

  const json = await response.json();
  const parsed = characterDetailSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error("Character response did not match expected shape");
  }
  return parsed.data;
}

export type WalletEntry = WalletHolding;

export async function addWalletCurrency(
  characterId: string,
  currencyId: string,
  amount: number
): Promise<WalletEntry[]> {
  const response = await fetch(
    `/api/characters/${encodeURIComponent(characterId)}/wallet/add`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currencyId, amount }),
    }
  );

  if (!response.ok) {
    let body: ApiErrorPayload | undefined;
    try {
      body = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(
      getUserSafeApiError(response.status, body, "Failed to add currency")
    );
  }

  const json = await response.json();
  const parsed = walletListSchema.safeParse(json);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Wallet response did not match expected shape: ${details}`);
  }
  return parsed.data;
}

export async function quoteWalletExchange(
  characterId: string,
  sourceCurrencyId: string,
  destinationCurrencyId: string,
  amount: number
): Promise<CurrencyExchangeQuote> {
  const response = await fetch(
    `/api/characters/${encodeURIComponent(characterId)}/wallet/exchange/quote`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceCurrencyId,
        destinationCurrencyId,
        amount,
      }),
    }
  );

  if (!response.ok) {
    let body: ApiErrorPayload | undefined;
    try {
      body = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(
      getUserSafeApiError(response.status, body, "Failed to quote exchange")
    );
  }

  const json = await response.json();
  const parsed = currencyExchangeQuoteSchema.safeParse(json);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Exchange quote did not match expected shape: ${details}`);
  }
  return parsed.data;
}

export async function commitWalletExchange(
  characterId: string,
  sourceCurrencyId: string,
  destinationCurrencyId: string,
  amount: number
): Promise<WalletEntry[]> {
  const response = await fetch(
    `/api/characters/${encodeURIComponent(characterId)}/wallet/exchange/commit`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceCurrencyId,
        destinationCurrencyId,
        amount,
      }),
    }
  );

  if (!response.ok) {
    let body: ApiErrorPayload | undefined;
    try {
      body = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(
      getUserSafeApiError(response.status, body, "Failed to exchange currency")
    );
  }

  const json = await response.json();
  const parsed = currencyExchangeCommitSchema.safeParse(json);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(
      `Exchange response did not match expected shape: ${details}`
    );
  }
  return parsed.data.wallet;
}

export async function updateCharacterNotes(
  id: string,
  notes: CharacterNoteEntry[]
): Promise<CharacterDetail> {
  const response = await fetch(
    `/api/characters/${encodeURIComponent(id)}/notes`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(notes),
    }
  );

  if (!response.ok) {
    let body: ApiErrorPayload | undefined;
    try {
      body = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(
      getUserSafeApiError(response.status, body, "Failed to update notes")
    );
  }

  const json = await response.json();
  const parsed = characterDetailSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error("Character response did not match expected shape");
  }
  return parsed.data;
}

export async function getSoldierFavouriteWeaponChoices(
  characterId: string,
  signal?: AbortSignal
): Promise<SoldierFavouriteWeaponChoice[]> {
  const response = await fetch(
    `/api/characters/${encodeURIComponent(characterId)}/favourite-weapon`,
    {
      method: "GET",
      headers: { "Content-Type": "application/json" },
      signal,
    }
  );

  if (!response.ok) {
    let bodyPayload: ApiErrorPayload | undefined;
    try {
      bodyPayload = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(
      getUserSafeApiError(
        response.status,
        bodyPayload,
        "Failed to load favourite weapons"
      )
    );
  }

  const json: unknown = await response.json();
  const parsed = soldierFavouriteWeaponChoiceListSchema.safeParse(json);
  if (!parsed.success) {
    throw responseShapeError("Favourite weapons", parsed.error);
  }
  return parsed.data.weapons;
}

export async function updateCharacterFavouriteWeapon(
  id: string,
  body: SoldierFavouriteWeaponUpdate
): Promise<CharacterDetail> {
  const response = await fetch(
    `/api/characters/${encodeURIComponent(id)}/favourite-weapon`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );

  if (!response.ok) {
    let bodyPayload: ApiErrorPayload | undefined;
    try {
      bodyPayload = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(
      getUserSafeApiError(
        response.status,
        bodyPayload,
        "Failed to update favourite weapon"
      )
    );
  }

  const json = await response.json();
  const parsed = characterDetailSchema.safeParse(json);
  if (!parsed.success) {
    try {
      return await getCharacterById(id);
    } catch {
      throw new Error("Character response did not match expected shape");
    }
  }
  return parsed.data;
}

export async function subtractWalletCurrency(
  characterId: string,
  currencyId: string,
  amount: number
): Promise<WalletEntry[]> {
  const response = await fetch(
    `/api/characters/${encodeURIComponent(characterId)}/wallet/subtract`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currencyId, amount }),
    }
  );

  if (!response.ok) {
    let body: ApiErrorPayload | undefined;
    try {
      body = (await response.json()) as ApiErrorPayload;
    } catch {
      // ignore
    }
    throw new Error(
      getUserSafeApiError(response.status, body, "Failed to subtract currency")
    );
  }

  const json = await response.json();
  const parsed = walletListSchema.safeParse(json);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Wallet response did not match expected shape: ${details}`);
  }
  return parsed.data;
}
