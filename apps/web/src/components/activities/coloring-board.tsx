'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import Link from 'next/link';
import { Brush, Eraser, PaintBucket, Redo2, Undo2 } from 'lucide-react';
import type { ColoringState, ColoringTemplateView } from '@masaqy/contracts';
import { cn } from '@masaqy/ui';
import { ArtShape, outlineWidth } from './art';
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

type Tool = 'fill' | 'brush' | 'eraser';
const EMPTY: ColoringState = { v: 1, fills: {}, strokes: [] };
const MAX_STROKES = 1500;
const MAX_POINTS = 3998;

/**
 * Smart Coloring board (§5.2). Each closed area of the drawing is its own shape, so the fill
 * colours exactly that area and can never leak into the next one. Brush strokes sit above the
 * colours and the drawing's lines are always drawn on top.
 */
export function ColoringBoard({
  t,
  template,
  title: initialTitle,
  artwork,
  myWorkHref,
  myWorkLabel,
}: {
  t: BoardT;
  template: ColoringTemplateView;
  title: string;
  artwork: { id: string; title: string; state: ColoringState } | null;
  myWorkHref: string;
  myWorkLabel: string;
}) {
  const { art } = template;
  const svgRef = useRef<SVGSVGElement>(null);
  const h = useHistory<ColoringState>(artwork?.state ?? EMPTY);
  const [tool, setTool] = useState<Tool>('fill');
  const [colour, setColour] = useState('#e53935');
  const [size, setSize] = useState<BrushSize>('m');
  const [live, setLive] = useState<number[] | null>(null);
  const [erased, setErased] = useState<Set<number>>(new Set());
  const drawing = useRef<number[] | null>(null);
  const erasing = useRef<Set<number> | null>(null);
  const [title, setTitle] = useState(artwork?.title ?? initialTitle);
  const [artworkId, setArtworkId] = useState(artwork?.id ?? null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const saved = useRef(h.state);
  const { touch, report } = useActivitySession('smart-coloring');

  const longest = Math.max(art.w, art.h);
  const brushW = Math.min(120, Math.max(1, Math.round(BRUSH[size] * longest)));
  const sw = outlineWidth(art);
  const dirty = h.state !== saved.current;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const clamp = (v: number, max: number) => Math.min(Math.min(max, 4000), Math.max(0, v));

  function eraseAt(x: number, y: number) {
    const set = erasing.current!;
    h.state.strokes.forEach((s, i) => {
      if (!set.has(i) && nearStroke(s.p, s.w, x, y, brushW / 2)) set.add(i);
    });
    setErased(new Set(set));
  }

  function down(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || !svgRef.current) return;
    touch();
    setMessage(null);
    const { x, y } = svgPoint(svgRef.current, e);
    if (tool === 'fill') {
      const idx = (e.target as Element).closest('[data-region]')?.getAttribute('data-region');
      if (idx == null) return;
      h.commit((s) =>
        s.fills[idx] === colour ? s : { ...s, fills: { ...s.fills, [idx]: colour } },
      );
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tool === 'brush') {
      if (h.state.strokes.length >= MAX_STROKES) return;
      drawing.current = [clamp(x, art.w), clamp(y, art.h)];
      setLive(drawing.current);
    } else {
      erasing.current = new Set();
      eraseAt(x, y);
      // a tap on a coloured area with no stroke under it clears that area
      const idx = (e.target as Element).closest('[data-region]')?.getAttribute('data-region');
      if (!erasing.current.size && idx != null && h.state.fills[idx]) {
        erasing.current = null;
        setErased(new Set());
        h.commit((s) => {
          const fills = { ...s.fills };
          delete fills[idx];
          return { ...s, fills };
        });
      }
    }
  }

  function move(e: PointerEvent<SVGSVGElement>) {
    if (!svgRef.current || (!drawing.current && !erasing.current)) return;
    const { x, y } = svgPoint(svgRef.current, e);
    if (drawing.current) {
      const p = drawing.current;
      const lx = p[p.length - 2]!,
        ly = p[p.length - 1]!;
      if (p.length >= MAX_POINTS || Math.hypot(x - lx, y - ly) < longest / 400) return;
      drawing.current = [...p, clamp(x, art.w), clamp(y, art.h)];
      setLive(drawing.current);
    } else {
      eraseAt(x, y);
    }
  }

  function up() {
    if (drawing.current) {
      const stroke = { c: colour, w: brushW, p: drawing.current };
      h.commit((s) => ({ ...s, strokes: [...s.strokes, stroke] }));
      drawing.current = null;
      setLive(null);
    }
    if (erasing.current) {
      const gone = erasing.current;
      if (gone.size) h.commit((s) => ({ ...s, strokes: s.strokes.filter((_, i) => !gone.has(i)) }));
      erasing.current = null;
      setErased(new Set());
    }
  }

  async function save() {
    if (!svgRef.current || saving) return;
    touch();
    setSaving(true);
    setMessage(null);
    const res = await saveArtwork({
      svg: svgRef.current,
      w: art.w,
      h: art.h,
      id: artworkId,
      kind: 'COLORING',
      title,
      templateId: template.id,
      state: h.state,
    });
    setSaving(false);
    if (res.ok) {
      saved.current = h.state;
      setArtworkId(res.id);
      // later saves update this work; a reload reopens it
      window.history.replaceState(null, '', `?artwork=${res.id}`);
      report(true);
      setMessage({ ok: true, text: t.saved });
    } else {
      setMessage({
        ok: false,
        text:
          res.reason === 'limit' ? t.limit : res.reason === 'members' ? t.membersOnly : t.saveError,
      });
    }
  }

  return (
    <div className="space-y-4">
      <BoardBar
        t={t}
        title={title}
        onTitle={setTitle}
        onSave={save}
        onReset={() => (
          touch(),
          h.commit((s) => (s.strokes.length || Object.keys(s.fills).length ? EMPTY : s))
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
            label={t.fill}
            icon={PaintBucket}
            pressed={tool === 'fill'}
            onClick={() => setTool('fill')}
          />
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
          <ToolButton label={t.undo} icon={Undo2} disabled={!h.canUndo} onClick={h.undo} />
          <ToolButton label={t.redo} icon={Redo2} disabled={!h.canRedo} onClick={h.redo} />
        </div>

        <div className="space-y-4">
          <svg
            ref={svgRef}
            role="img"
            aria-label={`${t.canvas}: ${title}`}
            viewBox={`0 0 ${art.w} ${art.h}`}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className={cn(
              'mx-auto block max-h-[70vh] w-full touch-none select-none rounded-3xl bg-white shadow-lg ring-1 ring-line',
              tool === 'fill' ? 'cursor-pointer' : 'cursor-crosshair',
            )}
            // the width follows the height limit too, so the drawing always fills its frame
            style={{
              aspectRatio: `${art.w} / ${art.h}`,
              maxWidth: `calc(70vh * ${art.w / art.h})`,
            }}
          >
            <rect width={art.w} height={art.h} fill="#ffffff" />
            <g>
              {art.regions.map((s, i) => (
                <ArtShape key={i} s={s} data-region={i} fill={h.state.fills[i] ?? '#ffffff'} />
              ))}
            </g>
            <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
              {h.state.strokes.map((s, i) =>
                erased.has(i) ? null : (
                  <path key={i} d={strokePath(s.p)} stroke={s.c} strokeWidth={s.w} />
                ),
              )}
              {live ? <path d={strokePath(live)} stroke={colour} strokeWidth={brushW} /> : null}
            </g>
            <g
              pointerEvents="none"
              fill="none"
              stroke="#2b2238"
              strokeWidth={sw}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {art.regions.map((s, i) => (
                <ArtShape key={i} s={s} />
              ))}
              {art.lines.map((s, i) => (
                <ArtShape key={`l${i}`} s={s} />
              ))}
            </g>
          </svg>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-white/80 p-4 ring-1 ring-line">
            <Palette t={t} value={colour} onChange={setColour} />
            {tool !== 'fill' ? <SizePicker t={t} value={size} onChange={setSize} /> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
