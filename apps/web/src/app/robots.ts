import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

/** Public pages are indexable; accounts, dashboards and the kids space never are. */
export default function robots(): MetadataRoute.Robots {
  const privateAreas = [
    'parent',
    'kids',
    'admin',
    'account',
    'login',
    'register',
    'check-email',
    'verify-email',
    'forgot-password',
    'reset-password',
    'styleguide',
  ];
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', ...privateAreas.flatMap((p) => [`/ar/${p}`, `/en/${p}`])],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
