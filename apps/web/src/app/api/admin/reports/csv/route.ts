// CSV export of the admin reports (Step 20). Each service checks reports.read itself.
import { isLocale } from '@/lib/i18n';
import { loadReports, rangeQuery, reportsCsv } from '@/lib/reports';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const lang = url.searchParams.get('lang') ?? 'ar';
  if (!isLocale(lang)) return new Response(null, { status: 400 });
  const query = rangeQuery(
    url.searchParams.get('from') ?? undefined,
    url.searchParams.get('to') ?? undefined,
  );
  const r = await loadReports(query);
  if (!r.identity && !r.lms && !r.billing && !r.activities && !r.notifications)
    return new Response(null, { status: 403 });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(reportsCsv(r, lang), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="masaqy-reports-${day}.csv"`,
      'cache-control': 'no-store',
    },
  });
}
