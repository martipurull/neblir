import {
  CATALOGUE_ENVIRONMENT_LABELS,
  type CatalogueEnvironment,
} from "@/app/lib/catalogueSyncEnv";

const DEVELOPMENT_FRAME_FILL = "#AEBBC1";
const LOCAL_FRAME_FILL = "#EEAAB0";

export function catalogueEnvironmentFrame(
  environment: CatalogueEnvironment | undefined
): { label: string; color: string } | null {
  if (environment === "development") {
    return {
      label: CATALOGUE_ENVIRONMENT_LABELS.development,
      color: DEVELOPMENT_FRAME_FILL,
    };
  }
  if (environment === "local") {
    return {
      label: CATALOGUE_ENVIRONMENT_LABELS.local,
      color: LOCAL_FRAME_FILL,
    };
  }
  return null;
}
