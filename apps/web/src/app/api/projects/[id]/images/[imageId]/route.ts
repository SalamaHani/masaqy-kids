// A photo on the public gallery. The service serves it only while the project is approved and
// the parent's consents allow it, so a withdrawn consent stops it at once.
import { proxyPublicFile } from '@/lib/file-proxy';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string; imageId: string }> },
) {
  const { id, imageId } = await params;
  if (!UUID.test(id) || !UUID.test(imageId)) return new Response(null, { status: 404 });
  return proxyPublicFile(`/catalog/projects/${id}/images/${imageId}`, req);
}
