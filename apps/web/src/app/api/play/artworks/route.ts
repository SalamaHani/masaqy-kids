// A child saves a new work: the canvas PNG (up to 2 MB) and the drawing's state, so it can reopen.
import { ARTWORK_IMAGE_MAX_BYTES, ARTWORK_STATE_MAX_BYTES } from '@masaqy/contracts';
import { forwardAsChild } from '@/lib/play-proxy';

export function POST(req: Request) {
  return forwardAsChild(req, '/play/artworks', {
    method: 'POST',
    multipart: true,
    maxBytes: ARTWORK_IMAGE_MAX_BYTES + ARTWORK_STATE_MAX_BYTES + 10_000,
  });
}
