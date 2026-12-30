import {
  Bird,
  Bot,
  Cat,
  Dog,
  Fish,
  Moon,
  Orbit,
  Panda,
  Rabbit,
  Rocket,
  Star,
  Sun,
  TreePine,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@masaqy/ui';

// One icon + one tile color per key. Colors stay inside the brand palette.
const ICONS: Record<string, { icon: LucideIcon; tile: string }> = {
  // avatars
  rocket: { icon: Rocket, tile: 'bg-plum-100 text-plum-700' },
  robot: { icon: Bot, tile: 'bg-blue-100 text-blue-700' },
  cat: { icon: Cat, tile: 'bg-sun-300 text-sun-700' },
  panda: { icon: Panda, tile: 'bg-line text-ink' },
  fish: { icon: Fish, tile: 'bg-sky-200 text-blue-700' },
  rabbit: { icon: Rabbit, tile: 'bg-plum-50 text-plum-600' },
  star: { icon: Star, tile: 'bg-sun-300 text-sun-700' },
  planet: { icon: Orbit, tile: 'bg-blue-50 text-blue-600' },
  // picture PIN
  dog: { icon: Dog, tile: 'bg-sun-300 text-sun-700' },
  bird: { icon: Bird, tile: 'bg-sky-200 text-blue-700' },
  sun: { icon: Sun, tile: 'bg-sun-300 text-sun-700' },
  moon: { icon: Moon, tile: 'bg-plum-100 text-plum-700' },
  tree: { icon: TreePine, tile: 'bg-success-bg text-success' },
};

/** A friendly picture tile for avatars and picture PINs. Decorative unless a label is given. */
export function KidIcon({
  name,
  label,
  className,
  iconClassName,
}: {
  name: string;
  label?: string;
  className?: string;
  iconClassName?: string;
}) {
  const entry = ICONS[name] ?? ICONS.star!;
  const Icon = entry.icon;
  return (
    <span
      className={cn('inline-flex items-center justify-center rounded-2xl', entry.tile, className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <Icon className={cn('size-1/2', iconClassName)} strokeWidth={2.2} aria-hidden="true" />
    </span>
  );
}
