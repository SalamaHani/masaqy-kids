import type { ReactElement } from 'react';
import type { SceneActor, SceneBackdrop, STUDIO_STICKERS, StoryScene } from '@masaqy/contracts';

type StudioSticker = (typeof STUDIO_STICKERS)[number];
import { STICKERS } from './stickers';

const O = {
  stroke: '#2b2238',
  strokeWidth: 3,
  strokeLinejoin: 'round' as const,
  strokeLinecap: 'round' as const,
};

/** Story and game characters, drawn in a 100×100 box like the studio stickers. */
export const ACTORS: Record<SceneActor, ReactElement> = {
  ...(STICKERS as Record<StudioSticker, ReactElement>),
  cat: (
    <g>
      <path d="M22 40 L26 12 L44 30 Z M78 40 L74 12 L56 30 Z" fill="#ffb74d" {...O} />
      <ellipse cx="50" cy="56" rx="34" ry="30" fill="#ffb74d" {...O} />
      <circle cx="38" cy="52" r="4" fill="#2b2238" />
      <circle cx="62" cy="52" r="4" fill="#2b2238" />
      <path
        d="M46 62 L50 66 L54 62 M50 66 Q44 72 40 68 M50 66 Q56 72 60 68"
        fill="none"
        {...O}
        strokeWidth={2.5}
      />
    </g>
  ),
  bird: (
    <g>
      <ellipse cx="48" cy="56" rx="30" ry="24" fill="#4fc3f7" {...O} />
      <path d="M40 50 Q50 34 64 52 Q52 58 40 50Z" fill="#0288d1" {...O} />
      <circle cx="66" cy="44" r="14" fill="#4fc3f7" {...O} />
      <circle cx="70" cy="42" r="3" fill="#2b2238" />
      <path d="M80 44 L94 48 L80 52Z" fill="#fb8c00" {...O} />
    </g>
  ),
  house: (
    <g>
      <rect x="20" y="46" width="60" height="46" fill="#fff3e0" {...O} />
      <path d="M12 50 L50 14 L88 50Z" fill="#ef5350" {...O} />
      <rect x="42" y="64" width="16" height="28" fill="#8d6e63" {...O} />
      <rect x="26" y="56" width="12" height="12" fill="#81d4fa" {...O} />
      <rect x="62" y="56" width="12" height="12" fill="#81d4fa" {...O} />
    </g>
  ),
  planet: (
    <g>
      <ellipse cx="50" cy="52" rx="46" ry="12" fill="none" stroke="#ffcc80" strokeWidth="6" />
      <circle cx="50" cy="50" r="28" fill="#ab47bc" {...O} />
      <path d="M4 52 A46 12 0 0 0 96 52" fill="none" stroke="#ffcc80" strokeWidth="6" />
    </g>
  ),
  car: (
    <g>
      <path d="M8 66 L14 46 L34 44 L44 30 L70 30 L82 46 L92 50 L92 66Z" fill="#1e88e5" {...O} />
      <path d="M48 36 L66 36 L74 46 L44 46Z" fill="#b3e5fc" {...O} />
      <circle cx="28" cy="68" r="10" fill="#37474f" {...O} />
      <circle cx="74" cy="68" r="10" fill="#37474f" {...O} />
    </g>
  ),
  bulb: (
    <g>
      <path
        d="M50 8 A30 30 0 0 1 68 62 L66 72 L34 72 L32 62 A30 30 0 0 1 50 8Z"
        fill="#fff176"
        {...O}
      />
      <rect x="36" y="72" width="28" height="16" rx="3" fill="#90a4ae" {...O} />
      <path d="M42 50 L46 60 L50 48 L54 60 L58 50" fill="none" stroke="#fb8c00" strokeWidth="3" />
    </g>
  ),
  book: (
    <g>
      <path
        d="M50 26 Q30 16 8 22 L8 82 Q30 76 50 86 Q70 76 92 82 L92 22 Q70 16 50 26Z"
        fill="#ffffff"
        {...O}
      />
      <path d="M50 26 L50 86" {...O} fill="none" />
      <path
        d="M18 36 L40 38 M18 48 L40 50 M60 38 L82 36 M60 50 L82 48"
        {...O}
        fill="none"
        strokeWidth={2}
      />
    </g>
  ),
  kid: (
    <g>
      <rect x="30" y="52" width="40" height="38" rx="14" fill="#7e57c2" {...O} />
      <circle cx="50" cy="32" r="20" fill="#ffcc80" {...O} />
      <path d="M30 28 Q34 8 54 12 Q70 14 70 30 Q60 20 44 22 Q36 22 30 28Z" fill="#5d4037" {...O} />
      <circle cx="43" cy="33" r="2.5" fill="#2b2238" />
      <circle cx="57" cy="33" r="2.5" fill="#2b2238" />
      <path d="M44 41 Q50 46 56 41" fill="none" {...O} strokeWidth={2.5} />
    </g>
  ),
};

