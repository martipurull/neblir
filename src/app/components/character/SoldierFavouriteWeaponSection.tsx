"use client";

import { SelectDropdown } from "@/app/components/shared/SelectDropdown";
import { ImageLoadingSkeleton } from "@/app/components/shared/ImageLoadingSkeleton";
import { StoredRichTextHtml } from "@/app/components/shared/StoredRichTextHtml";
import type {
  Path,
  SoldierFavouriteWeaponChoice,
  SoldierFavouriteWeaponUpdate,
} from "@/app/lib/types/path";
import {
  getSoldierFavouriteWeaponChoices,
  updateCharacterFavouriteWeapon,
} from "@/lib/api/character";
import { useImageUrls } from "@/hooks/use-image-urls";
import { PathName } from "@prisma/client";
import { SignedRemoteImage } from "@/app/components/shared/SignedRemoteImage";
import type { KeyedMutator } from "swr";
import type { CharacterDetail } from "@/app/lib/types/character";
import { useCallback, useEffect, useMemo, useState } from "react";

const SOLDIER_FAVOURITE_WEAPON_REMINDER =
  "With this favourite weapon, you can make two Attacks using only one Action. This is a reminder only—it does not depend on having the weapon in your inventory.";

function favouriteWeaponChoiceLabel(
  choice: SoldierFavouriteWeaponChoice
): string {
  if (choice.sourceType === "UNIQUE_ITEM") return `${choice.name} (unique)`;
  if (choice.sourceType === "CUSTOM_ITEM") return `${choice.name} (custom)`;
  return choice.name;
}

function encodeFavouriteWeaponValue(
  choice: Pick<SoldierFavouriteWeaponChoice, "sourceType" | "id">
): string {
  return `${choice.sourceType}:${choice.id}`;
}

function decodeFavouriteWeaponValue(
  value: string
): SoldierFavouriteWeaponUpdate["favouriteWeapon"] | undefined {
  if (value === "") return null;
  const separator = value.indexOf(":");
  if (separator <= 0) return undefined;
  const sourceType = value.slice(0, separator);
  const recordId = value.slice(separator + 1);
  if (
    recordId === "" ||
    (sourceType !== "GLOBAL_ITEM" &&
      sourceType !== "CUSTOM_ITEM" &&
      sourceType !== "UNIQUE_ITEM")
  ) {
    return undefined;
  }
  return { sourceType, recordId };
}

export interface SoldierFavouriteWeaponSectionProps {
  path: Path;
  characterId: string;
  readOnly?: boolean;
  mutate?: KeyedMutator<CharacterDetail | null>;
}

export function SoldierFavouriteWeaponSection({
  path,
  characterId,
  readOnly = false,
  mutate,
}: SoldierFavouriteWeaponSectionProps) {
  const isSoldier = path.name === PathName.SOLDIER;
  const showPicker = isSoldier && !readOnly && mutate != null;

  const [weaponOptions, setWeaponOptions] = useState<
    { value: string; label: string }[]
  >([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const favouriteWeapon = path.favouriteWeapon ?? null;
  const selectedValue = favouriteWeapon
    ? encodeFavouriteWeaponValue(favouriteWeapon)
    : "";

  useEffect(() => {
    if (!showPicker) {
      return;
    }
    let cancelled = false;
    setOptionsLoading(true);
    setOptionsError(null);
    void getSoldierFavouriteWeaponChoices(characterId)
      .then((weapons) => {
        if (cancelled) return;
        setWeaponOptions(
          weapons.map((weapon) => ({
            value: encodeFavouriteWeaponValue(weapon),
            label: favouriteWeaponChoiceLabel(weapon),
          }))
        );
      })
      .catch(() => {
        if (!cancelled) {
          setOptionsError("Could not load weapons.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setOptionsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [characterId, showPicker]);

  const imageEntries = useMemo(
    () =>
      favouriteWeapon?.imageKey
        ? [
            {
              id: `soldier-fav-${favouriteWeapon.sourceType}-${favouriteWeapon.id}`,
              imageKey: favouriteWeapon.imageKey,
            },
          ]
        : [],
    [favouriteWeapon]
  );
  const imageUrls = useImageUrls(imageEntries);
  const imageUrl = favouriteWeapon
    ? imageUrls[
        `soldier-fav-${favouriteWeapon.sourceType}-${favouriteWeapon.id}`
      ]
    : undefined;

  const handleSelect = useCallback(
    async (value: string) => {
      if (readOnly || !mutate || value === selectedValue) {
        return;
      }
      const favouriteWeaponChoice = decodeFavouriteWeaponValue(value);
      if (favouriteWeaponChoice === undefined) {
        return;
      }
      setSaving(true);
      try {
        await mutate(
          async (prev) => {
            if (!prev) return prev;
            return updateCharacterFavouriteWeapon(characterId, {
              pathId: path.id,
              favouriteWeapon: favouriteWeaponChoice,
            });
          },
          { revalidate: false }
        );
      } catch {
        // prior data retained by SWR
      } finally {
        setSaving(false);
      }
    },
    [characterId, mutate, path.id, readOnly, selectedValue]
  );

  if (!isSoldier) {
    return null;
  }

  return (
    <div className="mt-3 border-t border-black/15 pt-3">
      <p className="text-[0.65rem] font-bold uppercase tracking-wider text-black/55">
        Favourite weapon
      </p>
      <p className="mt-1 text-xs leading-snug text-black/70">
        {SOLDIER_FAVOURITE_WEAPON_REMINDER}
      </p>

      {showPicker ? (
        <div className="mt-3">
          {optionsError ? (
            <p className="text-sm text-neblirDanger-600">{optionsError}</p>
          ) : (
            <SelectDropdown
              id={`soldier-favourite-weapon-${path.id}`}
              label="Favourite weapon"
              showLabel={false}
              placeholder={
                optionsLoading ? "Loading weapons…" : "Select a weapon"
              }
              value={selectedValue}
              options={weaponOptions}
              disabled={optionsLoading || saving}
              onChange={(value) => {
                void handleSelect(value);
              }}
            />
          )}
        </div>
      ) : null}

      {favouriteWeapon ? (
        <div className="mt-3 flex gap-3 rounded-md border border-black/15 bg-paleBlue/15 p-3">
          {favouriteWeapon.imageKey ? (
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md border border-black/10 bg-paleBlue/30">
              {imageUrl ? (
                <SignedRemoteImage
                  src={imageUrl}
                  imageKey={favouriteWeapon.imageKey ?? undefined}
                  alt=""
                  width={64}
                  height={64}
                  className="h-16 w-16 object-cover object-center"
                />
              ) : imageUrl === undefined ? (
                <ImageLoadingSkeleton
                  variant="item"
                  className="h-full w-full"
                />
              ) : null}
            </div>
          ) : null}
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-black">{favouriteWeapon.name}</p>
            <StoredRichTextHtml
              content={favouriteWeapon.description}
              className="mt-1 text-sm leading-snug text-black/85"
            />
          </div>
        </div>
      ) : (
        <p className="mt-3 text-sm text-black/55">
          {readOnly
            ? "No favourite weapon chosen."
            : "Choose a weapon above to remember your Soldier favourite."}
        </p>
      )}
    </div>
  );
}
