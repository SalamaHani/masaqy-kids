import type { ReactElement } from 'react';
import type { StudioItem } from '@masaqy/contracts';

const O = { stroke: '#2b2238', strokeWidth: 3, strokeLinejoin: 'round' as const };

/** Colourful vector stickers drawn in a 100×100 box, so they look the same on screen and in the saved PNG. */
export const STICKERS: Record<string, ReactElement> = {
  star: (
    <polygon
      points="50,6 62,38 96,38 68,58 79,92 50,72 21,92 32,58 4,38 38,38"
      fill="#fdd835"
      {...O}
    />
  ),
  heart: (
    <path
      d="M50 88 C10 60 4 34 22 20 C36 10 48 20 50 30 C52 20 64 10 78 20 C96 34 90 60 50 88Z"
      fill="#ef5350"
      {...O}
    />
  ),
  sun: (
    <g>
      {Array.from({ length: 8 }, (_, i) => (
        <line
          key={i}
          x1="50"
          y1="6"
          x2="50"
          y2="20"
          transform={`rotate(${i * 45} 50 50)`}
          stroke="#fb8c00"
          strokeWidth="6"
          strokeLinecap="round"
        />
      ))}
      <circle cx="50" cy="50" r="24" fill="#fdd835" {...O} />
    </g>
  ),
  moon: <path d="M64 8 A42 42 0 1 0 92 70 A34 34 0 1 1 64 8Z" fill="#fff59d" {...O} />,
  cloud: (
    <path
      d="M24 74 A16 16 0 0 1 22 42 A22 22 0 0 1 62 32 A18 18 0 0 1 84 50 A12 12 0 0 1 80 74Z"
      fill="#e3f2fd"
      {...O}
    />
  ),
  flower: (
    <g>
      <path d="M50 60 L50 96" stroke="#43a047" strokeWidth="6" strokeLinecap="round" />
      {Array.from({ length: 6 }, (_, i) => (
        <ellipse
          key={i}
          cx="50"
          cy="22"
          rx="11"
          ry="17"
          transform={`rotate(${i * 60} 50 40)`}
          fill="#f48fb1"
          {...O}
        />
      ))}
      <circle cx="50" cy="40" r="10" fill="#fdd835" {...O} />
    </g>
  ),
  rocket: (
    <g>
      <path d="M50 4 C70 20 72 50 66 72 L34 72 C28 50 30 20 50 4Z" fill="#eceff1" {...O} />
      <path d="M34 56 L18 80 L36 74Z M66 56 L82 80 L64 74Z" fill="#ef5350" {...O} />
      <circle cx="50" cy="36" r="9" fill="#4fc3f7" {...O} />
      <path d="M40 74 L50 96 L60 74Z" fill="#fb8c00" {...O} />
    </g>
  ),
  robot: (
    <g>
      <line x1="50" y1="6" x2="50" y2="18" stroke="#2b2238" strokeWidth="4" />
      <circle cx="50" cy="6" r="5" fill="#ef5350" {...O} />
      <rect x="22" y="18" width="56" height="40" rx="10" fill="#90caf9" {...O} />
      <circle cx="38" cy="38" r="7" fill="#ffffff" {...O} />
      <circle cx="62" cy="38" r="7" fill="#ffffff" {...O} />
      <rect x="28" y="62" width="44" height="32" rx="8" fill="#7e57c2" {...O} />
    </g>
  ),
  fish: (
    <g>
      <path d="M8 50 C30 20 64 20 78 50 C64 80 30 80 8 50Z" fill="#ffb74d" {...O} />
      <path d="M76 50 L96 30 L96 70Z" fill="#fb8c00" {...O} />
      <circle cx="28" cy="46" r="5" fill="#2b2238" />
    </g>
  ),
  tree: (
    <g>
      <rect x="42" y="60" width="16" height="34" rx="3" fill="#8d6e63" {...O} />
      <circle cx="50" cy="38" r="30" fill="#66bb6a" {...O} />
    </g>
  ),
};

type ShapeItem = Extract<StudioItem, { k: 'shape' }>;

function starPoints(x: number, y: number, s: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? s / 5 : s / 2;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

/** A studio shape, centred on (x, y) with size s. */
export function StudioShape({ item, outline }: { item: ShapeItem; outline?: string }) {
  const { x, y, s, c } = item;
  const p = {
    fill: c,
    stroke: outline ?? 'rgba(0,0,0,0.25)',
    strokeWidth: outline ? 4 : 2,
    strokeLinejoin: 'round' as const,
  };
  switch (item.shape) {
    case 'rect':
      return <rect x={x - s / 2} y={y - s / 2} width={s} height={s} rx={s * 0.08} {...p} />;
    case 'circle':
      return <circle cx={x} cy={y} r={s / 2} {...p} />;
    case 'triangle':
      return (
        <polygon
          points={`${x},${y - s / 2} ${x + s / 2},${y + s / 2} ${x - s / 2},${y + s / 2}`}
          {...p}
        />
      );
    case 'star':
      return <polygon points={starPoints(x, y, s)} {...p} />;
    case 'heart': {
      const k = s / 100;
      return (
        <path
          transform={`translate(${x - s / 2} ${y - s / 2}) scale(${k})`}
          d="M50 92 C10 62 2 34 20 18 C36 6 48 18 50 28 C52 18 64 6 80 18 C98 34 90 62 50 92Z"
          {...p}
          strokeWidth={p.strokeWidth / k}
        />
      );
    }
  }
}
