import { XMLParser } from 'fast-xml-parser';
import { TEMPLATE_MAX_SHAPES, type TemplateArt, type TemplateShape } from '@masaqy/contracts';

/**
 * Turns an uploaded SVG drawing into plain shapes (ADR 0018). The SVG itself is never stored or
 * served: only numbers and path data survive, so nothing a browser could run can get through.
 *
 * - Closed shapes with a fill (anything but fill="none") become colourable regions.
 * - Shapes with fill="none", lines and polylines become outline-only details.
 * - Group and shape transforms are kept when they are plain number lists.
 * - Everything else (text, images, <use>, scripts, styles, defs, masks, links) is dropped and
 *   counted, so the admin sees what was ignored.
 */

export class SvgImportError extends Error {}

export interface SvgImport {
  art: TemplateArt;
  skipped: number;
}

const PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+\-eE]+$/;
const TRANSFORM =
  /^\s*((matrix|translate|scale|rotate|skewX|skewY)\(\s*[-+0-9.eE,\s]+\)\s*,?\s*)+$/;
const CONTAINERS = new Set(['svg', 'g']);
const SHAPES = new Set(['path', 'circle', 'ellipse', 'rect', 'polygon', 'polyline', 'line']);

type Node = Record<string, unknown> & { ':@'?: Record<string, string> };

const num = (v: unknown): number | null => {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const n = Number.parseFloat(String(v));
  return Number.isFinite(n) && Math.abs(n) < 100_000 ? Math.round(n * 100) / 100 : null;
};

const numbers = (v: unknown): number[] | null => {
  if (typeof v !== 'string') return null;
  const parts = v
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(num);
  if (parts.length < 6 || parts.length % 2 || parts.some((p) => p === null)) return null;
  return parts as number[];
};

/** fill from the attribute or an inline style; "none" means outline only */
function fillOf(attrs: Record<string, string>): string | undefined {
  const style = attrs.style ?? '';
  const m = /(?:^|;)\s*fill\s*:\s*([^;]+)/i.exec(style);
  return (m?.[1] ?? attrs.fill)?.trim().toLowerCase();
}

function tagOf(node: Node): string | null {
  return Object.keys(node).find((k) => k !== ':@') ?? null;
}

export function importSvg(source: string): SvgImport {
  if (/<!DOCTYPE|<!ENTITY/i.test(source))
    throw new SvgImportError('DOCTYPE and entities are not allowed.');
  let tree: Node[];
  try {
    tree = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '',
      preserveOrder: true,
      processEntities: false,
      allowBooleanAttributes: true,
    }).parse(source) as Node[];
  } catch {
    throw new SvgImportError('The file is not valid SVG.');
  }
  const root = tree.find((n) => tagOf(n) === 'svg');
  if (!root) throw new SvgImportError('The file is not an SVG drawing.');

  const attrs = root[':@'] ?? {};
  const vb = (attrs.viewBox ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(num);
  const box = vb.length === 4 && vb.every((v) => v !== null) ? (vb as number[]) : [];
  const [minX = 0, minY = 0] = box;
  let [, , w = 0, h = 0] = box;
  if (!w || !h) {
    w = num(attrs.width) ?? 0;
    h = num(attrs.height) ?? 0;
  }
  if (w < 20 || h < 20 || w > 5000 || h > 5000)
    throw new SvgImportError(
      'The drawing needs a viewBox (or width and height) between 20 and 5000.',
    );

  const regions: TemplateShape[] = [];
  const lines: TemplateShape[] = [];
  let skipped = 0;
  const shift = minX || minY ? `translate(${-minX} ${-minY})` : '';

  const walk = (nodes: Node[], inherited: string, inheritedFill: string | undefined) => {
    for (const node of nodes) {
      const tag = tagOf(node);
      if (!tag || tag === '#text' || tag === '?xml' || tag === '#comment') continue;
      const a = node[':@'] ?? {};
      if (a.transform !== undefined && !TRANSFORM.test(a.transform)) {
        skipped++;
        continue;
      }
      const tf = [inherited, a.transform?.trim()].filter(Boolean).join(' ');
      const fill = fillOf(a) ?? inheritedFill;
      if (CONTAINERS.has(tag)) {
        walk((node[tag] as Node[]) ?? [], tf, fill);
        continue;
      }
      if (!SHAPES.has(tag)) {
        skipped++;
        continue;
      }
      const shape = toShape(tag, a);
      if (!shape) {
        skipped++;
        continue;
      }
      if (tf) shape.tf = tf;
      const outlineOnly =
        tag === 'line' || tag === 'polyline' || fill === 'none' || 'data-line' in a;
      (outlineOnly ? lines : regions).push(shape);
    }
  };
  walk((root.svg as Node[]) ?? [], shift, undefined);

  if (!regions.length) throw new SvgImportError('The drawing has no closed shapes to colour.');
  if (regions.length + lines.length > TEMPLATE_MAX_SHAPES)
    throw new SvgImportError(`The drawing has more than ${TEMPLATE_MAX_SHAPES} shapes.`);
  return { art: { w, h, regions, lines }, skipped };
}

function toShape(tag: string, a: Record<string, string>): TemplateShape | null {
  switch (tag) {
    case 'path': {
      const d = a.d?.trim();
      return d && d.length <= 20_000 && PATH_DATA.test(d) ? { t: 'path', d } : null;
    }
    case 'circle': {
      const [cx, cy, r] = [num(a.cx ?? '0'), num(a.cy ?? '0'), num(a.r)];
      return cx !== null && cy !== null && r ? { t: 'circle', cx, cy, r } : null;
    }
    case 'ellipse': {
      const [cx, cy, rx, ry] = [num(a.cx ?? '0'), num(a.cy ?? '0'), num(a.rx), num(a.ry)];
      return cx !== null && cy !== null && rx && ry ? { t: 'ellipse', cx, cy, rx, ry } : null;
    }
    case 'rect': {
      const [x, y, w, h] = [num(a.x ?? '0'), num(a.y ?? '0'), num(a.width), num(a.height)];
      if (x === null || y === null || !w || !h) return null;
      const rx = num(a.rx ?? a.ry);
      return rx ? { t: 'rect', x, y, w, h, rx } : { t: 'rect', x, y, w, h };
    }
    case 'polygon': {
      const points = numbers(a.points);
      return points ? { t: 'polygon', points } : null;
    }
    case 'polyline': {
      const points = numbers(a.points);
      if (!points) return null;
      const d = `M${points.slice(0, 2).join(' ')}L${points.slice(2).join(' ')}`;
      return { t: 'path', d };
    }
    case 'line': {
      const [x1, y1, x2, y2] = [
        num(a.x1 ?? '0'),
        num(a.y1 ?? '0'),
        num(a.x2 ?? '0'),
        num(a.y2 ?? '0'),
      ];
      return [x1, y1, x2, y2].every((v) => v !== null)
        ? { t: 'path', d: `M${x1} ${y1}L${x2} ${y2}` }
        : null;
    }
    default:
      return null;
  }
}

/** The same rules for art that did not come from an upload (seeds, tests). */
export function assertArt(art: TemplateArt): TemplateArt {
  const ok = (s: TemplateShape) =>
    (s.tf === undefined || TRANSFORM.test(s.tf)) && (s.t !== 'path' || PATH_DATA.test(s.d));
  if (!art.regions.length || ![...art.regions, ...art.lines].every(ok))
    throw new SvgImportError('Invalid drawing.');
  return art;
}
