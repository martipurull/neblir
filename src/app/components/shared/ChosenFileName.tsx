type ChosenFileNameProps = {
  /** "Selected" after a new choice, "Current file" for the stored file. */
  label: "Selected" | "Current file";
  fileName: string;
  fileSizeBytes: number;
  /** Page surfaces use dark text. Modal surfaces use the dark shell. */
  surface?: "page" | "modal";
};

/** Name and size line under a game-modal file picker. */
export function ChosenFileName({
  label,
  fileName,
  fileSizeBytes,
  surface = "modal",
}: ChosenFileNameProps) {
  const sizeKb = Math.ceil(fileSizeBytes / 1024);
  return (
    <p
      className={
        surface === "page"
          ? "mt-1 text-xs text-black/70"
          : "mt-1 text-xs text-white/70"
      }
    >
      {label}: {fileName} ({sizeKb} KB)
    </p>
  );
}
