// A game reports a finished level, experiment or story (the child's best result is kept).
import { forwardAsChild } from '@/lib/play-proxy';

export function POST(req: Request) {
  return forwardAsChild(req, '/play/results', { method: 'POST', maxBytes: 1_000 });
}
