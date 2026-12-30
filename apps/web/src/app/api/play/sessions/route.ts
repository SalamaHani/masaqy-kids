// The Smart Center player starts a play session (time is tracked for the parent's log, §5.11).
import { forwardAsChild } from '@/lib/play-proxy';

export function POST(req: Request) {
  return forwardAsChild(req, '/play/sessions', { method: 'POST', maxBytes: 1_000 });
}
