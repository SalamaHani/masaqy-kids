'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import Link from 'next/link';
import { Brush, PaintBucket, Save, Trash2, Undo2 } from 'lucide-react';
import { Button, buttonVariants } from '@masaqy/ui';
import {
  BRUSH,
  Palette,
  PALETTE,
  SizePicker,
  ToolButton,
  type BoardT,
  type BrushSize,
} from '@/components/activities/board-kit';
import { useActivitySession } from '@/components/activities/session';
import type { BooksT } from './book-maker';

type Tool = 'fill' | 'brush';
/** darker than this in the line art is a wall the fill does not cross */
const WALL = 150;
const MAX_UNDO = 8;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

const hex = (c: string): [number, number, number] => [
  parseInt(c.slice(1, 3), 16),
  parseInt(c.slice(3, 5), 16),
  parseInt(c.slice(5, 7), 16),
];

/**
 * Colours one AI-drawn page. Two stacked canvases: the colours underneath and the line art on top
 * (multiplied, so its white is see-through). The fill spreads up to the black lines; the brush
 * paints freely; the lines always stay crisp on top. Saving flattens both into one PNG.
 */
export function PageColorer({
  t,
  board,
  bookId,
  n,
  hasColored,
  version,
  bookHref,
}: {
  t: BooksT;
  board: BoardT;
  bookId: string;
  n: number;
  hasColored: boolean;
  version: number;
  bookHref: string;
}) {
  const colorRef = useRef<HTMLCanvasElement>(null);
  const lineRef = useRef<HTMLCanvasElement>(null);
  const walls = useRef<Uint8Array | null>(null);
  const undoStack = useRef<ImageData[]>([]);
  const drawing = useRef<{ x: number; y: number } | null>(null);
  const session = useActivitySession('coloring-book-maker');
  const [ready, setReady] = useState(false);
  const [tool, setTool] = useState<Tool>('fill');
  const [color, setColor] = useState<string>(PALETTE[0]!);
  const [size, setSize] = useState<BrushSize>('m');
  const [canUndo, setCanUndo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const base = `/api/play/books/${bookId}/pages/${n}/image?v=${version}`;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const line = await loadImage(base);
      const colored = hasColored ? await loadImage(`${base}&colored=1`).catch(() => null) : null;
      if (cancelled) return;
      const w = line.naturalWidth;
      const h = line.naturalHeight;
      for (const c of [colorRef.current!, lineRef.current!]) {
        c.width = w;
        c.height = h;
      }
      const lc = lineRef.current!.getContext('2d', { willReadFrequently: true })!;
      lc.drawImage(line, 0, 0);
      const px = lc.getImageData(0, 0, w, h).data;
      const wall = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const lum = 0.299 * px[i * 4]! + 0.587 * px[i * 4 + 1]! + 0.114 * px[i * 4 + 2]!;
        wall[i] = lum < WALL ? 1 : 0;
      }
      walls.current = wall;
      const cc = colorRef.current!.getContext('2d', { willReadFrequently: true })!;
      cc.fillStyle = '#ffffff';
      cc.fillRect(0, 0, w, h);
      if (colored) cc.drawImage(colored, 0, 0, w, h);
      setReady(true);
    })().catch(() => setMessage({ ok: false, text: t.error }));
    return () => {
      cancelled = true;
    };
  }, [base, hasColored, t.error]);

  const ctx = () => colorRef.current!.getContext('2d', { willReadFrequently: true })!;

  const snapshot = useCallback(() => {
    const c = colorRef.current!;
    undoStack.current = [...undoStack.current, ctx().getImageData(0, 0, c.width, c.height)].slice(
      -MAX_UNDO,
    );
    setCanUndo(true);
  }, []);

  function point(e: PointerEvent<HTMLCanvasElement>) {
    const c = colorRef.current!;
    const r = c.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - r.left) / r.width) * c.width),
      y: Math.round(((e.clientY - r.top) / r.height) * c.height),
    };
  }

  /** fills the area around (x, y) up to the lines, and a little under them (no white seams) */
  function fill(x: number, y: number) {
    const c = colorRef.current!;
    const w = c.width;
    const h = c.height;
    const wall = walls.current;
    if (!wall || x < 0 || y < 0 || x >= w || y >= h || wall[y * w + x]) return;
    snapshot();
    const img = ctx().getImageData(0, 0, w, h);
    const d = img.data;
    const [r, g, b] = hex(color);
    const seen = new Uint8Array(w * h);
    const stack = new Int32Array(w * h);
    let top = 0;
    stack[top++] = y * w + x;
    seen[y * w + x] = 1;
    const paint = (i: number) => {
      d[i * 4] = r;
      d[i * 4 + 1] = g;
      d[i * 4 + 2] = b;
      d[i * 4 + 3] = 255;
    };
    const edge: number[] = [];
    while (top) {
      const i = stack[--top]!;
      paint(i);
      const px = i % w;
      const neighbours = [px > 0 ? i - 1 : -1, px < w - 1 ? i + 1 : -1, i - w, i + w];
      for (const j of neighbours) {
        if (j < 0 || j >= w * h || seen[j]) continue;
        seen[j] = 1;
        if (wall[j]) edge.push(j);
        else stack[top++] = j;
      }
    }
    // colour two pixels into the lines: they are drawn on top anyway, and it hides the seams
    let ring = edge;
    for (let pass = 0; pass < 2; pass++) {
      const next: number[] = [];
      for (const i of ring) {
        paint(i);
        const px = i % w;
        for (const j of [px > 0 ? i - 1 : -1, px < w - 1 ? i + 1 : -1, i - w, i + w]) {
          if (j < 0 || j >= w * h || seen[j]) continue;
          seen[j] = 1;
          next.push(j);
        }
      }
      ring = next;
    }
    ctx().putImageData(img, 0, 0);
  }

  function stroke(from: { x: number; y: number }, to: { x: number; y: number }) {
    const c = ctx();
    c.strokeStyle = color;
    c.lineWidth = BRUSH[size] * colorRef.current!.width;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(from.x, from.y);
    c.lineTo(to.x, to.y);
    c.stroke();
  }

  function down(e: PointerEvent<HTMLCanvasElement>) {
    if (!ready) return;
    session.touch();
    setMessage(null);
    const p = point(e);
    if (tool === 'fill') return fill(p.x, p.y);
    snapshot();
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = p;
    stroke(p, p);
  }

  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const p = point(e);
    stroke(drawing.current, p);
    drawing.current = p;
  }

  function undo() {
    const last = undoStack.current.pop();
    if (last) ctx().putImageData(last, 0, 0);
    setCanUndo(undoStack.current.length > 0);
  }

  function clear() {
    snapshot();
    const c = colorRef.current!;
    const cc = ctx();
    cc.fillStyle = '#ffffff';
    cc.fillRect(0, 0, c.width, c.height);
  }

  async function save() {
    setSaving(true);
    setMessage(null);
    const c = colorRef.current!;
    const out = document.createElement('canvas');
    out.width = c.width;
    out.height = c.height;
    const o = out.getContext('2d')!;
    o.drawImage(c, 0, 0);
    o.globalCompositeOperation = 'multiply';
    o.drawImage(lineRef.current!, 0, 0);
    const blob = await new Promise<Blob | null>((r) => out.toBlob(r, 'image/png'));
    if (!blob) {
      setSaving(false);
      setMessage({ ok: false, text: t.error });
      return;
    }
    const form = new FormData();
    form.set('file', blob, `page-${n}.png`);
    const res = await fetch(`/api/play/books/${bookId}/pages/${n}/colored`, {
      method: 'PUT',
      body: form,
    }).catch(() => null);
    setSaving(false);
    setMessage(res?.ok ? { ok: true, text: t.savedPage } : { ok: false, text: t.error });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_17rem]">
      <div className="relative mx-auto w-full max-w-[640px] overflow-hidden rounded-3xl bg-white ring-1 ring-line">
        <canvas
          ref={colorRef}
          aria-label={t.colorTitle.replace('{n}', String(n))}
          role="img"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => (drawing.current = null)}
          onPointerCancel={() => (drawing.current = null)}
          className="block h-auto w-full touch-none"
          style={{ cursor: tool === 'fill' ? 'cell' : 'crosshair' }}
        />
        <canvas
          ref={lineRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full mix-blend-multiply"
        />
        {!ready ? <div className="absolute inset-0 animate-pulse bg-plum-50" /> : null}
      </div>

      <div className="space-y-5">
        <p className="text-ink-soft">{t.fillHint}</p>
        <div role="toolbar" aria-label={board.tools} className="flex flex-wrap gap-2">
          <ToolButton
            label={board.fill}
            icon={PaintBucket}
            pressed={tool === 'fill'}
            onClick={() => setTool('fill')}
          />
          <ToolButton
            label={board.brush}
            icon={Brush}
            pressed={tool === 'brush'}
            onClick={() => setTool('brush')}
          />
          <ToolButton label={board.undo} icon={Undo2} disabled={!canUndo} onClick={undo} />
          <ToolButton label={t.startOver} icon={Trash2} disabled={!ready} onClick={clear} />
        </div>
        <Palette t={board} value={color} onChange={setColor} />
        {tool === 'brush' ? <SizePicker t={board} value={size} onChange={setSize} /> : null}
        {message ? (
          <p
            role={message.ok ? 'status' : 'alert'}
            className={
              message.ok
                ? 'rounded-2xl bg-success-bg px-4 py-3 font-semibold text-success'
                : 'rounded-2xl bg-danger-bg px-4 py-3 text-danger'
            }
          >
            {message.text}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button size="lg" onClick={save} disabled={!ready || saving}>
            <Save aria-hidden="true" />
            {saving ? board.saving : t.savePage}
          </Button>
          <Link href={bookHref} className={buttonVariants({ intent: 'ghost', size: 'lg' })}>
            {t.backToBook}
          </Link>
        </div>
      </div>
    </div>
  );
}
