import type { SVGProps } from 'react';
import type { TemplateArt, TemplateShape } from '@masaqy/contracts';

type Paint = Omit<SVGProps<SVGElement>, 'ref'> & Record<`data-${string}`, string | number>;

/** One shape of a coloring drawing (ADR 0018: drawings are stored as shapes, never as raw SVG). */
export function ArtShape({ s, ...paint }: { s: TemplateShape } & Paint) {
  const p = { ...paint, transform: s.tf } as Record<string, unknown>;
  switch (s.t) {
    case 'path':
      return <path d={s.d} {...p} />;
    case 'circle':
      return <circle cx={s.cx} cy={s.cy} r={s.r} {...p} />;
    case 'ellipse':
      return <ellipse cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} {...p} />;
    case 'rect':
      return <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} {...p} />;
    case 'polygon':
      return <polygon points={s.points.join(' ')} {...p} />;
  }
}

export const outlineWidth = (art: TemplateArt) => Math.max(1.5, Math.max(art.w, art.h) / 130);

/** A small uncoloured preview of a drawing (the template picker, the admin list). */
export function ArtPreview({
  art,
  fills,
  className,
}: {
  art: TemplateArt;
  fills?: Record<string, string>;
  className?: string;
}) {
  const sw = outlineWidth(art);
  return (
    <svg
      viewBox={`0 0 ${art.w} ${art.h}`}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect width={art.w} height={art.h} fill="#ffffff" />
      {art.regions.map((s, i) => (
        <ArtShape
          key={i}
          s={s}
          fill={fills?.[i] ?? '#ffffff'}
          stroke="#2b2238"
          strokeWidth={sw}
          strokeLinejoin="round"
        />
      ))}
      {art.lines.map((s, i) => (
        <ArtShape
          key={`l${i}`}
          s={s}
          fill="none"
          stroke="#2b2238"
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
