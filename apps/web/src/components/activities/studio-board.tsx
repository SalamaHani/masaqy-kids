'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import Link from 'next/link';
import {
  Brush,
  Circle,
  Eraser,
  Heart,
  Minus,
  Move,
  PaintRoller,
  Plus,
  Redo2,
  Square,
  Star,
  Trash2,
  Triangle,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import { STUDIO_STICKERS, type StudioItem, type StudioState } from '@masaqy/contracts';
import { cn } from '@masaqy/ui';
import {
  BoardBar,
  BRUSH,
  nearStroke,
  Palette,
  saveArtwork,
  SizePicker,
  strokePath,
  svgPoint,
  ToolButton,
  useHistory,
  type BoardT,
  type BrushSize,
} from './board-kit';
import { useActivitySession } from './session';
import { STICKERS, StudioShape } from './stickers';

type Tool = 'brush' | 'eraser' | 'move';
type Shape = Extract<StudioItem, { k: 'shape' }>['shape'];
type Placed = Exclude<StudioItem, { k: 'stroke' }>;

const W = 800;
const H = 600;
const EMPTY: StudioState = { v: 1, bg: '#ffffff', items: [] };
const MAX_ITEMS = 1500;
const MAX_POINTS = 3998;
const SHAPES: [Shape, LucideIcon][] = [
  ['rect', Square],
  ['circle', Circle],
  ['triangle', Triangle],
  ['star', Star],
  ['heart', Heart],
];

const hits = (it: Placed, x: number, y: number) =>
  Math.abs(it.x - x) <= it.s / 2 && Math.abs(it.y - y) <= it.s / 2;

function Item({ it }: { it: StudioItem }) {
  if (it.k === 'stroke')
    return <path d={strokePath(it.p)} stroke={it.c} strokeWidth={it.w} fill="none" />;
  if (it.k === 'shape') return <StudioShape item={it} />;
  return (
    <g transform={`translate(${it.x - it.s / 2} ${it.y - it.s / 2}) scale(${it.s / 100})`}>
      {STICKERS[it.sticker]}
    </g>
  );
}

/** Creativity Studio (§5.9): free drawing, shapes, stickers and a background, saved to come back to. */
export function StudioBoard({
  t,
  artwork,
  myWorkHref,
  myWorkLabel,
}: {
  t: BoardT;
  artwork: { id: string; title: string; state: StudioState } | null;
  myWorkHref: string;
  myWorkLabel: string;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const h = useHistory<StudioState>(artwork?.state ?? EMPTY);
  const [tool, setTool] = useState<Tool>('brush');
  const [colour, setColour] = useState('#1e88e5');
  const [size, setSize] = useState<BrushSize>('m');
  const [live, setLive] = useState<number[] | null>(null);
  const [erased, setErased] = useState<Set<number>>(new Set());
  const [selected, setSelected] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ i: number; x: number; y: number } | null>(null);
  const drawing = useRef<number[] | null>(null);
  const erasing = useRef<Set<number> | null>(null);
  const grab = useRef<{ i: number; dx: number; dy: number; moved: boolean } | null>(null);
  const [title, setTitle] = useState(artwork?.title ?? t.studioTitle);
  const [artworkId, setArtworkId] = useState(artwork?.id ?? null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const saved = useRef(h.state);
  const { touch, report } = useActivitySession('creativity-studio');

  const brushW = Math.round(BRUSH[size] * W);
  const items = h.state.items;
  const sel =
    selected !== null && items[selected]?.k !== 'stroke' ? (items[selected] as Placed) : null;
  const dirty = h.state !== saved.current;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // a selection that no longer exists (after undo) goes away
  useEffect(() => {
    if (selected !== null && items[selected]?.k === 'stroke') setSelected(null);
    if (selected !== null && selected >= items.length) setSelected(null);
  }, [items, selected]);

  const clampX = (v: number) => Math.min(W, Math.max(0, v));
  const clampY = (v: number) => Math.min(H, Math.max(0, v));

  function add(item: Placed) {
    touch();
    if (items.length >= MAX_ITEMS) return;
    h.commit((s) => ({ ...s, items: [...s.items, item] }));
    setSelected(items.length);
    setTool('move');
  }

  function update(i: number, change: (it: Placed) => Placed) {
    h.commit((s) => ({
      ...s,
      items: s.items.map((it, j) => (j === i && it.k !== 'stroke' ? change(it) : it)),
    }));
  }

  function eraseAt(x: number, y: number) {
    const set = erasing.current!;
    items.forEach((it, i) => {
      if (set.has(i)) return;
      if (it.k === 'stroke' ? nearStroke(it.p, it.w, x, y, brushW / 2) : hits(it, x, y)) set.add(i);
    });
    setErased(new Set(set));
  }

  function down(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || !svgRef.current) return;
    touch();
    setMessage(null);
    const { x, y } = svgPoint(svgRef.current, e);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tool === 'brush') {
      if (items.length >= MAX_ITEMS) return;
      drawing.current = [clampX(x), clampY(y)];
      setLive(drawing.current);
    } else if (tool === 'eraser') {
      erasing.current = new Set();
      eraseAt(x, y);
    } else {
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i]!;
        if (it.k !== 'stroke' && hits(it, x, y)) {
          setSelected(i);
          grab.current = { i, dx: it.x - x, dy: it.y - y, moved: false };
          setDrag({ i, x: it.x, y: it.y });
          return;
        }
      }
      setSelected(null);
    }
  }

  function move(e: PointerEvent<SVGSVGElement>) {
    if (!svgRef.current) return;
    if (!drawing.current && !erasing.current && !grab.current) return;
    const { x, y } = svgPoint(svgRef.current, e);
    if (drawing.current) {
      const p = drawing.current;
      if (p.length >= MAX_POINTS || Math.hypot(x - p[p.length - 2]!, y - p[p.length - 1]!) < 2)
        return;
      drawing.current = [...p, clampX(x), clampY(y)];
      setLive(drawing.current);
    } else if (erasing.current) {
      eraseAt(x, y);
    } else if (grab.current) {
      grab.current.moved = true;
      setDrag({
        i: grab.current.i,
        x: clampX(x + grab.current.dx),
        y: clampY(y + grab.current.dy),
      });
    }
  }

  function up() {
    if (drawing.current) {
      const p = drawing.current;
      h.commit((s) => ({ ...s, items: [...s.items, { k: 'stroke', c: colour, w: brushW, p }] }));
      drawing.current = null;
      setLive(null);
    }
    if (erasing.current) {
      const gone = erasing.current;
      if (gone.size) h.commit((s) => ({ ...s, items: s.items.filter((_, i) => !gone.has(i)) }));
      erasing.current = null;
      setErased(new Set());
      setSelected(null);
    }
    if (grab.current) {
      const g = grab.current;
      if (g.moved && drag)
        update(g.i, (it) => ({ ...it, x: Math.round(drag.x), y: Math.round(drag.y) }));
      grab.current = null;
      setDrag(null);
    }
  }

  function pickColour(c: string) {
    setColour(c);
    // with a shape selected, the colour paints it
    if (tool === 'move' && sel?.k === 'shape' && selected !== null)
      update(selected, (it) => ({ ...it, c }));
  }

  async function save() {
    if (!svgRef.current || saving) return;
    touch();
    setSaving(true);
    setMessage(null);
    const res = await saveArtwork({
      svg: svgRef.current,
      w: W,
      h: H,
      id: artworkId,
      kind: 'STUDIO',
      title,
      state: h.state,
    });
    setSaving(false);
    if (res.ok) {
      saved.current = h.state;
      setArtworkId(res.id);
      window.history.replaceState(null, '', `?artwork=${res.id}`);
      report(true);
      setMessage({ ok: true, text: t.saved });
    } else {
      setMessage({ ok: false, text: res.reason === 'limit' ? t.limit : t.saveError });
    }
  }

  const shown = (it: StudioItem, i: number): StudioItem =>
    drag && drag.i === i && it.k !== 'stroke' ? { ...it, x: drag.x, y: drag.y } : it;
  const box = sel && selected !== null ? (shown(sel, selected) as Placed) : null;

  return (
    <div className="space-y-4">
      <BoardBar
        t={t}
        title={title}
        onTitle={setTitle}
        onSave={save}
        onReset={() => (
          touch(),
          setSelected(null),
          h.commit((s) => (s.items.length || s.bg !== EMPTY.bg ? EMPTY : s))
        )}
        saving={saving}
        message={message}
      />
      {message?.ok ? (
        <Link href={myWorkHref} className="inline-block font-semibold text-blue-600 underline">
          {myWorkLabel}
        </Link>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[auto_1fr]">
        <div
          role="toolbar"
          aria-label={t.tools}
          className="flex flex-wrap gap-2 lg:w-32 lg:flex-col"
        >
          <ToolButton
            label={t.brush}
            icon={Brush}
            pressed={tool === 'brush'}
            onClick={() => setTool('brush')}
          />
          <ToolButton
            label={t.eraser}
            icon={Eraser}
            pressed={tool === 'eraser'}
            onClick={() => setTool('eraser')}
          />
          <ToolButton
            label={t.move}
            icon={Move}
            pressed={tool === 'move'}
            onClick={() => setTool('move')}
          />
          <ToolButton
            label={t.background}
            icon={PaintRoller}
            onClick={() => (touch(), h.commit((s) => (s.bg === colour ? s : { ...s, bg: colour })))}
          />
          <ToolButton label={t.undo} icon={Undo2} disabled={!h.canUndo} onClick={h.undo} />
          <ToolButton label={t.redo} icon={Redo2} disabled={!h.canRedo} onClick={h.redo} />
        </div>

        <div className="space-y-4">
          <svg
            ref={svgRef}
            role="img"
            aria-label={`${t.canvas}: ${title}`}
            viewBox={`0 0 ${W} ${H}`}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className={cn(
              'mx-auto block aspect-[4/3] max-h-[70vh] w-full max-w-[calc(70vh*4/3)] touch-none select-none rounded-3xl shadow-lg ring-1 ring-line',
              tool === 'move' ? 'cursor-grab' : 'cursor-crosshair',
            )}
          >
            <rect width={W} height={H} fill={h.state.bg} />
            <g pointerEvents="none" strokeLinecap="round" strokeLinejoin="round">
              {items.map((it, i) => (erased.has(i) ? null : <Item key={i} it={shown(it, i)} />))}
              {live ? (
                <path d={strokePath(live)} stroke={colour} strokeWidth={brushW} fill="none" />
              ) : null}
            </g>
            {box ? (
              <rect
                data-ui=""
                pointerEvents="none"
                x={box.x - box.s / 2 - 6}
                y={box.y - box.s / 2 - 6}
                width={box.s + 12}
                height={box.s + 12}
                rx="10"
                fill="none"
                stroke="#1e88e5"
                strokeWidth="3"
                strokeDasharray="10 8"
              />
            ) : null}
          </svg>

          {sel && selected !== null ? (
            <div className="flex flex-wrap gap-2">
              <ToolButton
                label={t.bigger}
                icon={Plus}
                onClick={() =>
                  update(selected, (it) => ({ ...it, s: Math.min(800, Math.round(it.s * 1.2)) }))
                }
              />
              <ToolButton
                label={t.smaller}
                icon={Minus}
                onClick={() =>
                  update(selected, (it) => ({ ...it, s: Math.max(20, Math.round(it.s / 1.2)) }))
                }
              />
              <ToolButton
                label={t.delete}
                icon={Trash2}
                onClick={() => {
                  const i = selected;
                  setSelected(null);
                  h.commit((s) => ({ ...s, items: s.items.filter((_, j) => j !== i) }));
                }}
              />
            </div>
          ) : null}

          <div className="space-y-4 rounded-3xl bg-white/80 p-4 ring-1 ring-line">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <Palette t={t} value={colour} onChange={pickColour} />
              {tool !== 'move' ? <SizePicker t={t} value={size} onChange={setSize} /> : null}
            </div>
            <div className="space-y-2">
              <h3 className="font-semibold text-plum-700">{t.shapes}</h3>
              <div className="flex flex-wrap gap-2">
                {SHAPES.map(([shape, Icon]) => (
                  <ToolButton
                    key={shape}
                    label={t.shapeNames[shape]}
                    icon={Icon}
                    onClick={() =>
                      add({ k: 'shape', shape, x: W / 2, y: H / 2, s: 140, c: colour })
                    }
                  />
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <h3 className="font-semibold text-plum-700">{t.stickers}</h3>
              <div className="flex flex-wrap gap-2">
                {STUDIO_STICKERS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    aria-label={t.stickerNames[st]}
                    title={t.stickerNames[st]}
                    onClick={() => add({ k: 'sticker', sticker: st, x: W / 2, y: H / 2, s: 140 })}
                    className="grid size-14 place-items-center rounded-2xl bg-white ring-1 ring-line transition hover:ring-plum-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-600/40"
                  >
                    <svg viewBox="0 0 100 100" className="size-10" aria-hidden="true">
                      {STICKERS[st]}
                    </svg>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
