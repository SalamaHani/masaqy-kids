import Link from 'next/link';
import { CloudOff } from 'lucide-react';
import { buttonVariants } from '@masaqy/ui';

type Props = {
  title: string;
  body: string;
  href?: string;
  action?: string;
};

export function OfflineNotice({ title, body, href, action }: Props) {
  return (
    <section
      role="status"
      className="mx-auto flex max-w-3xl items-start gap-4 rounded-2xl bg-plum-50 p-6 ring-1 ring-plum-100 sm:p-8"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white text-plum-700 ring-1 ring-plum-100">
        <CloudOff aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-plum-800">{title}</h2>
        <p className="mt-2 max-w-[65ch] leading-relaxed text-ink-soft">{body}</p>
        {href && action ? (
          <Link href={href} className={buttonVariants({ size: 'sm', className: 'mt-4' })}>
            {action}
          </Link>
        ) : null}
      </div>
    </section>
  );
}
