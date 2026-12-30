'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { ArtworkKind, ColoringState, StudioState } from '@masaqy/contracts';
import { cn } from '@masaqy/ui';
import type { Dictionary } from '@/lib/i18n';

export type BoardT = Dictionary['kids']['board'];

export const PALETTE = [
  '#e53935',
  '#fb8c00',
  '#fdd835',
  '#9ccc65',
  '#43a047',
  '#4fc3f7',
  '#1e88e5',
  '#8e24aa',
  '#f06292',
  '#8d6e63',
  '#9e9e9e',
  '#212121',
  '#ffffff',
  '#f5deb3',
  '#ffab91',
  '#ce93d8',
] as const;

export const BRUSH = { s: 0.012, m: 0.03, l: 0.065 } as const;
export type BrushSize = keyof typeof BRUSH;

// ---------- undo / redo ----------

export function useHistory<T>(initial: T) {
  const [h, setH] = useState({ past: [] as T[], present: initial, future: [] as T[] });
  const commit = useCallback((next: (p: T) => T) => {
    setH((s) => {
      const n = next(s.present);
      return n === s.present
        ? s
        : { past: [...s.past, s.present].slice(-100), present: n, future: [] };
    });
  }, []);
  const undo = useCallback(
    () =>
      setH((s) =>
        s.past.length
          ? {
              past: s.past.slice(0, -1),
              present: s.past[s.past.length - 1]!,
              future: [s.present, ...s.future],
            }
          : s,
      ),
    [],
  );
  const redo = useCallback(
    () =>
      setH((s) =>
        s.future.length
          ? { past: [...s.past, s.present], present: s.future[0]!, future: s.future.slice(1) }
          : s,
      ),
    [],
  );
  // Ctrl/⌘+Z and Ctrl/⌘+Y (or Shift+Z)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);
  return {
    state: h.present,
    commit,
    undo,
    redo,
    canUndo: h.past.length > 0,
    canRedo: h.future.length > 0,
  };
}

// ---------- pointer → drawing coordinates ----------

export function svgPoint(svg: SVGSVGElement, e: { clientX: number; clientY: number }) {
  const m = svg.getScreenCTM();
  if (!m) return { x: 0, y: 0 };
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 };
}

// ---------- saving ----------

/** Draws the board's SVG onto a canvas and returns a PNG (anything marked data-ui is left out). */
async function toPng(svg: SVGSVGElement, w: number, h: number, longest: number): Promise<Blob> {
  const k = longest / Math.max(w, h);
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll('[data-ui]').forEach((n) => n.remove());
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(Math.round(w * k)));
  clone.setAttribute('height', String(Math.round(h * k)));
  clone.removeAttribute('class');
  clone.removeAttribute('style');
  const xml = new XMLSerializer().serializeToString(clone);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'),
  );
}

export type SaveResult =
  { ok: true; id: string } | { ok: false; reason: 'limit' | 'members' | 'error' };

