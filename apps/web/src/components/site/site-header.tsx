import { cookies } from 'next/headers';
import { INTERESTS } from '@masaqy/contracts';
import type { Dictionary, Locale } from '@/lib/i18n';
import { IMAGES } from '@/lib/imagery';
import { REFRESH_COOKIE } from '@/lib/session-cookies';
import { SiteNav, type SiteNavItem } from './site-nav';

/**
 * Site header (requirements §4.1), built like the INVEX header: «من نحن» and «البرامج» open
 * mega menus with a picture tile and described links; the rest are direct links.
 */
export async function SiteHeader({ lang, t }: { lang: Locale; t: Dictionary }) {
  const n = t.site.nav;
  const m = t.site.menu;
  const signedIn = Boolean((await cookies()).get(REFRESH_COOKIE)?.value);
  const at = (path: string) => `/${lang}${path}`;

  const items: SiteNavItem[] = [
    { href: at(''), label: n.home },
    {
      href: at('/about'),
      label: n.about,
      featured: {
        title: m.aboutTitle,
        body: m.aboutBody,
        href: at('/about'),
        cta: m.readMore,
        image: IMAGES.presenting.src,
      },
      children: [
        { href: at('/about'), label: n.about, description: m.aboutLink, icon: 'about' },
        { href: at('/faq'), label: n.faq, description: m.faqLink, icon: 'faq' },
        { href: at('/projects'), label: n.gallery, description: m.galleryLink, icon: 'gallery' },
        { href: at('/verify'), label: n.verify, description: m.verifyLink, icon: 'verify' },
        { href: at('/contact'), label: n.contact, description: m.contactLink, icon: 'contact' },
      ],
    },
    {
      href: at('/programs'),
      label: n.programs,
      featured: {
        title: m.programsTitle,
        body: m.programsBody,
        href: at('/programs'),
        cta: m.allPrograms,
        image: IMAGES.smartCityLab.src,
      },
      children: INTERESTS.map((field) => ({
        href: at(`/programs?field=${field}`),
        label: t.catalog.fields[field],
        icon: field,
      })),
    },
    { href: at('/courses'), label: n.courses },
    { href: at('/smart-center'), label: n.smartCenter },
    { href: at('/schools'), label: n.schools },
    { href: at('/contact'), label: n.contact },
  ];

  return (
    <SiteNav
      lang={lang}
      items={items}
      signedIn={signedIn}
      labels={{
        label: n.label,
        openMenu: m.openMenu,
        close: m.close,
        otherLocale: m.otherLocale,
        switchTo: m.switchTo,
        login: n.login,
        register: n.register,
        account: n.account,
        logoAlt: t.common.logoAlt,
      }}
    />
  );
}
