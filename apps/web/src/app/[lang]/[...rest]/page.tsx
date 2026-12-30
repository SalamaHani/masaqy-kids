import { notFound } from 'next/navigation';

/** Any unknown address under /ar or /en shows our bilingual 404 page (not the framework default). */
export default function UnknownPage() {
  notFound();
}
