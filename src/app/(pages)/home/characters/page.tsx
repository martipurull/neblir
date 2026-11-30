"use client";

import { ChosenFileName } from "@/app/components/shared/ChosenFileName";
import { ErrorState } from "@/app/components/shared/ErrorState";
import { FilePicker } from "@/app/components/shared/FilePicker";
import { InfoCard } from "@/app/components/shared/InfoCard";
import { LoadingState } from "@/app/components/shared/LoadingState";
import { PageSection } from "@/app/components/shared/PageSection";
import { PageSubtitle } from "@/app/components/shared/PageSubtitle";
import { PageTitle } from "@/app/components/shared/PageTitle";
import { ResourceListCard } from "@/app/components/shared/ResourceListCard";
import { DOCUMENT_IMAGE_MAX_SIZE_BYTES } from "@/app/lib/constants/uploadLimits";
import { formatStoredToken } from "@/app/lib/formatStoredToken";
import { characterSheetHref, createCharacterHref } from "@/app/lib/navParent";
import { useCharacters } from "@/hooks/use-characters";
import { useImageUrls } from "@/hooks/use-image-urls";
import { useUser } from "@/hooks/use-user";
import { importCharacterPortFile } from "@/lib/api/characterPort";
import { getUserSafeErrorMessage } from "@/lib/userSafeError";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useMemo, useState } from "react";

const CharactersPage: React.FC = () => {
  const router = useRouter();
  const { user } = useUser();
  const { characters, loading, error, refetch } = useCharacters();
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [chosenFile, setChosenFile] = useState<File | null>(null);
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
        <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
          <div className="flex flex-wrap items-center gap-2">
            {user?.isSuperAdmin ? (
              <FilePicker
                id="import-character-port"
                chrome="button"
                surface="page"
                buttonLabel={importing ? "Importing…" : "Import character"}
                accept="application/json,.json"
                disabled={importing}
                onFile={(file) => {
                  if (!file) return;
                  setChosenFile(file);
                  setImportError(null);
                  const isJson =
                    file.type === "application/json" ||
                    file.name.toLowerCase().endsWith(".json");
                  if (!isJson) {
                    setImportError("Choose a character port file");
                    return;
                  }
                  if (file.size === 0) {
                    setImportError("Character port file is not valid");
                    return;
                  }
                  if (file.size > DOCUMENT_IMAGE_MAX_SIZE_BYTES) {
                    setImportError("File must be 50MB or smaller");
                    return;
                  }
                  setImporting(true);
                  void importCharacterPortFile(file)
                    .then((imported) => {
                      router.push(
                        characterSheetHref({
                          characterId: imported.characterId,
                        })
                      );
                    })
                    .catch((importFailure: unknown) => {
                      setImportError(
                        getUserSafeErrorMessage(
                          importFailure,
                          "Could not import this character"
                        )
                      );
                    })
                    .finally(() => {
                      setImporting(false);
                    });
                }}
              />
            ) : null}
            <Link
              href={createCharacterHref({ fresh: true })}
              className="inline-flex shrink-0 items-center justify-center rounded-md border border-black bg-black px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-black/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-black"
            >
              Create Character
            </Link>
          </div>
          {chosenFile ? (
            <ChosenFileName
              label="Selected"
              fileName={chosenFile.name}
              fileSizeBytes={chosenFile.size}
              surface="page"
            />
          ) : null}
          {importError ? (
            <p className="text-sm text-neblirDanger">{importError}</p>
          ) : null}
        </div>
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
