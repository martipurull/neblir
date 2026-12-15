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
  if (
    mark.glyph == null ||
    mark.textClassName == null ||
    mark.strokeFraction == null
  ) {
    return null;
  }

  const side = 1 / mark.strokeFraction;
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${side} ${side}`}
      fill="none"
      className={`pointer-events-none absolute inset-0 z-10 h-full w-full ${mark.textClassName}`}
    >
      <GlyphShape glyph={mark.glyph} side={side} />
    </svg>
  );
}

function GlyphShape({
  glyph,
  side,
}: {
  glyph: PortraitGlyphKind;
  side: number;
}) {
  switch (glyph) {
    case "cross":
      return <Cross side={side} />;
    case "exclamation":
      return <Exclamation side={side} />;
  }
}

const STROKE = 1;

function Cross({ side }: { side: number }) {
  return (
    <g stroke="currentColor" strokeWidth={STROKE} strokeLinecap="butt">
      <line x1={0} y1={0} x2={side} y2={side} />
      <line x1={side} y1={0} x2={0} y2={side} />
    </g>
  );
}

function Exclamation({ side }: { side: number }) {
  const center = side / 2;
  const dotRadius = STROKE / 2;
  const gap = STROKE;
  const stemBottom = side - STROKE - gap;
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
        cy={side - dotRadius}
        r={dotRadius}
        fill="currentColor"
      />
    </g>
  );
}
