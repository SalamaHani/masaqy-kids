import type { ActivityManifest } from '@masaqy/contracts';
import type { Locale } from '@/lib/i18n';

/** Where each live activity's player is (ADR 0018: players live in the web app). */
const PLAYERS: Record<string, string> = {
  'smart-coloring': 'coloring',
  'creativity-studio': 'studio',
  'colors-shapes': 'games/colors-shapes',
  'memory-match': 'games/memory-match',
  'maze-coding': 'games/maze-coding',
  'virtual-robotics': 'games/virtual-robotics',
  'science-lab': 'games/science-lab',
  'smart-stories': 'stories',
  'coloring-book-maker': 'books',
};

export const centerHref = (lang: Locale, path = '') =>
  `/${lang}/kids/center${path ? `/${path}` : ''}`;

export function playerHref(a: ActivityManifest, lang: Locale): string | null {
  const p = a.live ? PLAYERS[a.slug] : undefined;
  return p ? centerHref(lang, p) : null;
}
