import { TEMPLATES } from './seed';
import { importSvg, SvgImportError } from './svg';

const wrap = (body: string, attrs = 'viewBox="0 0 100 100"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${body}</svg>`;

describe('importSvg', () => {
  it('turns filled shapes into regions and fill="none" shapes into outlines', () => {
    const { art, skipped } = importSvg(
      wrap(`<g transform="translate(5 5)"><circle cx="50" cy="50" r="20"/>
        <rect x="10" y="10" width="30" height="20" rx="4" style="fill:#fff"/>
        <path fill="none" d="M10 90 L90 90"/><line x1="0" y1="0" x2="10" y2="10"/>
        <polygon points="1,1 9,1 5,9"/></g>`),
    );
    expect(skipped).toBe(0);
    expect(art).toMatchObject({ w: 100, h: 100 });
    expect(art.regions.map((r) => r.t)).toEqual(['circle', 'rect', 'polygon']);
    expect(art.regions[0]).toEqual({ t: 'circle', cx: 50, cy: 50, r: 20, tf: 'translate(5 5)' });
    expect(art.lines).toHaveLength(2);
  });

  it('drops scripts, links, images, text, styles and handlers; nothing executable survives', () => {
    const { art, skipped } = importSvg(
      wrap(`<script>alert(1)</script><style>*{}</style><image href="http://x/y.png"/>
        <a href="javascript:alert(1)"><circle cx="1" cy="1" r="1"/></a><text>hi</text>
        <circle cx="50" cy="50" r="10" onclick="alert(1)"/>
        <path d="M0 0 L10 10 url(javascript:alert(1))"/>
        <rect x="1" y="1" width="5" height="5" transform="translate(1) url(x)"/>`),
    );
    expect(skipped).toBe(7);
    expect(art.regions).toEqual([{ t: 'circle', cx: 50, cy: 50, r: 10 }]);
    expect(JSON.stringify(art)).not.toMatch(/script|alert|onclick|href|url/i);
  });

  it('refuses entities, missing sizes, nothing to colour, and broken XML', () => {
    expect(() => importSvg(`<!DOCTYPE svg [<!ENTITY x "y">]>${wrap('<circle r="5"/>')}`)).toThrow(
      SvgImportError,
    );
    expect(() => importSvg('<svg><circle r="5"/></svg>')).toThrow(/viewBox/);
    expect(() => importSvg(wrap('<path fill="none" d="M0 0 L5 5"/>'))).toThrow(/no closed shapes/);
    expect(() => importSvg('<html><body/></html>')).toThrow(SvgImportError);
  });

  it('moves a shifted viewBox back to the origin', () => {
    const { art } = importSvg(wrap('<circle cx="60" cy="60" r="5"/>', 'viewBox="10 20 200 100"'));
    expect(art).toMatchObject({ w: 200, h: 100 });
    expect(art.regions[0]!.tf).toBe('translate(-10 -20)');
  });

  it('every starter drawing imports cleanly', () => {
    for (const t of TEMPLATES) {
      const { art, skipped } = importSvg(t.svg);
      expect({ title: t.titleEn, skipped }).toEqual({ title: t.titleEn, skipped: 0 });
      expect(art.regions.length).toBeGreaterThan(2);
    }
  });
});
