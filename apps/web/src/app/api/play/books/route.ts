// A child starts a new coloring book (title, idea, style, optional page descriptions).
import { childJson } from '@/lib/play-proxy';

export function POST(req: Request) {
  return childJson(req, '/play/books', 'POST', 10_000);
}