const W = 400;
const H = 250;

const BACKDROPS: Record<SceneBackdrop, ReactElement> = {
  meadow: (
    <g>
      <rect width={W} height={H} fill="#bbdefb" />
      <ellipse cx="90" cy="190" rx="160" ry="60" fill="#a5d6a7" />
      <ellipse cx="320" cy="200" rx="180" ry="60" fill="#81c784" />
      <rect y="200" width={W} height="50" fill="#66bb6a" />
    </g>
  ),
  sea: (
    <g>
      <rect width={W} height={H} fill="#4fc3f7" />
      <rect y="40" width={W} height="210" fill="#0288d1" />
      <path
        d="M0 40 Q25 30 50 40 T100 40 T150 40 T200 40 T250 40 T300 40 T350 40 T400 40"
        fill="none"
        stroke="#e1f5fe"
        strokeWidth="4"
      />
      <ellipse cx="200" cy="262" rx="260" ry="40" fill="#ffe082" />
    </g>
  ),
  space: (
    <g>
      <rect width={W} height={H} fill="#1a1440" />
      {[20, 70, 130, 180, 240, 300, 350, 380, 50, 210, 330, 110].map((x, i) => (
        <circle
          key={i}
          cx={x}
          cy={((i * 47) % 230) + 10}
          r={i % 3 ? 1.5 : 2.5}
          fill="#ffffff"
          opacity={0.8}
        />
      ))}
    </g>
  ),
  city: (
    <g>
      <rect width={W} height={H} fill="#b3e5fc" />
      {[0, 60, 110, 180, 240, 300, 350].map((x, i) => (
        <rect
          key={x}
          x={x}
          y={90 + ((i * 37) % 60)}
          width="50"
          height="200"
          fill={i % 2 ? '#90a4ae' : '#b0bec5'}
        />
      ))}
      <rect y="215" width={W} height="35" fill="#616161" />
      <path d="M0 232 H400" stroke="#ffffff" strokeWidth="3" strokeDasharray="20 16" />
    </g>
  ),
  night: (
    <g>
      <rect width={W} height={H} fill="#283593" />
      {[30, 90, 150, 260, 330, 370, 200].map((x, i) => (
        <circle key={x} cx={x} cy={20 + ((i * 29) % 90)} r="2" fill="#fff9c4" />
      ))}
      <rect y="205" width={W} height="45" fill="#1b5e20" />
    </g>
  ),
  lab: (
    <g>
      <rect width={W} height={H} fill="#e8eaf6" />
      <rect x="30" y="40" width="120" height="8" fill="#9fa8da" />
      <rect x="250" y="40" width="120" height="8" fill="#9fa8da" />
      <rect y="185" width={W} height="65" fill="#c5cae9" />
      <rect y="180" width={W} height="10" fill="#7986cb" />
    </g>
  ),
  desert: (
    <g>
      <rect width={W} height={H} fill="#ffe0b2" />
      <ellipse cx="100" cy="230" rx="200" ry="70" fill="#ffcc80" />
      <ellipse cx="330" cy="240" rx="200" ry="60" fill="#ffb74d" />
    </g>
  ),
  classroom: (
    <g>
      <rect width={W} height={H} fill="#fff8e1" />
      <rect
        x="110"
        y="30"
        width="180"
        height="100"
        rx="6"
        fill="#2e7d32"
        stroke="#8d6e63"
        strokeWidth="8"
      />
      <rect y="195" width={W} height="55" fill="#d7ccc8" />
    </g>
  ),
};

/** A story picture: a backdrop and its actors (positions and sizes in % of the frame). */
export function SceneView({
  scene,
  className,
  title,
}: {
  scene: StoryScene;
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {BACKDROPS[scene.bg]}
      {scene.actors.map((a, i) => {
        const s = (a.s / 100) * W;
        return (
          <g
            key={i}
            transform={`translate(${(a.x / 100) * W - s / 2} ${(a.y / 100) * H - s / 2}) scale(${s / 100})`}
          >
            {ACTORS[a.a]}
          </g>
        );
      })}
    </svg>
  );
}

export function ActorIcon({ a, className }: { a: SceneActor; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      {ACTORS[a]}
    </svg>
  );
}
