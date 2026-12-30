'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeft,
  BadgeCheck,
  BookOpen,
  Bot,
  BrainCircuit,
  Code2,
  FlaskConical,
  Gamepad2,
  HelpCircle,
  Images,
  Lightbulb,
  Mail,
  Menu,
  Orbit,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { buttonVariants, cn } from '@masaqy/ui';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/shadcn/accordion';
import { SaudiFlag, UkFlag } from '@/components/shadcn/flags';
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from '@/components/shadcn/navigation-menu';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/shadcn/sheet';
import type { Locale } from '@/lib/i18n';

/** Icons are passed by name: a server component cannot hand components to a client one. */
const ICONS = {
  about: BookOpen,
  faq: HelpCircle,
  contact: Mail,
  gallery: Images,
  verify: BadgeCheck,
  AI: BrainCircuit,
  ROBOTICS: Bot,
  CODING: Code2,
  ENGINEERING: Wrench,
  SCIENCE: FlaskConical,
  GAMES: Gamepad2,
  ENTREPRENEURSHIP: Lightbulb,
  FUTURE_TECH: Orbit,
} satisfies Record<string, LucideIcon>;
export type NavIcon = keyof typeof ICONS;

/** One menu entry. Entries with children open a mega menu (INVEX navigation). */
export interface SiteNavItem {
  href: string;
  label: string;
  featured?: { title: string; body: string; href: string; cta: string; image: string };
  children?: { href: string; label: string; description?: string; icon?: NavIcon }[];
}

export interface SiteNavLabels {
  label: string;
  openMenu: string;
  close: string;
  otherLocale: string;
  switchTo: string;
  login: string;
  register: string;
  account: string;
  logoAlt: string;
}

const arrow =
  'size-3.5 transition-transform duration-300 ltr:rotate-180 ltr:group-hover/feature:translate-x-1 rtl:group-hover/feature:-translate-x-1';

/** The other language's address for the current page (/ar/x ↔ /en/x). */
function otherLocalePath(pathname: string, next: Locale) {
  return pathname.replace(/^\/(ar|en)(?=\/|$)/, `/${next}`) || `/${next}`;
}

/**
 * Site header, the same build as the INVEX website: shadcn NavigationMenu with mega menus
 * (a picture tile plus described links), a language switch with the flag of the other
 * language, and on small screens a Sheet drawer with an Accordion.
 */
