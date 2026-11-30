import { DOCUMENT_IMAGE_MAX_SIZE_BYTES } from "@/app/lib/constants/uploadLimits";
import { characterSheetHref } from "@/app/lib/navParent";
import { importCharacterPortFile } from "@/lib/api/characterPort";
import { getUserSafeErrorMessage } from "@/lib/userSafeError";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function useCharacterPortImport() {
  const router = useRouter();
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [chosenFile, setChosenFile] = useState<File | null>(null);

  const importFile = (file: File | null) => {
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
        router.push(characterSheetHref({ characterId: imported.characterId }));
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
  };

  return { importing, importError, chosenFile, importFile };
}
