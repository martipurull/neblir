import {
  characterStatusMark,
  type PortraitGlyph as PortraitGlyphKind,
} from "@/app/lib/characterStatusMark";
import type { Status } from "@prisma/client";

type PortraitGlyphProps = {
  status?: Status | null;
};

/** Glance mark over a character portrait. Colour, glyph, and stroke come from the status mark. */
export function PortraitGlyph({ status }: PortraitGlyphProps) {
  if (status == null) return null;
  const mark = characterStatusMark(status);
  if (mark.portrait == null || mark.textClassName == null) return null;

  const strokeUnits = 1 / mark.portrait.strokeFraction;
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${strokeUnits} ${strokeUnits}`}
      fill="none"
      className={`pointer-events-none absolute inset-0 z-10 h-full w-full ${mark.textClassName}`}
    >
      <GlyphShape glyph={mark.portrait.glyph} strokeUnits={strokeUnits} />
    </svg>
  );
}

function GlyphShape({
  glyph,
  strokeUnits,
}: {
  glyph: PortraitGlyphKind;
  strokeUnits: number;
}) {
  switch (glyph) {
    case "cross":
      return <Cross strokeUnits={strokeUnits} />;
    case "exclamation":
      return <Exclamation strokeUnits={strokeUnits} />;
  }
}

const STROKE = 1;

function Cross({ strokeUnits }: { strokeUnits: number }) {
  return (
    <g stroke="currentColor" strokeWidth={STROKE} strokeLinecap="butt">
      <line x1={0} y1={0} x2={strokeUnits} y2={strokeUnits} />
      <line x1={strokeUnits} y1={0} x2={0} y2={strokeUnits} />
    </g>
  );
}

function Exclamation({ strokeUnits }: { strokeUnits: number }) {
  const center = strokeUnits / 2;
  const dotRadius = STROKE / 2;
  const gap = STROKE;
  const stemBottom = strokeUnits - STROKE - gap;
  return (
    <g>
      <line
        x1={center}
        y1={0}
        x2={center}
        y2={stemBottom}
        stroke="currentColor"
        strokeWidth={STROKE}
        strokeLinecap="butt"
      />
      <circle
        cx={center}
        cy={strokeUnits - dotRadius}
        r={dotRadius}
        fill="currentColor"
      />
    </g>
  );
}
