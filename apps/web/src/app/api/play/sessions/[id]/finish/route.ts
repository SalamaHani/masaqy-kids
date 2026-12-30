// The player reports a session's time (on save, and with keepalive when the page is left).
import { forwardAsChild, UUID } from '@/lib/play-proxy';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  return forwardAsChild(req, `/play/sessions/${id}/finish`, { method: 'POST', maxBytes: 1_000 });
}
