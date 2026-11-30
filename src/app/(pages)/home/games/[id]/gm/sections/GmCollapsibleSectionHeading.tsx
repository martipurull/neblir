import { Button } from "@/app/components/shared/Button";
import { gmSectionTitleTextClassName } from "./GmSectionTitle";

type GmCollapsibleSectionHeadingProps = {
  title: string;
  open: boolean;
  panelId: string;
  onToggle: () => void;
};

export function GmCollapsibleSectionHeading({
  title,
  open,
  panelId,
  onToggle,
}: GmCollapsibleSectionHeadingProps) {
  return (
    <div className={`flex items-center gap-2${open ? " mb-6" : ""}`}>
      <Button
        type="button"
        variant="lightChevronExpand"
        fullWidth={false}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? `Collapse ${title}` : `Expand ${title}`}
        onClick={onToggle}
      >
        <span aria-hidden="true">{open ? "▾" : "▸"}</span>
      </Button>
      <h2 className={gmSectionTitleTextClassName}>{title}</h2>
    </div>
  );
}
