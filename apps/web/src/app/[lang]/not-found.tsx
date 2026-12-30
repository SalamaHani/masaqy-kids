import Link from 'next/link';
import { buttonVariants, Capsule } from '@masaqy/ui';

/**
 * 404 page. Next.js does not pass the locale to not-found pages, so the message is shown in both
 * languages, each with its own direction.
 */
export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-[70dvh] max-w-3xl place-items-center px-4 py-16 text-center">
      <div>
        <Capsule className="mx-auto w-40" />
        <div lang="ar" dir="rtl" className="mt-8">
          <h1 className="text-3xl font-bold text-plum-700">لم نجد هذه الصفحة</h1>
          <p className="mt-2 text-ink-soft">ربما تغيّر الرابط أو حُذفت الصفحة.</p>
          <Link href="/ar" className={buttonVariants({ className: 'mt-5' })}>
            العودة إلى الرئيسية
          </Link>
        </div>
        <div lang="en" dir="ltr" className="mt-10 border-t border-line pt-8">
          <p className="text-xl font-semibold text-plum-700">We couldn&apos;t find this page</p>
          <Link href="/en" className={buttonVariants({ intent: 'outline', className: 'mt-4' })}>
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