export async function saveArtwork(input: {
  svg: SVGSVGElement;
  w: number;
  h: number;
  id: string | null;
  kind: ArtworkKind;
  title: string;
  templateId?: string;
  state: ColoringState | StudioState;
}): Promise<SaveResult> {
  try {
    let png = await toPng(input.svg, input.w, input.h, 1200);
    if (png.size > 1_900_000) png = await toPng(input.svg, input.w, input.h, 800);
    const fd = new FormData();
    fd.set('title', input.title.trim().slice(0, 80) || '—');
    fd.set('state', JSON.stringify(input.state));
    if (!input.id) {
      fd.set('kind', input.kind);
      if (input.templateId) fd.set('templateId', input.templateId);
    }
    fd.set('file', png, 'artwork.png');
    const res = await fetch(input.id ? `/api/play/artworks/${input.id}` : '/api/play/artworks', {
      method: input.id ? 'PUT' : 'POST',
      body: fd,
    });
    if (res.ok) return { ok: true, id: ((await res.json()) as { id: string }).id };
    if (res.status === 409) return { ok: false, reason: 'limit' };
    if (res.status === 403) return { ok: false, reason: 'members' };
    return { ok: false, reason: 'error' };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

// ---------- controls ----------

export function ToolButton({
  label,
  icon: Icon,
  pressed,
  disabled,
  onClick,
  children,
}: {
  label: string;
  icon: LucideIcon;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      className={cn(
        'flex min-h-14 min-w-14 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 text-xs font-semibold ring-1 transition',
        'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-600/40 disabled:opacity-40',
        pressed
          ? 'bg-plum-600 text-white ring-plum-600'
          : 'bg-white text-plum-700 ring-line hover:ring-plum-300',
      )}
    >
      <Icon aria-hidden="true" className="size-6" />
      <span>{label}</span>
      {children}
    </button>
  );
}

export function Palette({
  t,
  value,
  onChange,
}: {
  t: BoardT;
  value: string;
  onChange: (c: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label={t.palette} className="flex flex-wrap gap-2">
      {PALETTE.map((c, i) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={t.colors[i]}
          title={t.colors[i]}
          onClick={() => onChange(c)}
          className={cn(
            'size-10 rounded-full ring-2 ring-offset-2 transition focus-visible:outline-none focus-visible:ring-blue-600',
            value === c ? 'scale-110 ring-plum-700' : 'ring-black/10',
          )}
          style={{ backgroundColor: c }}
        />
      ))}
      <label className="relative grid size-10 cursor-pointer place-items-center overflow-hidden rounded-full bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)] ring-2 ring-black/10 ring-offset-2">
        <span className="sr-only">{t.palette}</span>
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}

export function SizePicker({
  t,
  value,
  onChange,
}: {
  t: BoardT;
  value: BrushSize;
  onChange: (s: BrushSize) => void;
}) {
  return (
    <div role="radiogroup" aria-label={t.size} className="flex items-center gap-2">
      {(Object.keys(BRUSH) as BrushSize[]).map((s, i) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={value === s}
          aria-label={t.sizes[s]}
          title={t.sizes[s]}
          onClick={() => onChange(s)}
          className={cn(
            'grid size-12 place-items-center rounded-2xl ring-1 transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-600/40',
            value === s ? 'bg-plum-100 ring-plum-600' : 'bg-white ring-line',
          )}
        >
          <span
            className="rounded-full bg-plum-700"
            style={{ width: 6 + i * 8, height: 6 + i * 8 }}
          />
        </button>
      ))}
    </div>
  );
}

/** The title field, save button, reset (with a confirmation) and the save status. */
export function BoardBar({
  t,
  title,
  onTitle,
  onSave,
  onReset,
  saving,
  message,
}: {
  t: BoardT;
  title: string;
  onTitle: (v: string) => void;
  onSave: () => void;
  onReset: () => void;
  saving: boolean;
  message: { ok: boolean; text: string } | null;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-48 flex-1 space-y-1">
          <span className="block text-sm font-semibold text-ink-soft">{t.name}</span>
          <input
            value={title}
            maxLength={80}
            onChange={(e) => onTitle(e.target.value)}
            className="h-12 w-full rounded-2xl bg-white px-4 text-lg ring-1 ring-line focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-600/40"
          />
        </label>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="h-12 rounded-2xl bg-white px-5 font-semibold text-plum-700 ring-1 ring-line hover:ring-plum-300"
        >
          {t.reset}
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="h-12 rounded-2xl bg-plum-600 px-7 text-lg font-bold text-white shadow-md transition hover:bg-plum-700 disabled:opacity-60"
        >
          {saving ? t.saving : t.save}
        </button>
      </div>
      {confirming ? (
        <div
          role="alertdialog"
          aria-label={t.resetConfirm}
          className="flex flex-wrap items-center gap-3 rounded-2xl bg-sun-300/40 p-3"
        >
          <span className="font-semibold">{t.resetConfirm}</span>
          <button
            type="button"
            autoFocus
            onClick={() => setConfirming(false)}
            className="h-10 rounded-xl bg-white px-4 font-semibold ring-1 ring-line"
          >
            {t.no}
          </button>
          <button
            type="button"
            onClick={() => (setConfirming(false), onReset())}
            className="h-10 rounded-xl bg-plum-600 px-4 font-semibold text-white"
          >
            {t.yes}
          </button>
        </div>
      ) : null}
      <p
        role="status"
        aria-live="polite"
        className={cn('min-h-6 font-semibold', message?.ok ? 'text-success' : 'text-danger')}
      >
        {message?.text}
      </p>
    </div>
  );
}

export function strokePath(p: readonly number[]): string {
  if (p.length < 2) return '';
  let d = `M${p[0]} ${p[1]}`;
  if (p.length === 2) return `${d}l0.01 0`;
  for (let i = 2; i < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`;
  return d;
}

/** True if (x, y) is within r of a stroke's line (the object eraser). */
export function nearStroke(
  p: readonly number[],
  w: number,
  x: number,
  y: number,
  r: number,
): boolean {
  const lim = (w / 2 + r) ** 2;
  for (let i = 0; i < p.length; i += 2) {
    const ax = p[i]!,
      ay = p[i + 1]!;
    const bx = p[i + 2] ?? ax,
      by = p[i + 3] ?? ay;
    const dx = bx - ax,
      dy = by - ay;
    const len = dx * dx + dy * dy;
    const u = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
    const qx = ax + u * dx - x,
      qy = ay + u * dy - y;
    if (qx * qx + qy * qy <= lim) return true;
  }
  return false;
}
