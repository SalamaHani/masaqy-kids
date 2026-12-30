// One of the child's coloring books: read (the page polls it while drawing), rename, delete.
import { childJson, UUID } from '@/lib/play-proxy';

type Ctx = { params: Promise<{ id: string }> };
const notFound = () => Response.json({ detail: 'Not found' }, { status: 404 });

export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  return UUID.test(id) ? childJson(req, `/play/books/${id}`, 'GET') : notFound();
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  return UUID.test(id) ? childJson(req, `/play/books/${id}`, 'PATCH') : notFound();
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { id } = await params;
  return UUID.test(id) ? childJson(req, `/play/books/${id}`, 'DELETE') : notFound();
}
