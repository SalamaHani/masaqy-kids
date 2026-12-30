// shadcn/ui flags as used on the INVEX website (Desktop/INVEX/src/components/ui/flags.tsx),
// copied 2026-12-03 so both sites share one navigation; cn comes from @masaqy/ui.
/**
 * Flags for the language switch, drawn inline so they need no image request
 * and stay crisp at 20px. Both are purely decorative — the switch carries its
 * own accessible name.
 */

type Props = { className?: string };

/** Saudi Arabia — the Arabic side of the site. */
export function SaudiFlag({ className }: Props) {
  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true" role="presentation">
      <rect width="24" height="16" rx="2" fill="#0F7B3E" />
      {/* Shahada, suggested rather than spelled out at this size */}
      <g fill="#fff">
        <rect x="4" y="4.6" width="16" height="0.9" rx="0.45" />
        <rect x="6.2" y="6.4" width="11.6" height="0.75" rx="0.38" opacity="0.92" />
        <circle cx="5.3" cy="6.78" r="0.42" />
        <circle cx="18.7" cy="6.78" r="0.42" />
      </g>
      {/* Sword */}
      <g fill="#fff">
        <rect x="4.4" y="10.4" width="13.4" height="0.95" rx="0.48" />
        <path d="M17.8 10.35l2.3 0.52-2.3 0.53z" />
        <rect x="4.1" y="9.6" width="0.95" height="2.5" rx="0.45" />
      </g>
    </svg>
  );
}

/** United Kingdom — the English side of the site. */
export function UkFlag({ className }: Props) {
  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true" role="presentation">
      <defs>
        <clipPath id="uk-flag-clip">
          <rect width="24" height="16" rx="2" />
        </clipPath>
      </defs>
      <g clipPath="url(#uk-flag-clip)">
        <rect width="24" height="16" fill="#012169" />
        {/* Diagonals: white saltire, then the red one on top */}
        <path d="M0 0l24 16M24 0L0 16" stroke="#fff" strokeWidth="3.2" />
        <path
          d="M0 0l24 16M24 0L0 16"
          stroke="#C8102E"
          strokeWidth="1.9"
          clipPath="url(#uk-flag-clip)"
        />
        {/* Upright cross */}
        <path d="M12 0v16M0 8h24" stroke="#fff" strokeWidth="5.3" />
        <path d="M12 0v16M0 8h24" stroke="#C8102E" strokeWidth="3.2" />
      </g>
    </svg>
  );
}
