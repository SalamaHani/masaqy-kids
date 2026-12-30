// Saves the child's coloured version of a page: a PNG from the canvas, up to 3 MB.
import { BOOK_COLORED_MAX_BYTES } from '@masaqy/contracts';
import { forwardAsChild, UUID } from '@/lib/play-proxy';

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string; n: string }> },
) {
  const { id, n } = await params;
  if (!UUID.test(id) || !/^[1-7]$/.test(n))
    return Response.json({ detail: 'Not found' }, { status: 404 });
  return forwardAsChild(req, `/play/books/${id}/pages/${n}/colored`, {
    method: 'PUT',
    multipart: true,
    maxBytes: BOOK_COLORED_MAX_BYTES + 10_000,
  });
}