export function SiteNav({
  lang,
  items,
  labels,
  signedIn,
}: {
  lang: Locale;
  items: SiteNavItem[];
  labels: SiteNavLabels;
  signedIn: boolean;
}) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // close the drawer on navigation, adjusted during render rather than in an effect
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
  }

  const isActive = (href: string) =>
    href === `/${lang}` ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  const next: Locale = lang === 'ar' ? 'en' : 'ar';
  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  const account = signedIn ? (
    <Link href={`/${lang}/parent`} className={buttonVariants({ size: 'sm' })}>
      {labels.account}
    </Link>
  ) : (
    <>
      <Link href={`/${lang}/login`} className={buttonVariants({ intent: 'ghost', size: 'sm' })}>
        {labels.login}
      </Link>
      <Link
        href={`/${lang}/register`}
        className={cn(buttonVariants({ size: 'sm' }), 'bg-brand shadow-md shadow-plum-900/20')}
      >
        {labels.register}
      </Link>
    </>
  );

  return (
    <header
      className={cn(
        'sticky top-0 z-50 border-b bg-white/85 backdrop-blur-xl transition-all duration-300',
        scrolled ? 'border-line shadow-sm' : 'border-transparent',
      )}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex h-18 items-center justify-between gap-4">
          <Link href={`/${lang}`} className="group flex shrink-0 items-center">
            <Image
              src="/brand/logo.png"
              alt={labels.logoAlt}
              width={792}
              height={232}
              priority
              className="h-11 w-auto transition-transform duration-500 group-hover:scale-[1.03]"
            />
          </Link>

          {/* Radix needs the direction, or menus open on the wrong side in Arabic (same rule as INVEX) */}
          <NavigationMenu
            dir={dir}
            className="hidden xl:flex"
            viewport={false}
            aria-label={labels.label}
          >
            <NavigationMenuList className="gap-0.5">
              {items.map((item, index) => {
                const active = isActive(item.href);
                if (!item.children) {
                  return (
                    <NavigationMenuItem key={item.href}>
                      <NavigationMenuLink
                        asChild
                        active={active}
                        className={cn(
                          navigationMenuTriggerStyle(),
                          'px-2 2xl:px-3',
                          active && 'text-plum-700',
                        )}
                      >
                        <Link href={item.href} aria-current={active ? 'page' : undefined}>
                          {item.label}
                        </Link>
                      </NavigationMenuLink>
                    </NavigationMenuItem>
                  );
                }
                return (
                  <NavigationMenuItem key={item.href}>
                    <NavigationMenuTrigger
                      className={cn('px-2 2xl:px-3', active && 'bg-muted/50 text-plum-700')}
                    >
                      {item.label}
                    </NavigationMenuTrigger>
                    {/* the last menus open towards the page, not off its far edge */}
                    <NavigationMenuContent
                      className={index >= items.length - 2 ? 'start-auto end-0' : undefined}
                    >
                      <div
                        className={cn(
                          'grid gap-3',
                          item.featured ? 'w-[36rem] lg:grid-cols-5' : 'w-64',
                        )}
                      >
                        {item.featured ? (
                          <NavigationMenuLink
                            asChild
                            className="relative h-full min-h-56 flex-col items-start justify-end gap-0 overflow-hidden rounded-2xl p-5 text-white hover:bg-transparent focus:bg-transparent lg:col-span-2"
                          >
                            <Link href={item.featured.href} className="group/feature">
                              <img
                                src={item.featured.image}
                                alt=""
                                className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover/feature:scale-105"
                              />
                              <span
                                className="absolute inset-0 bg-gradient-to-t from-violet-800 via-violet-800/70 to-violet-800/10"
                                aria-hidden="true"
                              />
                              <p className="font-play relative text-base leading-snug font-bold">
                                {item.featured.title}
                              </p>
                              <p className="relative mt-2 line-clamp-3 text-xs leading-relaxed text-white/80">
                                {item.featured.body}
                              </p>
                              <span className="relative mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-sun-300">
                                {item.featured.cta}
                                <ArrowLeft className={arrow} aria-hidden="true" />
                              </span>
                            </Link>
                          </NavigationMenuLink>
                        ) : null}
                        <ul
                          className={cn(
                            'grid gap-1 lg:col-span-3',
                            item.children.length > 5 && 'grid-cols-2',
                          )}
                        >
                          {item.children.map((child) => {
                            const Icon = child.icon ? ICONS[child.icon] : null;
                            return (
                              <li key={child.href + child.label}>
                                <NavigationMenuLink
                                  asChild
                                  className={cn(
                                    'items-start gap-3',
                                    !child.description && 'px-3 py-2.5',
                                  )}
                                >
                                  <Link href={child.href}>
                                    {Icon ? (
                                      <span
                                        aria-hidden="true"
                                        className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-lilac-100 text-plum-600"
                                      >
                                        <Icon className="size-4.5" />
                                      </span>
                                    ) : null}
                                    <span className="min-w-0">
                                      <span
                                        className={cn(
                                          'block font-semibold',
                                          child.description ? 'text-sm' : 'text-[0.9rem]',
                                        )}
                                      >
                                        {child.label}
                                      </span>
                                      {child.description ? (
                                        <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-muted-foreground">
                                          {child.description}
                                        </span>
                                      ) : null}
                                    </span>
                                  </Link>
                                </NavigationMenuLink>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </NavigationMenuContent>
                  </NavigationMenuItem>
                );
              })}
            </NavigationMenuList>
          </NavigationMenu>

          <div className="flex items-center gap-2">
            <Link
              href={otherLocalePath(pathname, next)}
              hrefLang={next}
              aria-label={labels.switchTo}
              title={labels.switchTo}
              className={cn(
                buttonVariants({ intent: 'outline', size: 'sm' }),
                'gap-2 px-3 text-xs',
              )}
            >
              {next === 'en' ? (
                <UkFlag className="h-3.5 w-5 rounded-[3px] shadow-sm" />
              ) : (
                <SaudiFlag className="h-3.5 w-5 rounded-[3px] shadow-sm" />
              )}
              <span>{next === 'en' ? 'EN' : 'ع'}</span>
            </Link>
            <div className="hidden items-center gap-2 xl:flex">{account}</div>

            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  aria-label={labels.openMenu}
                  className="grid size-10 place-items-center rounded-full text-plum-700 hover:bg-muted xl:hidden"
                >
                  <Menu className="size-5" aria-hidden="true" />
                </button>
              </SheetTrigger>
              {/* slide in from the edge the trigger sits on, in either direction */}
              <SheetContent
                side={lang === 'ar' ? 'left' : 'right'}
                closeLabel={labels.close}
                className="w-[min(22rem,88vw)] gap-0 p-0 sm:max-w-sm"
              >
                <SheetHeader className="border-b px-5 py-4">
                  <SheetTitle asChild>
                    <span>
                      <Image
                        src="/brand/logo.png"
                        alt={labels.logoAlt}
                        width={792}
                        height={232}
                        className="h-10 w-auto"
                      />
                      <span className="sr-only">{labels.openMenu}</span>
                    </span>
                  </SheetTitle>
                </SheetHeader>
                <nav aria-label={labels.label} className="flex-1 overflow-y-auto px-3 py-3">
                  <Accordion
                    dir={dir}
                    type="single"
                    collapsible
                    className="gap-1 rounded-none border-none"
                  >
                    {items.map((item) => {
                      if (!item.children) {
                        return (
                          <SheetClose asChild key={item.href}>
                            <Link
                              href={item.href}
                              aria-current={isActive(item.href) ? 'page' : undefined}
                              className={cn(
                                'flex h-11 w-full items-center rounded-2xl px-4 text-[0.95rem] font-medium hover:bg-muted',
                                isActive(item.href) && 'bg-muted text-plum-700',
                              )}
                            >
                              {item.label}
                            </Link>
                          </SheetClose>
                        );
                      }
                      return (
                        <AccordionItem
                          key={item.href}
                          value={item.href}
                          className="rounded-2xl border-none data-open:bg-muted/50"
                        >
                          <AccordionTrigger className="h-11 items-center rounded-2xl px-4 py-0 text-[0.95rem] font-medium hover:bg-muted hover:no-underline">
                            {item.label}
                          </AccordionTrigger>
                          <AccordionContent className="flex flex-col gap-0.5 pb-2">
                            {[
                              ...(item.featured
                                ? [{ href: item.featured.href, label: item.featured.cta }]
                                : []),
                              ...item.children,
                            ].map((child) => (
                              <SheetClose asChild key={child.href + child.label}>
                                <Link
                                  href={child.href}
                                  className="flex h-10 w-full items-center rounded-xl px-5 text-ink-soft hover:bg-muted hover:text-plum-700"
                                >
                                  {child.label}
                                </Link>
                              </SheetClose>
                            ))}
                          </AccordionContent>
                        </AccordionItem>
                      );
                    })}
                  </Accordion>
                </nav>
                <div className="flex flex-col gap-2.5 border-t border-line p-4">
                  <div className="flex flex-wrap gap-2 [&>a]:flex-1">{account}</div>
                  <Link
                    href={otherLocalePath(pathname, next)}
                    hrefLang={next}
                    className={cn(buttonVariants({ intent: 'outline' }), 'w-full gap-2')}
                  >
                    {next === 'en' ? (
                      <UkFlag className="h-4 w-6 rounded-[3px] shadow-sm" />
                    ) : (
                      <SaudiFlag className="h-4 w-6 rounded-[3px] shadow-sm" />
                    )}
                    {labels.otherLocale}
                  </Link>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </header>
  );
}
