// Saving an opened work again replaces its picture and state.
import { ARTWORK_IMAGE_MAX_BYTES, ARTWORK_STATE_MAX_BYTES } from '@masaqy/contracts';
import { forwardAsChild, UUID } from '@/lib/play-proxy';

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  return forwardAsChild(req, `/play/artworks/${id}`, {
    method: 'PUT',
    multipart: true,
    maxBytes: ARTWORK_IMAGE_MAX_BYTES + ARTWORK_STATE_MAX_BYTES + 10_000,
  });
}
