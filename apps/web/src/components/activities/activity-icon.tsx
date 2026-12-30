import {
  BookOpen,
  Bot,
  Brain,
  BriefcaseMedical,
  Brush,
  Car,
  Cat,
  FlaskConical,
  Flower2,
  Palette,
  Rocket,
  Route,
  Shapes,
  type LucideIcon,
} from 'lucide-react';

/** Icons named in the activities registry and the coloring categories (data, not imports). */
const ICONS: Record<string, LucideIcon> = {
  BookOpen,
  Bot,
  Brain,
  BriefcaseMedical,
  Brush,
  Car,
  Cat,
  FlaskConical,
  Flower2,
  Palette,
  Rocket,
  Route,
  Shapes,
};

export function ActivityIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Palette;
  return <Icon aria-hidden="true" className={className} />;
}
