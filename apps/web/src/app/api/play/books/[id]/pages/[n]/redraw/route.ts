// Redraws one page of a coloring book, optionally with a new description.
import { childJson, UUID } from '@/lib/play-proxy';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string; n: string }> },
) {
  const { id, n } = await params;
  if (!UUID.test(id) || !/^[1-7]$/.test(n))
    return Response.json({ detail: 'Not found' }, { status: 404 });
  return childJson(req, `/play/books/${id}/pages/${n}/redraw`, 'POST', 2_000);
}
