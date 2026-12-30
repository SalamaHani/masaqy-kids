// Streams a website image from the gateway. The browser never talks to the API directly.
const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:4000';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });

  const upstream = await fetch(`${GATEWAY_URL}/api/v1/media/${id}`, { cache: 'no-store' }).catch(
    () => null,
  );
  if (!upstream?.ok || !upstream.body)
    return new Response(null, { status: upstream?.status === 404 ? 404 : 502 });

  const type = upstream.headers.get('content-type') ?? '';
  if (!/^image\/(png|jpeg|webp)$/.test(type)) return new Response(null, { status: 502 });

  return new Response(upstream.body, {
    headers: {
      'content-type': type,
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
}
