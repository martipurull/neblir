"use client";

import { ErrorState } from "@/app/components/shared/ErrorState";
import { InfoCard } from "@/app/components/shared/InfoCard";
import { LoadingState } from "@/app/components/shared/LoadingState";
import { PageSection } from "@/app/components/shared/PageSection";
import { PageSubtitle } from "@/app/components/shared/PageSubtitle";
import { PageTitle } from "@/app/components/shared/PageTitle";
import { ResourceListCard } from "@/app/components/shared/ResourceListCard";
import { formatStoredToken } from "@/app/lib/formatStoredToken";
import { characterSheetHref, createCharacterHref } from "@/app/lib/navParent";
import { useCharacters } from "@/hooks/use-characters";
import { useImageUrls } from "@/hooks/use-image-urls";
import Link from "next/link";
import React, { useMemo } from "react";

const CharactersPage: React.FC = () => {
  const { characters, loading, error, refetch } = useCharacters();
  const imageEntries = useMemo(
    () =>
      characters.map((character) => ({
        id: character.id,
        imageKey: character.avatarKey,
      })),
    [characters]
  );
  const avatarUrls = useImageUrls(imageEntries);

  return (
    <PageSection>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div>
          <PageTitle>Characters</PageTitle>
          <PageSubtitle>
            Create and manage your character sheets, inventory, and progression.
          </PageSubtitle>
        </div>
        <Link
          href={createCharacterHref({ fresh: true })}
          className="inline-flex shrink-0 items-center justify-center rounded-md border border-black bg-black px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-black/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-black"
        >
          Create Character
        </Link>
      </div>
      <InfoCard border={false}>
        {loading && <LoadingState text="Loading characters..." />}

        {!loading && error && (
          <ErrorState message={error} onRetry={refetch} retryLabel="Retry" />
        )}

        {!loading && !error && characters.length === 0 && (
          <p className="text-sm text-black">No characters found.</p>
        )}

        {!loading && !error && characters.length > 0 && (
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {characters.map((character) => {
              const imageUrl = character.avatarKey
                ? (avatarUrls[character.id] ?? undefined)
                : null;

              return (
                <ResourceListCard
                  key={character.id}
                  href={characterSheetHref({ characterId: character.id })}
                  title={`${character.name}${character.surname ? ` ${character.surname}` : ""}`}
                  subtitle={
                    <>
                      LVL {character.level} ·{" "}
                      {character.paths.length > 0
                        ? character.paths.map(formatStoredToken).join(" / ")
                        : "No path"}
                    </>
                  }
                  imageUrl={imageUrl}
                  imageKey={character.avatarKey}
                  imageAlt={`${character.name} avatar`}
                  status={character.healthStatus}
                />
              );
            })}
          </div>
        )}
      </InfoCard>
    </PageSection>
  );
};

export default CharactersPage;
